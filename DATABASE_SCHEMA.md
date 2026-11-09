# DATABASE SCHEMA SPECIFICATION — STELLAR LEND

This document specifies the PostgreSQL relational schema, entity relationships, index design, query optimization, and append-only audit trail guarantees for **Stellar Lend**.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    RESERVES ||--o{ USER_POSITIONS : contains
    USER_ACCOUNTS ||--o{ USER_POSITIONS : owns
    USER_ACCOUNTS ||--o{ LIQUIDATIONS : target_of
    USER_ACCOUNTS ||--o{ PROTOCOL_EVENTS : emits

    RESERVES {
        VARCHAR(16) asset_symbol PK
        VARCHAR(64) asset_contract_id UK
        INT decimals
        DECIMAL price_usd
        DECIMAL total_supply
        DECIMAL total_borrows
        DECIMAL available_cash
        DECIMAL utilization_rate
        INT borrow_rate_bps
        INT supply_rate_bps
        INT max_ltv_bps
        INT liquidation_threshold_bps
        INT liquidation_bonus_bps
        BOOLEAN is_paused
        TIMESTAMPTZ updated_at
    }

    USER_ACCOUNTS {
        VARCHAR(64) user_address PK
        DECIMAL total_collateral_usd
        DECIMAL total_debt_usd
        DECIMAL borrowing_power_usd
        DECIMAL health_factor
        BOOLEAN is_liquidatable
        TIMESTAMPTZ updated_at
    }

    USER_POSITIONS {
        SERIAL id PK
        VARCHAR(64) user_address FK
        VARCHAR(16) asset_symbol FK
        DECIMAL supplied_amount
        DECIMAL collateral_amount
        DECIMAL borrowed_amount
        TIMESTAMPTZ updated_at
    }

    LIQUIDATIONS {
        SERIAL id PK
        VARCHAR(64) liquidator_address
        VARCHAR(64) borrower_address FK
        VARCHAR(16) debt_asset
        DECIMAL debt_repaid
        VARCHAR(16) collateral_asset
        DECIMAL collateral_seized
        DECIMAL collateral_seized_usd
        DECIMAL liquidation_bonus_usd
        VARCHAR(64) tx_hash UK
        TIMESTAMPTZ created_at
    }

    PROTOCOL_EVENTS {
        SERIAL id PK
        VARCHAR(32) event_type
        VARCHAR(64) user_address
        VARCHAR(16) asset_symbol
        DECIMAL amount
        JSONB payload
        VARCHAR(64) tx_hash
        TIMESTAMPTZ created_at
    }
```

---

## 2. Table Definitions & Constraints

### 2.1 `reserves`
Tracks global liquidity pool parameters and aggregate amounts for each supported asset.
- **Primary Key**: `asset_symbol`
- **Key Constraints**:
  - `max_ltv_bps <= liquidation_threshold_bps` (Guarantees safety margin before liquidation).
  - `liquidation_threshold_bps <= 9500` (Caps liquidation threshold at 95% to avoid unavoidable bad debt).

### 2.2 `user_accounts`
Maintains cached account-level solvency metrics for instant high-frequency risk monitoring.
- **Primary Key**: `user_address`
- **Key Indices**:
  - `idx_user_accounts_health_factor (health_factor)`: Enables $O(\log N)$ discovery of liquidatable accounts ($HF < 1.0$).
  - `idx_user_accounts_liquidatable (is_liquidatable)`: Partial index for liquidator bot polling.

### 2.3 `user_positions`
Tracks granular per-asset balances for each user (deposit shares, active collateral, and active borrow debt).
- **Unique Constraint**: `UNIQUE(user_address, asset_symbol)`
- **Foreign Keys**: Cascades on `user_accounts(user_address)` and `reserves(asset_symbol)`.

### 2.4 `liquidations`
Permanent historical ledger of all executed liquidation liquidations.
- **Unique Constraint**: `tx_hash` (prevents double indexing).
- **Index**: `idx_liquidations_borrower (borrower_address)`.

### 2.5 `protocol_events`
Append-only immutable event log mirrored from on-chain Soroban contract events.
- **Constraints**: Inserts only; no `UPDATE` or `DELETE` grants permitted.
- **Index**: `idx_protocol_events_type_created (event_type, created_at DESC)`.

---

## 3. Query Optimization & Indexing Strategy

### Finding Liquidatable Accounts Efficiently
Liquidator bots and the frontend monitoring dashboard run periodic queries to flag underwater borrowers:

```sql
SELECT 
    user_address, 
    total_collateral_usd, 
    total_debt_usd, 
    health_factor
FROM user_accounts
WHERE is_liquidatable = TRUE OR health_factor < 1.0000
ORDER BY health_factor ASC
LIMIT 50;
```
Execution plan utilizes `idx_user_accounts_health_factor` index scan with zero disk sort overhead.

### Immutability Guarantees
The `protocol_events` table enforces an append-only architecture:
```sql
REVOKE UPDATE, DELETE ON protocol_events FROM PUBLIC;
```
All state transitions recorded by the indexer are cryptographically tied to verified Stellar ledger sequence numbers and transaction hashes.

