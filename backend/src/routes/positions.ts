import { Router, Request, Response } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';

export const positionsRouter = Router();

// Recalculate user account totals and health factor
async function recalculateAccount(userAddress: string) {
  const positionsRes = await query(
    `
    SELECT p.*, r.symbol, r.decimals, r.ltv, r.liq_threshold, r.borrow_index, r.oracle_price_usd
    FROM user_positions p
    JOIN reserves r ON p.asset_address = r.asset_address
    WHERE p.user_address = $1
  `,
    [userAddress]
  );

  let totalCollateralUsd = 0;
  let totalDebtUsd = 0;
  let borrowingPowerUsd = 0;
  let liquidationThresholdUsd = 0;

  for (const pos of positionsRes.rows) {
    const price = parseFloat(pos.oracle_price_usd) || 1.0;
    const colAmount = parseFloat(pos.collateral_amount) || 0;
    const borrowPrincipalScaled = parseFloat(pos.borrow_principal_scaled) || 0;
    const borrowIndex = parseFloat(pos.borrow_index) || 1.0;

    const debtAmount = borrowPrincipalScaled * borrowIndex;

    const colUsd = colAmount * price;
    const debtUsd = debtAmount * price;

    totalCollateralUsd += colUsd;
    totalDebtUsd += debtUsd;

    borrowingPowerUsd += (colUsd * pos.ltv) / 10000;
    liquidationThresholdUsd += (colUsd * pos.liq_threshold) / 10000;
  }

  const healthFactor =
    totalDebtUsd === 0
      ? 9999.0
      : parseFloat(((liquidationThresholdUsd / totalDebtUsd)).toFixed(4));

  await query(
    `
    INSERT INTO user_accounts (
      user_address, total_collateral_usd, total_debt_usd,
      borrowing_power_usd, liquidation_threshold_usd, health_factor, updated_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, NOW())
    ON CONFLICT (user_address) DO UPDATE SET
      total_collateral_usd = EXCLUDED.total_collateral_usd,
      total_debt_usd = EXCLUDED.total_debt_usd,
      borrowing_power_usd = EXCLUDED.borrowing_power_usd,
      liquidation_threshold_usd = EXCLUDED.liquidation_threshold_usd,
      health_factor = EXCLUDED.health_factor,
      updated_at = NOW()
  `,
    [
      userAddress,
      totalCollateralUsd,
      totalDebtUsd,
      borrowingPowerUsd,
      liquidationThresholdUsd,
      healthFactor,
    ]
  );

  return {
    totalCollateralUsd,
    totalDebtUsd,
    borrowingPowerUsd,
    availableBorrowUsd: Math.max(0, borrowingPowerUsd - totalDebtUsd),
    liquidationThresholdUsd,
    healthFactor,
  };
}

// GET /api/positions/:address - Get complete user position and account health
positionsRouter.get('/:address', async (req: Request, res: Response) => {
  try {
    const { address } = req.params;

    const reservesRes = await query(`SELECT * FROM reserves ORDER BY symbol ASC`);
    const positionsRes = await query(
      `
      SELECT p.*, r.symbol, r.name, r.decimals, r.oracle_price_usd, r.borrow_index
      FROM user_positions p
      JOIN reserves r ON p.asset_address = r.asset_address
      WHERE p.user_address = $1
    `,
      [address]
    );

    const account = await recalculateAccount(address);

    const positions = reservesRes.rows.map((reserve) => {
      const pos = positionsRes.rows.find((p) => p.asset_address === reserve.asset_address);
      const price = parseFloat(reserve.oracle_price_usd) || 1.0;
      const colAmount = pos ? parseFloat(pos.collateral_amount) : 0;
      const supplyShares = pos ? parseFloat(pos.supply_shares) : 0;
      const borrowScaled = pos ? parseFloat(pos.borrow_principal_scaled) : 0;
      const borrowIndex = parseFloat(reserve.borrow_index) || 1.0;
      const debtAmount = borrowScaled * borrowIndex;

      return {
        asset_address: reserve.asset_address,
        symbol: reserve.symbol,
        name: reserve.name,
        decimals: reserve.decimals,
        oracle_price_usd: price,
        collateral_amount: colAmount,
        collateral_usd: colAmount * price,
        supply_shares: supplyShares,
        supplied_amount: supplyShares, // 1:1 on base index
        supplied_usd: supplyShares * price,
        debt_amount: debtAmount,
        debt_usd: debtAmount * price,
      };
    });

    res.json({
      success: true,
      user_address: address,
      account,
      positions,
    });
  } catch (err: any) {
    console.error('Error fetching user positions:', err);
    res.status(500).json({ error: 'Failed to fetch user positions' });
  }
});

// POST /api/positions/supply - Supply liquidity
positionsRouter.post('/supply', requireAuth, async (req: Request, res: Response) => {
  try {
    const { asset, amount } = req.body;
    const caller = req.user!.wallet;

    if (!asset || !amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid asset and positive amount are required' });
    }

    const reserveRes = await query(`SELECT * FROM reserves WHERE asset_address = $1`, [asset]);
    if (reserveRes.rowCount === 0) return res.status(404).json({ error: 'Reserve not found' });
    const reserve = reserveRes.rows[0];

    const supplyAmount = parseFloat(amount);
    const newSupplied = parseFloat(reserve.total_supplied) + supplyAmount;

    if (parseFloat(reserve.supply_cap) > 0 && newSupplied > parseFloat(reserve.supply_cap)) {
      return res.status(400).json({ error: 'Supply cap exceeded for this market' });
    }

    await query(
      `
      INSERT INTO user_positions (user_address, asset_address, supply_shares, updated_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (user_address, asset_address) DO UPDATE SET
        supply_shares = user_positions.supply_shares + $3,
        updated_at = NOW()
    `,
      [caller, asset, supplyAmount]
    );

    await query(
      `UPDATE reserves SET total_supplied = total_supplied + $1, updated_at = NOW() WHERE asset_address = $2`,
      [supplyAmount, asset]
    );

    const txHash = `0x${Buffer.from('SUPPLY-' + caller.slice(0, 8) + Date.now()).toString('hex').slice(0, 64)}`;
    await query(
      `
      INSERT INTO protocol_events (tx_hash, event_type, actor, asset_address, amount, details)
      VALUES ($1, 'supply', $2, $3, $4, $5)
    `,
      [txHash, caller, asset, supplyAmount, JSON.stringify({ symbol: reserve.symbol })]
    );

    const account = await recalculateAccount(caller);

    res.json({
      success: true,
      txHash,
      suppliedAmount: supplyAmount,
      sharesReceived: supplyAmount,
      account,
    });
  } catch (err: any) {
    console.error('Error supplying asset:', err);
    res.status(500).json({ error: err.message || 'Supply transaction failed' });
  }
});

// POST /api/positions/withdraw - Withdraw supplied liquidity
positionsRouter.post('/withdraw', requireAuth, async (req: Request, res: Response) => {
  try {
    const { asset, amount } = req.body;
    const caller = req.user!.wallet;

    if (!asset || !amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid asset and positive amount are required' });
    }

    const withdrawAmount = parseFloat(amount);
    const posRes = await query(
      `SELECT * FROM user_positions WHERE user_address = $1 AND asset_address = $2`,
      [caller, asset]
    );

    if (posRes.rowCount === 0 || parseFloat(posRes.rows[0].supply_shares) < withdrawAmount) {
      return res.status(400).json({ error: 'Insufficient supplied shares to withdraw' });
    }

    const reserveRes = await query(`SELECT * FROM reserves WHERE asset_address = $1`, [asset]);
    const reserve = reserveRes.rows[0];
    const available = parseFloat(reserve.total_supplied) - parseFloat(reserve.total_borrowed);

    if (available < withdrawAmount) {
      return res.status(400).json({ error: 'Insufficient pool liquidity to satisfy withdrawal' });
    }

    await query(
      `UPDATE user_positions SET supply_shares = supply_shares - $1, updated_at = NOW() WHERE user_address = $2 AND asset_address = $3`,
      [withdrawAmount, caller, asset]
    );

    await query(
      `UPDATE reserves SET total_supplied = total_supplied - $1, updated_at = NOW() WHERE asset_address = $2`,
      [withdrawAmount, asset]
    );

    const txHash = `0x${Buffer.from('WDR-' + caller.slice(0, 8) + Date.now()).toString('hex').slice(0, 64)}`;
    await query(
      `
      INSERT INTO protocol_events (tx_hash, event_type, actor, asset_address, amount, details)
      VALUES ($1, 'withdraw', $2, $3, $4, $5)
    `,
      [txHash, caller, asset, withdrawAmount, JSON.stringify({ symbol: reserve.symbol })]
    );

    const account = await recalculateAccount(caller);

    res.json({
      success: true,
      txHash,
      withdrawnAmount: withdrawAmount,
      account,
    });
  } catch (err: any) {
    console.error('Error withdrawing asset:', err);
    res.status(500).json({ error: err.message || 'Withdrawal failed' });
  }
});

// POST /api/positions/collateral/deposit - Deposit collateral
positionsRouter.post('/collateral/deposit', requireAuth, async (req: Request, res: Response) => {
  try {
    const { asset, amount } = req.body;
    const caller = req.user!.wallet;

    if (!asset || !amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid asset and positive amount are required' });
    }

    const depositAmount = parseFloat(amount);
    const reserveRes = await query(`SELECT * FROM reserves WHERE asset_address = $1`, [asset]);
    if (reserveRes.rowCount === 0) return res.status(404).json({ error: 'Reserve not found' });
    const reserve = reserveRes.rows[0];

    await query(
      `
      INSERT INTO user_positions (user_address, asset_address, collateral_amount, updated_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (user_address, asset_address) DO UPDATE SET
        collateral_amount = user_positions.collateral_amount + $3,
        updated_at = NOW()
    `,
      [caller, asset, depositAmount]
    );

    const txHash = `0x${Buffer.from('COL-DEP-' + caller.slice(0, 8) + Date.now()).toString('hex').slice(0, 64)}`;
    await query(
      `
      INSERT INTO protocol_events (tx_hash, event_type, actor, asset_address, amount, details)
      VALUES ($1, 'collateral_deposit', $2, $3, $4, $5)
    `,
      [txHash, caller, asset, depositAmount, JSON.stringify({ symbol: reserve.symbol })]
    );

    const account = await recalculateAccount(caller);

    res.json({
      success: true,
      txHash,
      depositedCollateral: depositAmount,
      account,
    });
  } catch (err: any) {
    console.error('Error depositing collateral:', err);
    res.status(500).json({ error: err.message || 'Collateral deposit failed' });
  }
});

// POST /api/positions/collateral/withdraw - Withdraw collateral (guarded by health factor >= 1.0)
positionsRouter.post('/collateral/withdraw', requireAuth, async (req: Request, res: Response) => {
  try {
    const { asset, amount } = req.body;
    const caller = req.user!.wallet;

    if (!asset || !amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid asset and positive amount are required' });
    }

    const withdrawAmount = parseFloat(amount);
    const posRes = await query(
      `SELECT * FROM user_positions WHERE user_address = $1 AND asset_address = $2`,
      [caller, asset]
    );

    if (posRes.rowCount === 0 || parseFloat(posRes.rows[0].collateral_amount) < withdrawAmount) {
      return res.status(400).json({ error: 'Insufficient collateral balance to withdraw' });
    }

    // Tentatively deduct
    await query(
      `UPDATE user_positions SET collateral_amount = collateral_amount - $1 WHERE user_address = $2 AND asset_address = $3`,
      [withdrawAmount, caller, asset]
    );

    const account = await recalculateAccount(caller);
    if (account.totalDebtUsd > 0 && account.healthFactor < 1.0) {
      // Revert rollback
      await query(
        `UPDATE user_positions SET collateral_amount = collateral_amount + $1 WHERE user_address = $2 AND asset_address = $3`,
        [withdrawAmount, caller, asset]
      );
      await recalculateAccount(caller);
      return res.status(400).json({
        error: `Cannot withdraw collateral: Health factor would drop to ${account.healthFactor} (< 1.0). Repay debt first.`,
      });
    }

    const txHash = `0x${Buffer.from('COL-WDR-' + caller.slice(0, 8) + Date.now()).toString('hex').slice(0, 64)}`;
    await query(
      `
      INSERT INTO protocol_events (tx_hash, event_type, actor, asset_address, amount, details)
      VALUES ($1, 'collateral_withdraw', $2, $3, $4, $5)
    `,
      [txHash, caller, asset, withdrawAmount, JSON.stringify({ remainingHealthFactor: account.healthFactor })]
    );

    res.json({
      success: true,
      txHash,
      withdrawnCollateral: withdrawAmount,
      account,
    });
  } catch (err: any) {
    console.error('Error withdrawing collateral:', err);
    res.status(500).json({ error: err.message || 'Collateral withdrawal failed' });
  }
});

// POST /api/positions/borrow - Borrow assets against collateral
positionsRouter.post('/borrow', requireAuth, async (req: Request, res: Response) => {
  try {
    const { asset, amount } = req.body;
    const caller = req.user!.wallet;

    if (!asset || !amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid asset and positive amount are required' });
    }

    const borrowAmount = parseFloat(amount);
    const reserveRes = await query(`SELECT * FROM reserves WHERE asset_address = $1`, [asset]);
    if (reserveRes.rowCount === 0) return res.status(404).json({ error: 'Reserve not found' });
    const reserve = reserveRes.rows[0];

    // Check available pool liquidity
    const available = parseFloat(reserve.total_supplied) - parseFloat(reserve.total_borrowed);
    if (available < borrowAmount) {
      return res.status(400).json({ error: 'Insufficient pool liquidity to borrow this amount' });
    }

    // Check borrow cap
    if (
      parseFloat(reserve.borrow_cap) > 0 &&
      parseFloat(reserve.total_borrowed) + borrowAmount > parseFloat(reserve.borrow_cap)
    ) {
      return res.status(400).json({ error: 'Borrow cap exceeded for this market' });
    }

    // Check borrowing power
    const account = await recalculateAccount(caller);
    const price = parseFloat(reserve.oracle_price_usd) || 1.0;
    const borrowUsd = borrowAmount * price;

    if (account.totalDebtUsd + borrowUsd > account.borrowingPowerUsd) {
      return res.status(400).json({
        error: `Insufficient collateral. Maximum available to borrow is $${account.availableBorrowUsd.toFixed(2)} USD.`,
      });
    }

    const borrowIndex = parseFloat(reserve.borrow_index) || 1.0;
    const scaledAddition = borrowAmount / borrowIndex;

    await query(
      `
      INSERT INTO user_positions (user_address, asset_address, borrow_principal_scaled, updated_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (user_address, asset_address) DO UPDATE SET
        borrow_principal_scaled = user_positions.borrow_principal_scaled + $3,
        updated_at = NOW()
    `,
      [caller, asset, scaledAddition]
    );

    await query(
      `UPDATE reserves SET total_borrowed = total_borrowed + $1, updated_at = NOW() WHERE asset_address = $2`,
      [borrowAmount, asset]
    );

    const txHash = `0x${Buffer.from('BORROW-' + caller.slice(0, 8) + Date.now()).toString('hex').slice(0, 64)}`;
    await query(
      `
      INSERT INTO protocol_events (tx_hash, event_type, actor, asset_address, amount, details)
      VALUES ($1, 'borrow', $2, $3, $4, $5)
    `,
      [txHash, caller, asset, borrowAmount, JSON.stringify({ symbol: reserve.symbol })]
    );

    const updatedAccount = await recalculateAccount(caller);

    res.json({
      success: true,
      txHash,
      borrowedAmount: borrowAmount,
      account: updatedAccount,
    });
  } catch (err: any) {
    console.error('Error borrowing asset:', err);
    res.status(500).json({ error: err.message || 'Borrow failed' });
  }
});

// POST /api/positions/repay - Repay borrowed debt
positionsRouter.post('/repay', requireAuth, async (req: Request, res: Response) => {
  try {
    const { asset, amount, borrower = req.user!.wallet } = req.body;
    const caller = req.user!.wallet;

    if (!asset || !amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid asset and positive amount are required' });
    }

    const repayAmount = parseFloat(amount);
    const reserveRes = await query(`SELECT * FROM reserves WHERE asset_address = $1`, [asset]);
    if (reserveRes.rowCount === 0) return res.status(404).json({ error: 'Reserve not found' });
    const reserve = reserveRes.rows[0];

    const posRes = await query(
      `SELECT * FROM user_positions WHERE user_address = $1 AND asset_address = $2`,
      [borrower, asset]
    );

    if (posRes.rowCount === 0 || parseFloat(posRes.rows[0].borrow_principal_scaled) <= 0) {
      return res.status(400).json({ error: 'Borrower has no outstanding debt in this asset' });
    }

    const borrowIndex = parseFloat(reserve.borrow_index) || 1.0;
    const currentDebt = parseFloat(posRes.rows[0].borrow_principal_scaled) * borrowIndex;

    const actualRepay = Math.min(repayAmount, currentDebt);
    const remainingDebt = currentDebt - actualRepay;
    const newScaled = remainingDebt === 0 ? 0 : remainingDebt / borrowIndex;

    await query(
      `UPDATE user_positions SET borrow_principal_scaled = $1, updated_at = NOW() WHERE user_address = $2 AND asset_address = $3`,
      [newScaled, borrower, asset]
    );

    await query(
      `UPDATE reserves SET total_borrowed = GREATEST(0, total_borrowed - $1), updated_at = NOW() WHERE asset_address = $2`,
      [actualRepay, asset]
    );

    const txHash = `0x${Buffer.from('REPAY-' + caller.slice(0, 8) + Date.now()).toString('hex').slice(0, 64)}`;
    await query(
      `
      INSERT INTO protocol_events (tx_hash, event_type, actor, asset_address, amount, details)
      VALUES ($1, 'repay', $2, $3, $4, $5)
    `,
      [
        txHash,
        caller,
        asset,
        actualRepay,
        JSON.stringify({ borrower, remainingDebt, symbol: reserve.symbol }),
      ]
    );

    const account = await recalculateAccount(borrower);

    res.json({
      success: true,
      txHash,
      repaidAmount: actualRepay,
      remainingDebt,
      account,
    });
  } catch (err: any) {
    console.error('Error repaying asset:', err);
    res.status(500).json({ error: err.message || 'Repayment failed' });
  }
});

