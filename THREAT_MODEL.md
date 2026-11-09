# THREAT MODEL — STELLAR LEND

This document details the threat landscape, adversarial vectors, impact assessments, and mitigation controls engineered into the **Stellar Lend** architecture.

---

## 1. Threat Taxonomy & Severity Matrix

| Threat Identifier | Attack Vector | Severity | Likelihood | Protocol Mitigation |
| :--- | :--- | :--- | :--- | :--- |
| **THREAT-01** | Spot AMM Price Manipulation | Critical | Low | SEP-40 Decoupled Oracle with staleness check |
| **THREAT-02** | Stale / Frozen Price Feed | High | Medium | 600s staleness timeout, reverts with `OracleStalePrice` |
| **THREAT-03** | Flash Crash / Cascading Liquidations | High | Medium | Conservative LTV (75%), 50% Close Factor |
| **THREAT-04** | Collateral Drain via Reentrancy | Critical | Low | Soroban auth trees, strict CEI pattern |
| **THREAT-05** | Bad Debt Socialization | Medium | Low | Reserve Factor Treasury + overcollateralization cushion |
| **THREAT-06** | Liquidation MEV / Front-Running | Low | High | Stellar Consensus Protocol (SCP) deterministic fee bidding |
| **THREAT-07** | Dust Account Griefing | Low | High | Minimum deposit & borrow thresholds ($10 USD) |
| **THREAT-08** | Admin Key Compromise | Critical | Low | Timelocked Multisig governance roadmap |

---

## 2. In-Depth Adversarial Analysis

### 2.1 Threat 1: Oracle Manipulation Attacks
- **Attacker Goal**: Artificially inflate collateral value or deflate borrowed asset value to over-borrow and default profitably.
- **Exploit Vector**: If the lending pool used on-chain DEX AMM spot prices (e.g., Soroswap or SDEX constant-product pools), an attacker could execute a large swap in a single transaction, borrow against skewed prices, and dump the collateral.
- **Mitigation in Stellar Lend**:
  1. The protocol strictly forbids querying AMM reserves directly.
  2. The protocol integrates SEP-40 compliant price feeds aggregated across off-chain centralized and decentralized venues with volume-weighted medians.
  3. Prices older than 10 minutes (600s) fail closed, halting borrows and collateral withdrawals.

### 2.2 Threat 2: Cascading Flash Crashes
- **Attacker Goal / Market Condition**: High volatility in collateral asset (e.g., XLM drops 40% in minutes), causing many positions to breach liquidation thresholds simultaneously.
- **Risk**: Liquidators fail to keep pace, collateral value drops below debt value, generating protocol bad debt.
- **Mitigation in Stellar Lend**:
  1. **Safety Margin**: A generous buffer between LTV ($75\%$) and Liquidation Threshold ($80\%$) provides a $500$ bps buffer for borrowers to adjust their positions or add collateral.
  2. **Close Factor Capping**: Only $50\%$ of debt can be liquidated in a single call, preventing total collateral fire-sales and giving accounts an opportunity to rebalance.
  3. **High Liquidation Incentive**: $5\% - 8\%$ liquidation bonus incentivizes competitive, automated liquidation bots.

### 2.3 Threat 3: Reentrancy & Cross-Contract State Hijacking
- **Attacker Goal**: Drain underlying pool assets by intercepting callback execution before state variables are updated.
- **Risk Analysis**: Unlike EVM with raw fallback hooks, Soroban uses deterministic invocation trees with host-enforced authorization.
- **Mitigation in Stellar Lend**:
  1. Strict adherence to **Checks-Effects-Interactions (CEI)**.
  2. Internal user debt and collateral accounting balances are mutated and saved in Soroban contract storage before initiating the host token transfer `token_client.transfer(...)`.

### 2.4 Threat 4: Liquidation Frontrunning & Miner Extractable Value (MEV)
- **Attacker Goal**: Front-run liquidators to steal the liquidation bonus, or front-run borrowers who attempt to repay or top up collateral.
- **Stellar Specifics**: Stellar uses the Stellar Consensus Protocol (SCP) with federated voting rounds and ledger fee bidding rather than PoW/PoS block-builder priority auctions.
- **Mitigation in Stellar Lend**:
  1. Transactions within a ledger are sorted by transaction fee bids and executed deterministically.
  2. The backend indexer exposes open liquidation opportunities transparently to any liquidator.

### 2.5 Threat 5: Bad Debt Accumulation
- **Attacker Goal / Market Failure**: Borrowers abandon underwater positions when debt exceeds collateral.
- **Mitigation in Stellar Lend**:
  1. Each reserve accumulates protocol fees via the Reserve Factor ($10\%$) into an insurance pool.
  2. If an account is liquidated when collateral is insufficient to cover total debt, the remaining debt can be cleared against accrued reserves.

---

## 3. Operational Risk Controls

```mermaid
flowchart TD
    A[Market Anomaly Detected] --> B{Price Deviation > 15% OR Stale > 600s?}
    B -- Yes --> C[Automated Oracle Pause / Revert]
    B -- No --> D{Reserve Cash Utilization > 95%?}
    D -- Yes --> E[Slope 2 High Jump Rate Accrual]
    E --> F[Incentivize Immediate Repayment]
    D -- No --> G[Normal Operation]
```

1. **Circuit Breakers**: Admin or emergency operator can trigger `set_paused(true)` to freeze non-repayment state changes.
2. **Kinked Interest Jump**: If liquidity drops below $20\%$, borrow interest rates surge up to $150\%$ APR, penalizing borrowers and encouraging suppliers to deposit new cash.

