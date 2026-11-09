# REST API & INTEGRATION REFERENCE — STELLAR LEND

The Stellar Lend backend service provides a high-performance REST API and transaction builder service for clients, indexers, and automated liquidation bots.

- **Base URL**: `http://localhost:3006/api`
- **Network**: Stellar Testnet
- **Data Serialization**: JSON (`Content-Type: application/json`)

---

## 1. System & Health Endpoints

### `GET /api/health`
Returns the operational health of the backend, database connection, and Stellar RPC sync status.

#### Response:
```json
{
  "status": "healthy",
  "protocol": "Stellar Lend - Decentralized Lending Protocol on Stellar",
  "stellar": {
    "network": "testnet",
    "rpcUrl": "https://soroban-testnet.stellar.org",
    "horizonUrl": "https://horizon-testnet.stellar.org",
    "lendingPoolContractId": "CBLENDINGPOOLSTELLARLEND777777777777777777777777777777777",
    "priceOracleContractId": "CBORACLESTELLARLEND8888888888888888888888888888888888888",
    "usdcContractId": "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC",
    "xlmContractId": "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCXLM"
  },
  "indexer": {
    "status": "synced",
    "activeMarkets": 3,
    "indexedEventsCount": 7
  },
  "timestamp": "2026-11-06T06:52:21.255Z"
}
```

---

## 2. Markets & Reserves

### `GET /api/markets`
Retrieves aggregated protocol overview statistics and detailed telemetry for all active lending markets.

#### Response:
```json
{
  "success": true,
  "protocolStats": {
    "totalValueLockedUsd": 487400,
    "totalBorrowedUsd": 265310,
    "availableLiquidityUsd": 222090,
    "protocolUtilization": 54.43,
    "activeMarketsCount": 3
  },
  "markets": [
    {
      "assetSymbol": "USDC",
      "assetContractId": "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC",
      "decimals": 7,
      "priceUsd": 1.0,
      "totalSupply": 200000,
      "totalBorrows": 125000,
      "availableCash": 75000,
      "utilizationRate": 62.5,
      "borrowRateBps": 512,
      "borrowApr": 5.12,
      "supplyRateBps": 288,
      "supplyApy": 2.88,
      "maxLtvBps": 8000,
      "liquidationThresholdBps": 8500,
      "liquidationBonusBps": 500,
      "isPaused": false
    }
  ]
}
```

### `GET /api/markets/:assetSymbol`
Retrieves parameters and real-time state for a single reserve market.

---

## 3. User Positions & Solvency

### `GET /api/positions/:userAddress`
Fetches the complete collateral, borrow balance, available borrow power, and Health Factor for a given account.

#### Response:
```json
{
  "success": true,
  "userAddress": "GBOBBORROWERHEALTHYSTELLARLEND2222222222222222222222222222",
  "summary": {
    "totalCollateralUsd": 125000,
    "totalDebtUsd": 60000,
    "borrowingPowerUsd": 100000,
    "availableBorrowPowerUsd": 40000,
    "healthFactor": 1.7708,
    "isLiquidatable": false
  },
  "collateral": [
    {
      "assetSymbol": "USDC",
      "amount": 125000,
      "valueUsd": 125000,
      "maxLtvBps": 8000,
      "liquidationThresholdBps": 8500
    }
  ],
  "borrows": [
    {
      "assetSymbol": "USDC",
      "amount": 60000,
      "valueUsd": 60000,
      "borrowApr": 5.12
    }
  ]
}
```

---

## 4. Liquidation Opportunities

### `GET /api/liquidations/at-risk`
Lists all accounts currently under-collateralized ($HF < 1.0$) or at high liquidation risk ($HF < 1.15$).

#### Response:
```json
{
  "success": true,
  "count": 1,
  "liquidatablePositions": [
    {
      "userAddress": "GDAVEATRISKBORROWERSTELLARLEND3333333333333333333333333333",
      "totalCollateralUsd": 50000,
      "totalDebtUsd": 40000,
      "liquidationThresholdUsd": 37500,
      "healthFactor": 0.9375,
      "isLiquidatable": true,
      "collaterals": [
        { "assetSymbol": "XLM", "amount": 500000, "valueUsd": 50000 }
      ],
      "borrows": [
        {
          "assetSymbol": "USDC",
          "amount": 40000,
          "valueUsd": 40000,
          "maxRepayAllowed": 20000
        }
      ]
    }
  ]
}
```

---

## 5. Protocol Actions & Transaction Execution

All protocol state mutations support both simulated execution and Freighter transaction submission.

### `POST /api/positions/supply`
**Body:**
```json
{
  "userAddress": "GALICELENDERSTELLARLEND1111111111111111111111111111111111",
  "assetSymbol": "USDC",
  "amount": 5000
}
```

### `POST /api/positions/borrow`
**Body:**
```json
{
  "userAddress": "GBOBBORROWERHEALTHYSTELLARLEND2222222222222222222222222222",
  "assetSymbol": "USDC",
  "amount": 1000
}
```

### `POST /api/liquidations/execute`
Executes an on-chain liquidation against an unhealthy account.

**Body:**
```json
{
  "liquidatorAddress": "GCHARLIELIQUIDATORSTELLARLEND4444444444444444444444444444",
  "borrowerAddress": "GDAVEATRISKBORROWERSTELLARLEND3333333333333333333333333333",
  "debtAsset": "USDC",
  "collateralAsset": "XLM",
  "debtToCover": 20000
}
```

**Success Response (200):**
```json
{
  "success": true,
  "transactionHash": "sim_3a9e...08fa",
  "debtRepaid": 20000,
  "collateralSeized": 216000,
  "collateralSeizedUsd": 21600,
  "liquidationBonus": 1600,
  "newHealthFactor": 1.15
}
```

---

## 6. Audit Trail & Protocol Events

### `GET /api/events`
Query parameters:
- `limit`: Default `50`, maximum `200`.
- `userAddress`: Optional filter for specific account.
- `eventType`: Filter by `supply`, `withdraw`, `borrow`, `repay`, `liquidate`.

#### Response:
```json
{
  "success": true,
  "events": [
    {
      "id": 1,
      "eventType": "liquidate",
      "userAddress": "GDAVEATRISKBORROWERSTELLARLEND3333333333333333333333333333",
      "assetSymbol": "USDC",
      "amount": 20000,
      "data": {
        "liquidator": "GCHARLIELIQUIDATORSTELLARLEND4444444444444444444444444444",
        "collateralAsset": "XLM",
        "collateralSeized": 216000
      },
      "txHash": "sim_liquidate_dave_01",
      "createdAt": "2026-11-06T06:40:00Z"
    }
  ]
}
```

