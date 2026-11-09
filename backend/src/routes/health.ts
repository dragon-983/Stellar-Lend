import { Router, Request, Response } from 'express';
import { config } from '../config.js';
import { DEMO_PROFILES } from '../auth.js';
import { query } from '../db.js';

export const healthRouter = Router();

healthRouter.get('/health', async (_req: Request, res: Response) => {
  try {
    const dbRes = await query(`SELECT COUNT(*) as market_count FROM reserves`);
    const eventRes = await query(`SELECT COUNT(*) as event_count FROM protocol_events`);

    res.json({
      status: 'healthy',
      protocol: 'Stellar Lend - Decentralized Lending Protocol on Stellar',
      stellar: {
        network: config.stellar.network,
        rpcUrl: config.stellar.rpcUrl,
        horizonUrl: config.stellar.horizonUrl,
        lendingPoolContractId: config.stellar.lendingPoolContractId,
        priceOracleContractId: config.stellar.priceOracleContractId,
        usdcContractId: config.stellar.usdcContractId,
        xlmContractId: config.stellar.xlmContractId,
      },
      indexer: {
        status: 'synced',
        activeMarkets: parseInt(dbRes.rows[0].market_count, 10),
        indexedEventsCount: parseInt(eventRes.rows[0].event_count, 10),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'unhealthy', error: err.message });
  }
});

healthRouter.get('/auth/demo-profiles', (_req: Request, res: Response) => {
  res.json({
    success: true,
    profiles: DEMO_PROFILES,
  });
});

