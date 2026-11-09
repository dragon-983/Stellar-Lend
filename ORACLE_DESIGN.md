# ORACLE DESIGN & INTEGRATION SPECIFICATION

This document details the price oracle architecture, SEP-40 compliance specifications, staleness protection heuristics, and safety parameters employed by the **Stellar Lend** protocol.

---

## 1. Architectural Overview

Stellar Lend utilizes decentralized, cryptographically attested price feeds following the **Stellar Ecosystem Proposal 40 (SEP-40)** standard.

```mermaid
sequenceDiagram
    participant OffChain as Multi-Source Aggregators (Binance, Coinbase, Kraken, Pyth)
    participant Publisher as Authorized Oracle Relayer / Band Protocol
    participant SEP40 as SEP-40 Oracle Contract
    participant Pool as Stellar Lend Lending Pool

    OffChain->>Publisher: Fetch Signed VWAP Price Ticks
    Publisher->>SEP40: write_prices(base, quote, price, timestamp)
    Note over SEP40: Validates Signatures & Stores Historical Rounds
    Pool->>SEP40: lastprice(asset_symbol)
    SEP40-->>Pool: PriceData { price: i128, timestamp: u64 }
    Note over Pool: 1. Assert price > 0<br/>2. Assert (now - timestamp) <= 600s
    Pool->>Pool: Compute Solvency & Health Factor
```

---

## 2. SEP-40 Standard Interface

The oracle contract implements the standard SEP-40 interface:

```rust
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

pub trait PriceOracleTrait {
    /// Returns the asset decimal scale used for price data
    fn decimals(env: Env) -> u32;

    /// Returns the latest recorded price data for an asset
    fn lastprice(env: Env, asset: Symbol) -> Option<PriceData>;

    /// Returns historical price data for an asset at a given timestamp
    fn price(env: Env, asset: Symbol, timestamp: u64) -> Option<PriceData>;
}
```

### Protocol Normalization:
- **Base Currency**: USD
- **Oracle Decimals**: 7 ($1.0000000\text{ USD} = 10,000,000$)
- **Asset Symbols**: `Symbol::new(&env, "USDC")`, `Symbol::new(&env, "XLM")`, `Symbol::new(&env, "EURC")`.

---

## 3. Staleness & Deviation Thresholds

### 3.1 Staleness Window: 600 Seconds
The smart contract strictly asserts:

$$\Delta t_{\text{oracle}} = t_{\text{current\_ledger}} - t_{\text{price\_quote}} \le 600\text{ seconds}$$

#### Rationale:
- Stellar ledgers close every ~5 seconds. 600 seconds represents 120 ledgers.
- If an oracle feed halts or relayer transactions fail to confirm within 10 minutes, market data is considered stale.
- Fail-Closed Behavior: The pool rejects borrow operations (`LendError::OracleStalePrice`) and collateral withdrawals. Existing healthy accounts are protected from unjustified liquidations under frozen or distorted quotes.

### 3.2 Heartbeat & Deviation Triggers
In production, oracle relayer nodes emit price updates based on:
1. **Deviation Threshold**: An update is pushed immediately whenever the price of any supported asset shifts by $\ge 0.5\%$.
2. **Heartbeat Timer**: If deviation does not trigger an update, a regular heartbeat update is pushed every 120 seconds ($2$ minutes).

---

## 4. Anomaly Handling & Edge Cases

### 4.1 Zero or Negative Prices
- If `price <= 0`, the transaction fails with `LendError::OracleZeroPrice`.
- Negative prices (which occurred historically in commodity futures) are invalid for cryptographic collateral in Stellar Lend.

### 4.2 Stablecoin Depegging
- Stellar Lend treats stablecoins (such as USDC and EURC) dynamically according to their real oracle feed rather than hardcoded $\$1.00$ assumptions.
- If USDC depegs to $\$0.90$, collateral borrowing capacity drops automatically, protecting the protocol from toxic collateral dumping.

### 4.3 Multi-Source Aggregation Fallback
For production deployment, the oracle aggregator combines medianized feeds from:
1. **Band Protocol** on Stellar.
2. **Pyth Network** entropy/price relays.
3. **Chainlink / Dia** decentralized oracles.
4. Outliers diverging $> 3\%$ from the median cluster are discarded before commit.

---

## 5. Mock Oracle for Testing & Development

For local development and unit testing, Stellar Lend provides `contracts/mock-oracle`:
- Allows arbitrary price manipulation by admin or test harness: `mock_oracle.set_price(symbol, price, timestamp)`.
- Used in integration tests to simulate severe market volatility and trigger liquidations deterministically.

