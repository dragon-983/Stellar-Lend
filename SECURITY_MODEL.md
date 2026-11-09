# SECURITY MODEL — STELLAR LEND

This document outlines the security architecture, invariant guarantees, threat assumptions, and access control policies governing the **Stellar Lend** protocol.

---

## 1. Trust Assumptions & Security Boundaries

Stellar Lend is designed with a defense-in-depth model that minimizes trusted off-chain dependencies:

```
+-----------------------------------------------------------+
|                     STELLAR LEND                          |
|                                                           |
|  +--------------------+        +-----------------------+  |
|  | Soroban Smart      |        | Stellar Classic SEP-41|  |
|  | Lending Contract   |<------>| Token Contracts       |  |
|  +--------------------+        +-----------------------+  |
|            ^                                              |
|            | Validated Prices                             |
|            v                                              |
|  +--------------------+                                   |
|  | SEP-40 Dec. Oracle |                                   |
|  +--------------------+                                   |
+-----------------------------------------------------------+
             ^
             | Non-Authoritative Queries / Indexed Events
             v
+-----------------------------------------------------------+
|  Node.js API & PostgreSQL Cache (Untrusted Read Replica)  |
+-----------------------------------------------------------+
```

### Trust Assumptions:
1. **Soroban Environment Integrity**: The underlying Stellar Soroban Virtual Machine executes Rust bytecode deterministically and enforces cryptographic account authorization (`require_auth`).
2. **Oracle Reliability**: Price feeds submitted to the SEP-40 oracle originate from multi-source aggregators and are cryptographically signed. Contracts reject any quote older than 600 seconds.
3. **Backend Untrusted**: The Node.js server, PostgreSQL database, and Web client are strictly read mirrors and transaction composition helpers. No funds, authorization keys, or settlement calculations depend on off-chain server honesty.

---

## 2. Privileged Roles & Access Control Matrix

The protocol enforces role-based access control via Soroban's address validation mechanisms:

| Role | Operations Authorized | Key Constraints |
| :--- | :--- | :--- |
| **Admin** | `init_reserve`, `update_reserve_params`, `set_oracle`, `transfer_admin` | Requires multisig timelock in production; cannot drain reserve liquidity directly. |
| **Emergency Pauser** | `set_paused(true)` | Dedicated low-latency key to freeze deposits, borrows, and liquidations during an active anomaly. |
| **User (Borrower/Supplier)** | `supply`, `withdraw`, `deposit_collateral`, `withdraw_collateral`, `borrow`, `repay` | Strictly authorized on behalf of `caller` (`user.require_auth()`). Cannot move third-party funds. |
| **Liquidator** | `liquidate` | Anyone can act as liquidator, provided the target account's $HF < 1.0$ and caller supplies debt tokens. |

### Access Control Matrix

| Contract Function | Caller Authorization | Target Account Checks |
| :--- | :--- | :--- |
| `initialize(admin, oracle)` | First caller only | Verifies contract is uninitialized |
| `set_paused(bool)` | `admin.require_auth()` | State boolean toggle |
| `init_reserve(asset, config)`| `admin.require_auth()` | Reserve must not already exist |
| `update_reserve_config(..)` | `admin.require_auth()` | Validates $LTV \le \theta_{liq} \le 95\%$ |
| `supply(user, asset, amount)`| `user.require_auth()` | Pool not paused, reserve active |
| `withdraw(user, asset, amt)` | `user.require_auth()` | Cash liquidity check, burns shares |
| `deposit_collateral(user, ..)`| `user.require_auth()` | Transfers token from user to pool |
| `withdraw_collateral(user, ..)`| `user.require_auth()`| Requires post-withdrawal $HF \ge 1.0$ |
| `borrow(user, asset, amount)`| `user.require_auth()` | Pool liquidity check & post-borrow $HF \ge 1.0$ |
| `repay(user, borrower, amt)` | `user.require_auth()` | Caller pays debt on behalf of `borrower` |
| `liquidate(liquidator, ...)` | `liquidator.require_auth()`| Target $HF < 1.0$, repayment $\le 50\%$ debt |

---

## 3. Core Invariant Guarantees

The smart contracts enforce the following invariant equations on every state-mutating transaction:

### Invariant 1: Health Factor Inviolability
A healthy account ($HF \ge 1.0$) cannot be liquidated. No user can execute a borrow or collateral withdrawal that reduces their post-state Health Factor below 1.0:

$$\forall u, \quad \text{action} \in \{\text{borrow}, \text{withdraw\_collateral}\} \implies HF_{post}(u) \ge 1.0000000$$

### Invariant 2: Conservation of Liquidity
For any reserve asset $i$:

$$\text{Balance}_{\text{token}}(i) \ge D_i$$

Where $D_i$ is recorded unborrowed cash. Total protocol claims equal deposited cash plus outstanding borrows minus protocol reserves:

$$\text{Total Supplied}_i = D_i + B_i - \text{Protocol Reserves}_i$$

### Invariant 3: Precision Safety & Rounding Direction
To protect the solvency of the protocol against dust and rounding exploitation:
- **Collateral Seized**: Rounds DOWN in favor of the protocol/borrower.
- **Accrued Debt**: Rounds UP in favor of the protocol.
- **Protocol Shares Minted**: Rounds DOWN in favor of existing pool depositors.
- **Protocol Shares Burned on Withdrawal**: Rounds UP in favor of the remaining pool.

---

## 4. Specific Attack Defenses

### 4.1 Reentrancy & Cross-Contract Calls
- **Checks-Effects-Interactions (CEI)**: State transitions, debt deduction, and balance decrements occur **before** external token transfers (`client.transfer(...)`).
- **Soroban Reentrancy Isolation**: Soroban prevents uncoordinated cross-contract rentrance through isolated execution contexts and explicit contract authorization tokens.

### 4.2 Stale & Manipulated Oracles
- Every oracle read queries `oracle.last_price(&asset)`.
- If `current_ledger_timestamp - quote.timestamp > 600`, execution reverts immediately with `LendError::OracleStalePrice`.
- If `price <= 0`, execution reverts with `LendError::OracleZeroPrice`.
- Spot prices are never fetched from immediate AMM pool reserves, completely eliminating flash-loan price manipulation vectors.

### 4.3 Integer Overflow & Underflow
- Built entirely in Rust with 128-bit unsigned and signed integers (`i128`, `u128`).
- Checked arithmetic (`checked_add`, `checked_sub`, `checked_mul`, `checked_div`) is used on all financial computations, throwing `LendError::MathOverflow` on invalid boundary breaches.

### 4.4 Flash Loan Protection
- Users cannot borrow against newly unconfirmed or flash-deposited collateral within the same re-entrant context without satisfying the protocol's strict collateralization checks.
- Liquidation bonuses and close factors are capped (max 50% close factor, max 10% bonus) to prevent flash-liquidation draining.

