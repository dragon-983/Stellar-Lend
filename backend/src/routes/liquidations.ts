import { Router, Request, Response } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';

export const liquidationsRouter = Router();

// GET /api/liquidations/at-risk - List all unhealthy positions eligible for liquidation
liquidationsRouter.get('/at-risk', async (_req: Request, res: Response) => {
  try {
    const atRiskRes = await query(
      `
      SELECT a.*,
        json_agg(
          json_build_object(
            'asset_address', p.asset_address,
            'symbol', r.symbol,
            'collateral_amount', p.collateral_amount,
            'collateral_usd', p.collateral_amount * r.oracle_price_usd,
            'borrow_amount', p.borrow_principal_scaled * r.borrow_index,
            'borrow_usd', (p.borrow_principal_scaled * r.borrow_index) * r.oracle_price_usd,
            'liq_bonus', r.liq_bonus
          )
        ) as positions
      FROM user_accounts a
      JOIN user_positions p ON a.user_address = p.user_address
      JOIN reserves r ON p.asset_address = r.asset_address
      WHERE a.health_factor < 1.0 AND a.total_debt_usd > 0
      GROUP BY a.user_address
      ORDER BY a.health_factor ASC
    `
    );

    res.json({
      success: true,
      count: atRiskRes.rowCount,
      atRiskPositions: atRiskRes.rows,
    });
  } catch (err: any) {
    console.error('Error fetching at-risk positions:', err);
    res.status(500).json({ error: 'Failed to fetch at-risk positions' });
  }
});

// GET /api/liquidations/history - Query past liquidation events
liquidationsRouter.get('/history', async (_req: Request, res: Response) => {
  try {
    const result = await query(
      `
      SELECT l.*,
        rc.symbol as collateral_symbol,
        rd.symbol as debt_symbol
      FROM liquidations l
      JOIN reserves rc ON l.collateral_asset = rc.asset_address
      JOIN reserves rd ON l.debt_asset = rd.asset_address
      ORDER BY l.created_at DESC
      LIMIT 50
    `
    );

    res.json({
      success: true,
      liquidations: result.rows,
    });
  } catch (err: any) {
    console.error('Error fetching liquidation history:', err);
    res.status(500).json({ error: 'Failed to fetch liquidation history' });
  }
});

// POST /api/liquidations/execute - Execute liquidation
liquidationsRouter.post('/execute', requireAuth, async (req: Request, res: Response) => {
  try {
    const { borrower, collateral_asset, debt_asset, debt_to_cover } = req.body;
    const liquidator = req.user!.wallet;

    if (!borrower || !collateral_asset || !debt_asset || !debt_to_cover) {
      return res.status(400).json({
        error: 'Missing required parameters: borrower, collateral_asset, debt_asset, debt_to_cover',
      });
    }

    if (liquidator === borrower) {
      return res.status(400).json({ error: 'Cannot liquidate your own position' });
    }

    // Verify borrower health factor < 1.0
    const acctRes = await query(`SELECT * FROM user_accounts WHERE user_address = $1`, [borrower]);
    if (acctRes.rowCount === 0 || parseFloat(acctRes.rows[0].health_factor) >= 1.0) {
      return res.status(400).json({ error: 'Position is healthy (health factor >= 1.0) and cannot be liquidated' });
    }

    // Fetch debt position
    const debtPosRes = await query(
      `SELECT * FROM user_positions WHERE user_address = $1 AND asset_address = $2`,
      [borrower, debt_asset]
    );
    const colPosRes = await query(
      `SELECT * FROM user_positions WHERE user_address = $1 AND asset_address = $2`,
      [borrower, collateral_asset]
    );

    if (debtPosRes.rowCount === 0 || colPosRes.rowCount === 0) {
      return res.status(400).json({ error: 'Borrower position not found for specified assets' });
    }

    const debtReserveRes = await query(`SELECT * FROM reserves WHERE asset_address = $1`, [debt_asset]);
    const colReserveRes = await query(`SELECT * FROM reserves WHERE asset_address = $1`, [collateral_asset]);
    const debtReserve = debtReserveRes.rows[0];
    const colReserve = colReserveRes.rows[0];

    const currentDebt =
      parseFloat(debtPosRes.rows[0].borrow_principal_scaled) * parseFloat(debtReserve.borrow_index);

    // Close factor = 50% max of debt
    const maxClose = currentDebt * 0.5;
    const debtRepaid = Math.min(parseFloat(debt_to_cover), maxClose);

    if (debtRepaid <= 0) {
      return res.status(400).json({ error: 'Invalid debt amount to cover' });
    }

    // Price calculation
    const debtPrice = parseFloat(debtReserve.oracle_price_usd) || 1.0;
    const colPrice = parseFloat(colReserve.oracle_price_usd) || 1.0;

    const debtValueUsd = debtRepaid * debtPrice;
    const bonusMultiplier = 1.0 + colReserve.liq_bonus / 10000; // e.g. 1.08 for 8%
    const colValueToSeizeUsd = debtValueUsd * bonusMultiplier;
    const colAmountToSeize = colValueToSeizeUsd / colPrice;

    const borrowerCol = parseFloat(colPosRes.rows[0].collateral_amount);
    const actualColSeized = Math.min(colAmountToSeize, borrowerCol);

    // Protocol fee on liquidation = 2%
    const protocolFee = actualColSeized * 0.02;
    const liquidatorReward = actualColSeized - protocolFee;

    // Update borrower debt
    const remainingDebt = currentDebt - debtRepaid;
    const newScaled = remainingDebt / parseFloat(debtReserve.borrow_index);
    await query(
      `UPDATE user_positions SET borrow_principal_scaled = $1, updated_at = NOW() WHERE user_address = $2 AND asset_address = $3`,
      [newScaled, borrower, debt_asset]
    );

    // Update borrower collateral
    await query(
      `UPDATE user_positions SET collateral_amount = collateral_amount - $1, updated_at = NOW() WHERE user_address = $2 AND asset_address = $3`,
      [actualColSeized, borrower, collateral_asset]
    );

    // Record liquidation
    const txHash = `0x${Buffer.from('LIQ-' + liquidator.slice(0, 6) + Date.now()).toString('hex').slice(0, 64)}`;
    await query(
      `
      INSERT INTO liquidations (
        tx_hash, liquidator, borrower, collateral_asset, debt_asset,
        debt_repaid, collateral_seized, protocol_fee
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `,
      [
        txHash,
        liquidator,
        borrower,
        collateral_asset,
        debt_asset,
        debtRepaid,
        actualColSeized,
        protocolFee,
      ]
    );

    // Record protocol event
    await query(
      `
      INSERT INTO protocol_events (tx_hash, event_type, actor, asset_address, amount, details)
      VALUES ($1, 'liquidate', $2, $3, $4, $5)
    `,
      [
        txHash,
        liquidator,
        collateral_asset,
        actualColSeized,
        JSON.stringify({
          borrower,
          debt_asset,
          debt_repaid: debtRepaid,
          liquidator_reward: liquidatorReward,
          protocol_fee: protocolFee,
        }),
      ]
    );

    res.json({
      success: true,
      txHash,
      debtRepaid,
      collateralSeized: actualColSeized,
      liquidatorReward,
      protocolFee,
    });
  } catch (err: any) {
    console.error('Error executing liquidation:', err);
    res.status(500).json({ error: err.message || 'Liquidation execution failed' });
  }
});

