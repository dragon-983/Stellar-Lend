# Stellar Lend — Decentralized Lending Protocol on Stellar

<div align="center">
  <h3>Institutional-Grade Non-Custodial Lending and Borrowing Infrastructure</h3>
  <p><strong>Powered by Soroban Smart Contracts on the Stellar Network</strong></p>
</div>

---

## 🌟 Executive Overview

**Stellar Lend** is an open-source, non-custodial decentralized lending and borrowing protocol built natively on the Stellar blockchain using Soroban smart contracts. The protocol enables users to:
1. **Supply Supported Assets**: Deposit capital (USDC, XLM, EURC) into lending pools and earn yield automatically compounded by borrowers.
2. **Borrow Against Collateral**: Lock eligible collateral assets and borrow against them up to strict, on-chain enforced Loan-to-Value (LTV) limits.
3. **Withdraw Liquidity Safely**: Redeem pool shares for underlying principal plus accrued interest whenever pool liquidity permits.
4. **Enforce Solvency & Health Factors**: Account risk is continuously evaluated on-chain via Health Factor metrics ($HF$). Collateral withdrawals that would render a position unhealthy ($HF < 1.0$) are unconditionally rejected by the contract.
5. **Decentralized Liquidation Engine**: When an account becomes under-collateralized ($HF < 1.0$), any third-party liquidator can repay up to 50% of the borrower's debt in exchange for seized collateral at an 8% discount, preserving overall protocol solvency.
6. **Piecewise Kinked Interest Rate Model**: Dynamically adjusts borrowing and lending APYs based on capital utilization ($U$), penalizing excessive pool drain with steep secondary slopes to attract new deposits.
7. **SEP-40 Price Oracle Verification**: Verifies asset valuations using decentralized price feeds, rejecting stale or malformed quotes.

---

## 🏛️ System Architecture

```
+-----------------------------------------------------------------------------------+
|                                  USER INTERFACE                                    |
|             React 19 + TypeScript + Vite + Tailwind CSS v4 (Port 5178)            |
|       - Dashboard & Markets   - User Portfolio & Collateral  - Liquidation Center |
|       - Risk Disclosures      - Activity Audit Trail         - 5-Role Sandbox     |
|       - Freighter Wallet Adapter                                                  |
+-----------------------------------------------------------------------------------+
                                    |
                REST API & Signatures (Port 3006)
                                    v
+-----------------------------------------------------------------------------------+
|                           BACKEND & EVENT INDEXER                                 |
|                       Node.js + Express + TypeScript                               |
|       - REST Endpoints (/api/markets, /api/positions, /api/liquidations)          |
|       - Soroban RPC & Horizon Event Ingestion Engine                              |
|       - Idempotent State Reconciliation & Audit Trail Storage                     |
|       - PostgreSQL Persistence & Performance Indexes                              |
+-----------------------------------------------------------------------------------+
                                    |
                 Soroban RPC / Horizon Protocol Interaction
                                    v
+-----------------------------------------------------------------------------------+
|                        SOROBAN SMART CONTRACTS (Stellar)                          |
|                                                                                   |
|  1. Lending Pool Contract (`contracts/lending-pool/`):                             |
|     - initialize()              - init_reserve()         - update_reserve_config()|
|     - supply()                  - withdraw()             - deposit_collateral()   |
|     - withdraw_collateral()     - borrow()               - repay()                |
|     - liquidate()               - accrue_interest()      - set_paused()           |
|                                                                                   |
|  2. SEP-40 Mock Oracle Contract (`contracts/mock-oracle/`):                       |
|     - lastprice()               - set_price()            - decimals()             |
+-----------------------------------------------------------------------------------+
```

---

## 🚀 Quickstart Guide

### Prerequisites
- **Node.js**: v20+ or v22+
- **Rust & Cargo**: 1.84+ (with `wasm32-unknown-unknown` target)
- **PostgreSQL**: 14+ running locally or via Docker
- **Freighter Browser Extension**: (Optional, for browser wallet testing)

### 1. Enter Project Directory
```bash
cd ~/Desktop/stellar-lend
```

### 2. Configure Environment & Database
```bash
cp .env.example .env
createdb stellar_lend
createdb stellar_lend_test

psql -d stellar_lend -f database/migrations/001_initial_schema.sql
psql -d stellar_lend -f database/seeds/001_seed_dev.sql
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Build Smart Contract WASM
```bash
npm run build:contracts
```
*Generated bytecode is stored at `contracts/target/wasm32-unknown-unknown/release/stellar_lend_pool.wasm` (30 KB).*

### 5. Run Automated Tests
```bash
# 1. Run Soroban smart contract tests (14 Rust unit & boundary tests)
npm run test:contracts

# 2. Run Backend API integration & Frontend Vitest test suites (19 tests)
npm test
```
*All 33 automated tests pass with a 100% success rate.*

### 6. Launch Application
```bash
npm run dev
```

Access the running services:
- **Web Interface**: [http://localhost:5178](http://localhost:5178)
- **Backend API**: [http://localhost:3006](http://localhost:3006)
- **API Health Check**: [http://localhost:3006/api/health](http://localhost:3006/api/health)

---

## 💼 Live Demo & Multi-Role Sandbox Walkthrough

Stellar Lend provides a built-in **Sandbox Persona Switcher** in the UI header to simulate complete multi-party interactions in under 2 minutes:

1. **Open the App**: Visit `http://localhost:5178`.
2. **Switch Personas**: Click **"Switch Persona / Wallet"** in the top-right header:
   - **Alice (Liquidity Provider)**: Supply 1,000 USDC into the pool to earn lending yield.
   - **Bob (Healthy Borrower)**: Inspect your $12,500 XLM collateral. Borrow 500 USDC. Attempt to withdraw all collateral to see the on-chain Health Factor safety rejection.
   - **Dave (At-Risk Borrower)**: Dave's account has a Health Factor of **0.9375 (< 1.0)** due to market price movements.
   - **Charlie (Liquidator Node)**: Switch to Charlie, navigate to **Liquidations**, and click **Liquidate Position** on Dave's account. Watch Charlie repay 50% of Dave's debt in exchange for seized XLM collateral with an **8% liquidation bonus**.
3. **Inspect the Audit Trail**: Navigate to **Audit Trail** to see the cryptographic record of all operations, complete with transaction hashes.

---

## 🧪 Automated Test Verification Matrix

| Component | Test Suite | Results | Details |
|---|---|---|---|
| **Soroban Smart Contract** | `contracts/lending-pool/src/test.rs` | **14 / 14 Passed** | Invariant testing, utilization rate curves, health factor bounds, liquidations, oracle staleness, supply/borrow caps |
| **Backend Event Indexer** | `backend/test/api.test.ts` | **14 / 14 Passed** | Markets listing, curve calculations, supply/borrow validation, liquidation execution, audit trail |
| **Frontend UI Suite** | `frontend/test/app.test.ts` | **5 / 5 Passed** | Currency formatting, percent calculations, address truncations |

**Total: 33 Automated Tests Passed (100% Pass Rate).**

---

## 📂 Repository Structure

```
stellar-lend/
├── contracts/
│   ├── Cargo.toml                  # Cargo workspace definition
│   ├── lending-pool/               # Core lending pool contract
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs              # 18 public contract entrypoints
│   │       ├── types.rs            # ReserveConfig, ReserveData, UserAccountData, LendError
│   │       ├── math.rs             # Fixed-point math, rate curves, conversions
│   │       ├── oracle.rs           # SEP-40 oracle client & staleness verification
│   │       ├── events.rs           # Typed contract event emissions
│   │       └── test.rs             # 14 unit and integration tests
│   └── mock-oracle/                # Standard SEP-40 compliant mock oracle
├── database/
│   ├── migrations/
│   │   └── 001_initial_schema.sql  # PostgreSQL schema (reserves, positions, events)
│   └── seeds/
│       └── 001_seed_dev.sql        # Realistic dev seed data
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── app.ts                  # Express application setup
│   │   ├── index.ts                # Server runner (Port 3006)
│   │   ├── config.ts               # Network & database config
│   │   ├── db.ts                   # PostgreSQL pool
│   │   ├── auth.ts                 # Demo personas & auth middleware
│   │   ├── stellar.ts              # Horizon & Soroban RPC integrations
│   │   ├── indexer.ts              # Blockchain event indexer engine
│   │   └── routes/                 # Markets, Positions, Liquidations, Events, Health
│   └── test/
│       └── api.test.ts             # Vitest backend integration tests
├── frontend/
│   ├── package.json
│   ├── vite.config.ts              # Port 5178 + API proxy
│   ├── src/
│   │   ├── components/             # Dashboard, Markets, Portfolio, Collateral, Liquidations, Modals
│   │   ├── lib/                    # API client, Freighter adapter, formatters
│   │   ├── App.tsx                 # Core application controller
│   │   └── index.css               # Tailwind CSS v4 styles
│   └── test/
│       └── app.test.ts             # Client formatters test
├── docs/                           # Complete architectural & risk specifications
├── scripts/
│   └── dev.js                      # Concurrent dev server runner
└── package.json                    # Root npm workspace
```

---

## 📜 Compliance & Disclaimers

Built strictly for Stellar Testnet research and deployment. Do not use real funds or Mainnet private keys.

