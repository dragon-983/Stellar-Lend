-- Stellar Lend: Realistic Development Seed Data
BEGIN;

TRUNCATE TABLE protocol_events, liquidations, user_positions, user_accounts, reserves RESTART IDENTITY CASCADE;

-- Initial Reserves
INSERT INTO reserves (
    asset_address, symbol, name, decimals, reserve_factor, base_rate, optimal_util, slope1, slope2, ltv, liq_threshold, liq_bonus, supply_cap, borrow_cap, total_supplied, total_borrowed, borrow_index, oracle_price_usd
) VALUES
(
    'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC',
    'USDC',
    'USD Coin (Stellar)',
    7,
    1000, -- 10%
    200,  -- 2%
    8000, -- 80%
    400,  -- 4%
    7500, -- 75%
    8000, -- 80%
    8500, -- 85%
    500,  -- 5%
    10000000.0,
    8000000.0,
    250000.0,
    175000.0,
    1.0250000,
    1.0000000
),
(
    'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCXLM',
    'XLM',
    'Stellar Lumens',
    7,
    1000, -- 10%
    200,  -- 2%
    7000, -- 70%
    500,  -- 5%
    8000, -- 80%
    7000, -- 70%
    7500, -- 75%
    800,  -- 8%
    50000000.0,
    35000000.0,
    1200000.0,
    450000.0,
    1.0180000,
    0.1250000
),
(
    'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCEURC',
    'EURC',
    'Euro Coin (Stellar)',
    7,
    1000, -- 10%
    150,  -- 1.5%
    7500, -- 75%
    450,  -- 4.5%
    7000, -- 70%
    7500, -- 75%
    8000, -- 80%
    600,  -- 6%
    5000000.0,
    4000000.0,
    80000.0,
    32000.0,
    1.0120000,
    1.0800000
);

-- Seed User Positions
-- 1. Alice (Lender): Supplied 50,000 USDC
INSERT INTO user_positions (user_address, asset_address, collateral_amount, supply_shares, borrow_principal_scaled)
VALUES
('GAALICE111111111111111111111111111111111111111111111111111', 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC', 0, 50000.0, 0);

-- 2. Bob (Borrower - Healthy): Deposited 100,000 XLM as collateral ($12,500), borrowed 5,000 USDC. HF = (12,500 * 0.75) / 5000 = 1.875
INSERT INTO user_positions (user_address, asset_address, collateral_amount, supply_shares, borrow_principal_scaled)
VALUES
('GABOB2222222222222222222222222222222222222222222222222222', 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCXLM', 100000.0, 0, 0),
('GABOB2222222222222222222222222222222222222222222222222222', 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC', 0, 0, 4878.0487804);

INSERT INTO user_accounts (user_address, total_collateral_usd, total_debt_usd, borrowing_power_usd, liquidation_threshold_usd, health_factor)
VALUES
('GABOB2222222222222222222222222222222222222222222222222222', 12500.0, 5000.0, 8750.0, 9375.0, 1.8750);

-- 3. Dave (Borrower - Unhealthy / At Risk): Deposited 40,000 XLM ($5,000), borrowed 4,000 USDC. HF = (5,000 * 0.75) / 4,000 = 0.9375 (< 1.0! Ready for liquidation demo)
INSERT INTO user_positions (user_address, asset_address, collateral_amount, supply_shares, borrow_principal_scaled)
VALUES
('GADAVE444444444444444444444444444444444444444444444444444', 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCXLM', 40000.0, 0, 0),
('GADAVE444444444444444444444444444444444444444444444444444', 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC', 0, 0, 3902.4390243);

INSERT INTO user_accounts (user_address, total_collateral_usd, total_debt_usd, borrowing_power_usd, liquidation_threshold_usd, health_factor)
VALUES
('GADAVE444444444444444444444444444444444444444444444444444', 5000.0, 4000.0, 3500.0, 3750.0, 0.9375);

-- 4. Protocol Events
INSERT INTO protocol_events (tx_hash, ledger_sequence, event_type, actor, asset_address, amount, details)
VALUES
(
    '0x1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b',
    5120010,
    'reserve_init',
    'GAADMIN999999999999999999999999999999999999999999999999999',
    'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC',
    10000000.0,
    '{"symbol": "USDC", "ltv": 8000, "liq_threshold": 8500}'
),
(
    '0x2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c',
    5120045,
    'supply',
    'GAALICE111111111111111111111111111111111111111111111111111',
    'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC',
    50000.0,
    '{"shares": 50000.0}'
),
(
    '0x3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
    5120090,
    'borrow',
    'GABOB2222222222222222222222222222222222222222222222222222',
    'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC',
    5000.0,
    '{"collateral_asset": "XLM", "collateral_amount": 100000.0, "health_factor": 1.875}'
);

COMMIT;

