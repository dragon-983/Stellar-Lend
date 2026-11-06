import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { app } from '../src/app.js';
import { query } from '../src/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const USDC = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCXLM';

describe('Stellar Lend Backend API & Indexer Test Suite', () => {
  beforeAll(async () => {
    const res = await query('SELECT 1 as connected');
    expect(res.rows[0].connected).toBe(1);

    // Re-seed to guaranteed pristine state
    const seedPath = path.resolve(__dirname, '../../database/seeds/001_seed_dev.sql');
    const seedSql = fs.readFileSync(seedPath, 'utf-8');
    await query(seedSql);
  });

  it('GET /api/health returns healthy status and Stellar configuration', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.stellar.network).toBe('testnet');
    expect(res.body.indexer.activeMarkets).toBeGreaterThanOrEqual(3);
  });

  it('GET /api/auth/demo-profiles returns all 5 sandbox personas', async () => {
    const res = await request(app).get('/api/auth/demo-profiles');
    expect(res.status).toBe(200);
    expect(res.body.profiles.alice).toBeDefined();
    expect(res.body.profiles.bob).toBeDefined();
    expect(res.body.profiles.dave).toBeDefined();
    expect(res.body.profiles.charlie).toBeDefined();
    expect(res.body.profiles.admin).toBeDefined();
  });

  it('GET /api/markets returns all supported lending markets with rates', async () => {
    const res = await request(app).get('/api/markets');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.markets)).toBe(true);
    expect(res.body.markets.length).toBeGreaterThanOrEqual(3);

    const usdcMarket = res.body.markets.find((m: any) => m.symbol === 'USDC');
    expect(usdcMarket).toBeDefined();
    expect(usdcMarket.rates.borrowApy).toBeGreaterThan(0);
    expect(usdcMarket.rates.utilization).toBeGreaterThan(0);
    expect(res.body.protocolStats.totalValueLockedUsd).toBeGreaterThan(0);
  });

  it('GET /api/markets/:asset returns market detail with interest rate curve points', async () => {
    const res = await request(app).get(`/api/markets/${USDC}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.market.symbol).toBe('USDC');
    expect(Array.isArray(res.body.market.curvePoints)).toBe(true);
    expect(res.body.market.curvePoints.length).toBe(21); // 0% to 100% in 5% steps
  });

  it('GET /api/positions/:address returns user account metrics and positions', async () => {
    const bobAddress = 'GABOB2222222222222222222222222222222222222222222222222222';
    const res = await request(app).get(`/api/positions/${bobAddress}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.account.totalCollateralUsd).toBeGreaterThan(0);
    expect(res.body.account.totalDebtUsd).toBeGreaterThan(0);
    expect(res.body.account.healthFactor).toBeGreaterThan(1.0);
  });

  it('POST /api/positions/supply allows user to supply assets', async () => {
    const res = await request(app)
      .post('/api/positions/supply')
      .set('x-demo-role', 'alice')
      .send({ asset: USDC, amount: 1000 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.suppliedAmount).toBe(1000);
    expect(res.body.txHash).toBeDefined();
  });

  it('POST /api/positions/collateral/deposit allows user to deposit collateral', async () => {
    const res = await request(app)
      .post('/api/positions/collateral/deposit')
      .set('x-demo-role', 'alice')
      .send({ asset: XLM, amount: 5000 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.depositedCollateral).toBe(5000);
  });

  it('POST /api/positions/collateral/withdraw rejects if health factor would drop < 1.0', async () => {
    // Bob has debt: withdrawing too much collateral must be rejected!
    const res = await request(app)
      .post('/api/positions/collateral/withdraw')
      .set('x-demo-role', 'bob')
      .send({ asset: XLM, amount: 95000 }); // Leaves almost no collateral

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Health factor');
  });

  it('POST /api/positions/borrow rejects if exceeding borrowing power or liquidity', async () => {
    // Bob borrowing $20,000 exceeds his available borrowing capacity (~$3,750)
    const resCol = await request(app)
      .post('/api/positions/borrow')
      .set('x-demo-role', 'bob')
      .send({ asset: USDC, amount: 20000 });

    expect(resCol.status).toBe(400);
    expect(resCol.body.error).toContain('Insufficient collateral');

    // Borrowing $100,000 exceeds available pool liquidity ($75,000)
    const resLiq = await request(app)
      .post('/api/positions/borrow')
      .set('x-demo-role', 'bob')
      .send({ asset: USDC, amount: 100000 });

    expect(resLiq.status).toBe(400);
    expect(resLiq.body.error).toContain('Insufficient pool liquidity');
  });

  it('POST /api/positions/repay allows borrower to repay outstanding debt', async () => {
    const res = await request(app)
      .post('/api/positions/repay')
      .set('x-demo-role', 'bob')
      .send({ asset: USDC, amount: 500 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.repaidAmount).toBe(500);
  });

  it('GET /api/liquidations/at-risk lists unhealthy accounts (Dave HF < 1.0)', async () => {
    const res = await request(app).get('/api/liquidations/at-risk');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.count).toBeGreaterThan(0);

    const dave = res.body.atRiskPositions.find(
      (p: any) => p.user_address === 'GADAVE444444444444444444444444444444444444444444444444444'
    );
    expect(dave).toBeDefined();
    expect(parseFloat(dave.health_factor)).toBeLessThan(1.0);
  });

  it('POST /api/liquidations/execute rejects liquidating a healthy account', async () => {
    const res = await request(app)
      .post('/api/liquidations/execute')
      .set('x-demo-role', 'charlie')
      .send({
        borrower: 'GABOB2222222222222222222222222222222222222222222222222222', // Bob is healthy
        collateral_asset: XLM,
        debt_asset: USDC,
        debt_to_cover: 500,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('healthy');
  });

  it('POST /api/liquidations/execute liquidates unhealthy borrower and awards bonus', async () => {
    const res = await request(app)
      .post('/api/liquidations/execute')
      .set('x-demo-role', 'charlie')
      .send({
        borrower: 'GADAVE444444444444444444444444444444444444444444444444444', // Dave is unhealthy (HF < 1.0)
        collateral_asset: XLM,
        debt_asset: USDC,
        debt_to_cover: 1000,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.debtRepaid).toBeGreaterThan(0);
    expect(res.body.collateralSeized).toBeGreaterThan(0);
    expect(res.body.liquidatorReward).toBeGreaterThan(0);
    expect(res.body.protocolFee).toBeGreaterThan(0);
  });

  it('GET /api/events returns security and financial event audit trail', async () => {
    const res = await request(app).get('/api/events');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.events.length).toBeGreaterThan(0);

    const eventTypes = res.body.events.map((e: any) => e.event_type);
    expect(eventTypes).toContain('supply');
    expect(eventTypes).toContain('borrow');
  });
});
