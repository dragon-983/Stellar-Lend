-- Stellar Lend: Initial Relational Database Schema
BEGIN;

CREATE TABLE IF NOT EXISTS reserves (
    asset_address VARCHAR(64) PRIMARY KEY,
    symbol VARCHAR(16) NOT NULL,
    name VARCHAR(64) NOT NULL,
    decimals INTEGER NOT NULL DEFAULT 7,
    reserve_factor INTEGER NOT NULL DEFAULT 1000, -- bps (10%)
    base_rate INTEGER NOT NULL DEFAULT 200,       -- bps (2%)
    optimal_util INTEGER NOT NULL DEFAULT 8000,   -- bps (80%)
    slope1 INTEGER NOT NULL DEFAULT 400,          -- bps (4%)
    slope2 INTEGER NOT NULL DEFAULT 7500,         -- bps (75%)
    ltv INTEGER NOT NULL DEFAULT 7500,            -- bps (75%)
    liq_threshold INTEGER NOT NULL DEFAULT 8000,  -- bps (80%)
    liq_bonus INTEGER NOT NULL DEFAULT 500,       -- bps (5%)
    supply_cap NUMERIC(28, 7) NOT NULL DEFAULT 10000000.0,
    borrow_cap NUMERIC(28, 7) NOT NULL DEFAULT 8000000.0,
    total_supplied NUMERIC(28, 7) NOT NULL DEFAULT 0.0,
    total_borrowed NUMERIC(28, 7) NOT NULL DEFAULT 0.0,
    borrow_index NUMERIC(28, 7) NOT NULL DEFAULT 1.0,
    oracle_price_usd NUMERIC(20, 7) NOT NULL DEFAULT 1.0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_frozen BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_positions (
    id BIGSERIAL PRIMARY KEY,
    user_address VARCHAR(64) NOT NULL,
    asset_address VARCHAR(64) NOT NULL REFERENCES reserves(asset_address) ON DELETE CASCADE,
    collateral_amount NUMERIC(28, 7) NOT NULL DEFAULT 0.0,
    supply_shares NUMERIC(28, 7) NOT NULL DEFAULT 0.0,
    borrow_principal_scaled NUMERIC(28, 7) NOT NULL DEFAULT 0.0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_asset UNIQUE (user_address, asset_address)
);

CREATE TABLE IF NOT EXISTS user_accounts (
    user_address VARCHAR(64) PRIMARY KEY,
    total_collateral_usd NUMERIC(28, 7) NOT NULL DEFAULT 0.0,
    total_debt_usd NUMERIC(28, 7) NOT NULL DEFAULT 0.0,
    borrowing_power_usd NUMERIC(28, 7) NOT NULL DEFAULT 0.0,
    liquidation_threshold_usd NUMERIC(28, 7) NOT NULL DEFAULT 0.0,
    health_factor NUMERIC(20, 4) NOT NULL DEFAULT 9999.0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS liquidations (
    id BIGSERIAL PRIMARY KEY,
    tx_hash VARCHAR(66) NOT NULL,
    liquidator VARCHAR(64) NOT NULL,
    borrower VARCHAR(64) NOT NULL,
    collateral_asset VARCHAR(64) NOT NULL REFERENCES reserves(asset_address),
    debt_asset VARCHAR(64) NOT NULL REFERENCES reserves(asset_address),
    debt_repaid NUMERIC(28, 7) NOT NULL,
    collateral_seized NUMERIC(28, 7) NOT NULL,
    protocol_fee NUMERIC(28, 7) NOT NULL,
    ledger_sequence BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS protocol_events (
    id BIGSERIAL PRIMARY KEY,
    tx_hash VARCHAR(66),
    ledger_sequence BIGINT,
    event_type VARCHAR(50) NOT NULL,
    actor VARCHAR(64) NOT NULL,
    asset_address VARCHAR(64),
    amount NUMERIC(28, 7),
    details JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_positions_user ON user_positions(user_address);
CREATE INDEX IF NOT EXISTS idx_user_accounts_health ON user_accounts(health_factor);
CREATE INDEX IF NOT EXISTS idx_protocol_events_type_time ON protocol_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_protocol_events_actor ON protocol_events(actor);
CREATE INDEX IF NOT EXISTS idx_liquidations_borrower ON liquidations(borrower);

COMMIT;
