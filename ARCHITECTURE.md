# Stellar Lend — Architecture Specification

This document details the architectural topology, component boundaries, execution lifecycles, and cryptographic interactions of **Stellar Lend**.

---

## 1. System Topology & Architectural Layers

Stellar Lend separates concerns across three decoupled layers:

```mermaid
graph TD
    subgraph ClientLayer ["Client Presentation Layer (React 19 / Vite :5178)"]
        UI[Stellar Lend Web Interface]
        Freighter[Freighter Wallet Extension]
        Sandbox[5-Role Persona Switcher]
        UI --> Freighter
        UI --> Sandbox
    end

    subgraph ServiceLayer ["Off-Chain Application & Indexer Layer (Node.js :3006)"]
        API[REST API Gateway]
        Auth[Authentication & Role Middleware]
        Indexer[Soroban Event Indexer Engine]
        DB[(PostgreSQL Database)]

        API --> Auth
        Auth --> DB
        Indexer --> DB
    end

    subgraph OnChainLayer ["Stellar Soroban Network (Root of Trust)"]
        RPC[Soroban RPC Endpoint]
        Horizon[Stellar Horizon API]
        PoolContract[Lending Pool Contract]
        OracleContract[SEP-40 Price Oracle Contract]
        TokenContracts[SAC & SEP-41 Token Contracts]

        PoolContract --> OracleContract
        PoolContract --> TokenContracts
    end

    UI -->|REST Queries| API
    UI -->|Sign Transactions| Freighter
    Freighter -->|Submit Invocations| RPC
    Indexer -->|Poll Events getEvents| RPC
    Indexer -->|Query Balances| Horizon
    PoolContract -.->|Emit Audit Events| Indexer
```

---

## 2. On-Chain vs. Off-Chain Architectural Boundary

| Architectural Layer | Component | Core Responsibilities | Trust & Failure Impact |
|---|---|---|---|
| **On-Chain Root** | `LendingPoolContract` | Maintains custody of pool and collateral tokens, calculates interest accrual, validates borrowing power, checks health factor invariants, enforces liquidations. | Uncompromising root of trust. Governed by Stellar Consensus Protocol (SCP). Reverts atomic state if any invariant fails. |
| **On-Chain Oracle** | `SEP-40 Oracle` | Supplies decentralized price feeds $(price, timestamp)$ with decimal precision. | External dependency. Contract verifies freshness ($timestamp \ge now - 600s$). |
| **Off-Chain Indexer** | `StellarLendIndexer` | Ingests contract events (`supply`, `borrow`, `repay`, `liquidate`), reconciles database state, handles RPC retries. | Auxiliary layer. If indexer lags, clients can still query Soroban RPC directly. |
| **Off-Chain API** | `Express Backend` | Caches market data, pre-computes health factors for quick UI rendering, provides sandbox personas. | Non-custodial support layer. Cannot forge signatures or move assets. |
| **Client UI** | `React 19 Application` | Institutional dashboard, market metrics, interactive rate curves, Freighter wallet signing. | Presentation only. |

---

## 3. Core Protocol Sequence Flows

### 3.1 Supply & Share-Based Accounting Flow

```mermaid
sequenceDiagram
    autonumber
    actor Lender as Liquidity Provider (Alice)
    participant UI as Stellar Lend UI
    participant Contract as Lending Pool Contract
    participant Token as Token Contract (USDC)
    participant Indexer as Event Indexer
    participant DB as PostgreSQL

    Lender->>UI: Input 1,000 USDC Supply
    UI->>Contract: supply(from=Alice, asset=USDC, amount=1000)
    Contract->>Contract: require_auth(Alice)
    Contract->>Contract: accrue_interest(USDC)
    Contract->>Contract: shares = (amount * total_shares) / total_supplied
    Contract->>Token: transfer(Alice, Contract, 1000)
    Token-->>Contract: Success
    Contract->>Contract: total_supplied += 1000, user_shares += shares
    Contract-->>Indexer: Emit Event (supply, Alice, 1000, shares)
    Contract-->>UI: Return Shares Minted
    Indexer->>DB: Record protocol_event & update reserves
```

---

### 3.2 Borrowing & Health Factor Validation Flow

```mermaid
sequenceDiagram
    autonumber
    actor Borrower as Borrower (Bob)
    participant UI as Stellar Lend UI
    participant Contract as Lending Pool Contract
    participant Oracle as SEP-40 Oracle
    participant Token as Token Contract (USDC)

    Borrower->>UI: Request Borrow 500 USDC
    UI->>Contract: borrow(borrower=Bob, asset=USDC, amount=500)
    Contract->>Contract: require_auth(Bob)
    Contract->>Contract: accrue_interest(USDC)
    Contract->>Oracle: lastprice(USDC) & lastprice(Collateral)
    Oracle-->>Contract: (Price, Timestamp)
    Contract->>Contract: Verify timestamp is fresh (<= 600s)
    Contract->>Contract: Calculate Account Collateral & Debt USD
    
    alt Debt + Borrow_USD > Borrowing_Power_USD
        Contract-->>UI: Revert: LendError::InsufficientCollateral
    else Debt + Borrow_USD <= Borrowing_Power_USD
        Contract->>Contract: Update user principal scaled debt
        Contract->>Contract: total_borrowed += 500
        Contract->>Token: transfer(Contract, Bob, 500)
        Token-->>Contract: Success
        Contract-->>UI: Return Borrow Success
    end
```

---

### 3.3 Liquidation Execution Flow

```mermaid
sequenceDiagram
    autonumber
    actor Liquidator as Liquidator (Charlie)
    participant Contract as Lending Pool Contract
    participant Oracle as SEP-40 Oracle
    participant TokenDebt as Debt Token (USDC)
    participant TokenCol as Collateral Token (XLM)

    Liquidator->>Contract: liquidate(Charlie, Dave, XLM, USDC, 1000)
    Contract->>Contract: require_auth(Charlie)
    Contract->>Contract: accrue_interest(XLM & USDC)
    Contract->>Contract: Calculate Dave Health Factor (HF)
    
    alt Health Factor >= 1.0 (Healthy)
        Contract-->>Liquidator: Revert: LendError::PositionHealthy
    else Health Factor < 1.0 (Insolvent)
        Contract->>Contract: Verify debt_to_cover <= 50% max close factor
        Contract->>Oracle: Fetch Prices P_debt and P_col
        Contract->>Contract: col_seized = (debt_repaid_usd * 1.08) / P_col
        Contract->>Contract: protocol_fee = col_seized * 0.02
        Contract->>Contract: liquidator_reward = col_seized - protocol_fee
        Contract->>TokenDebt: transfer(Charlie, Contract, debt_repaid)
        Contract->>TokenCol: transfer(Contract, Charlie, liquidator_reward)
        Contract->>Contract: Reduce Dave debt & collateral
        Contract-->>Liquidator: Liquidation Complete
    end
```

---

## 4. Soroban Instance Storage Model

The contract relies on `Env::storage().instance()` for low-overhead, contract-scoped state storage:

```rust
pub enum DataKey {
    Admin,                              // Address
    Oracle,                             // Address
    Paused,                             // bool
    Reserves,                           // Vec<Address>
    Reserve(Address),                   // ReserveData struct
    UserCollateral(Address, Address),   // (user, asset) -> i128
    UserSupplyShares(Address, Address), // (user, asset) -> i128
    UserBorrow(Address, Address),       // (user, asset) -> UserBorrowPosition struct
}
```

Instance storage entries are persistent and their lifetime is extended using Soroban's `extend_ttl` mechanism to guarantee permanent availability.

