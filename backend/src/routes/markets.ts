import { Router, Request, Response } from 'express';
import { query } from '../db.js';

export const marketsRouter = Router();

function calculateRates(reserve: any) {
  const totalSupplied = parseFloat(reserve.total_supplied) || 0;
  const totalBorrowed = parseFloat(reserve.total_borrowed) || 0;
  const baseRate = reserve.base_rate / 10000;
  const optimalUtil = reserve.optimal_util / 10000;
  const slope1 = reserve.slope1 / 10000;
  const slope2 = reserve.slope2 / 10000;
  const reserveFactor = reserve.reserve_factor / 10000;

  const util = totalSupplied > 0 ? Math.min(1.0, totalBorrowed / totalSupplied) : 0;

  let borrowRate = baseRate;
  if (util <= optimalUtil) {
    borrowRate = baseRate + (optimalUtil > 0 ? (util / optimalUtil) * slope1 : 0);
  } else {
    const excessCapacity = 1.0 - optimalUtil;
    borrowRate =
      baseRate +
      slope1 +
      (excessCapacity > 0 ? ((util - optimalUtil) / excessCapacity) * slope2 : slope2);
  }

  const supplyRate = borrowRate * util * (1 - reserveFactor);

  return {
    utilization: util,
    borrowApy: borrowRate * 100,
    supplyApy: supplyRate * 100,
    availableLiquidity: Math.max(0, totalSupplied - totalBorrowed),
  };
}

marketsRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const result = await query(`SELECT * FROM reserves ORDER BY symbol ASC`);

    let protocolTvlUsd = 0;
    let protocolTotalBorrowedUsd = 0;

    const markets = result.rows.map((row) => {
      const price = parseFloat(row.oracle_price_usd) || 1.0;
      const totalSupplied = parseFloat(row.total_supplied) || 0;
      const totalBorrowed = parseFloat(row.total_borrowed) || 0;
      const rates = calculateRates(row);

      const suppliedUsd = totalSupplied * price;
      const borrowedUsd = totalBorrowed * price;

      protocolTvlUsd += suppliedUsd;
      protocolTotalBorrowedUsd += borrowedUsd;

      return {
        ...row,
        rates,
        suppliedUsd,
        borrowedUsd,
      };
    });

    res.json({
      success: true,
      protocolStats: {
        totalValueLockedUsd: protocolTvlUsd,
        totalBorrowedUsd: protocolTotalBorrowedUsd,
        availableLiquidityUsd: Math.max(0, protocolTvlUsd - protocolTotalBorrowedUsd),
        protocolUtilization:
          protocolTvlUsd > 0 ? (protocolTotalBorrowedUsd / protocolTvlUsd) * 100 : 0,
        activeMarketsCount: markets.length,
      },
      markets,
    });
  } catch (err: any) {
    console.error('Error fetching markets:', err);
    res.status(500).json({ error: 'Failed to fetch markets' });
  }
});

marketsRouter.get('/:asset', async (req: Request, res: Response) => {
  try {
    const { asset } = req.params;
    const result = await query(`SELECT * FROM reserves WHERE asset_address = $1`, [asset]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Market reserve not found' });
    }

    const market = result.rows[0];
    const rates = calculateRates(market);

    // Generate interest rate model curve points (0% to 100% util)
    const curvePoints = [];
    for (let u = 0; u <= 100; u += 5) {
      const util = u / 100;
      const base = market.base_rate / 10000;
      const opt = market.optimal_util / 10000;
      const s1 = market.slope1 / 10000;
      const s2 = market.slope2 / 10000;
      const rf = market.reserve_factor / 10000;

      let bRate = base;
      if (util <= opt) {
        bRate = base + (opt > 0 ? (util / opt) * s1 : 0);
      } else {
        bRate = base + s1 + (1 - opt > 0 ? ((util - opt) / (1 - opt)) * s2 : s2);
      }
      const sRate = bRate * util * (1 - rf);

      curvePoints.push({
        utilizationPct: u,
        borrowApyPct: parseFloat((bRate * 100).toFixed(2)),
        supplyApyPct: parseFloat((sRate * 100).toFixed(2)),
      });
    }

    res.json({
      success: true,
      market: {
        ...market,
        rates,
        curvePoints,
      },
    });
  } catch (err: any) {
    console.error('Error fetching market detail:', err);
    res.status(500).json({ error: 'Failed to fetch market detail' });
  }
});

