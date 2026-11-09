# STELLAR TESTNET DEPLOYMENT RUNBOOK — STELLAR LEND

This runbook guides operators through deploying the **Stellar Lend** contracts to Stellar Testnet, initializing reserves, deploying or connecting to a SEP-40 price oracle, and configuring the off-chain stack.

---

## 1. Prerequisites & Toolchain Setup

Ensure the official Stellar CLI and Rust wasm32 target are installed:

```bash
# Verify stellar-cli installation
stellar version

# Add wasm32-unknown-unknown target if not already installed
rustup target add wasm32-unknown-unknown

# Configure testnet network alias in stellar-cli
stellar network add \
  --global testnet \
  --rpc-url https://soroban-testnet.stellar.org \
  --network-passphrase "Test SDF Network ; September 2015"
```

---

## 2. Generate Deployer & Admin Identities

Generate cryptographic keys and fund them with testnet XLM via Friendbot:

```bash
# Generate deployer key
stellar keys generate --global deployer --network testnet

# Fund deployer identity via Friendbot
stellar keys fund deployer --network testnet

# Print public key
stellar keys address deployer
```

---

## 3. Compile Release WASM Binaries

Compile the contracts to optimized WebAssembly:

```bash
cd /home/acknowlege/Desktop/stellar-lend/contracts

# Compile lending pool and mock oracle
cargo build --target wasm32-unknown-unknown --release
```

Binaries will be generated at:
- `contracts/target/wasm32-unknown-unknown/release/stellar_lend_pool.wasm`
- `contracts/target/wasm32-unknown-unknown/release/stellar_lend_mock_oracle.wasm`

---

## 4. Install & Deploy Contracts to Testnet

### 4.1 Deploy the SEP-40 Mock Price Oracle
```bash
ORACLE_CONTRACT_ID=$(stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/stellar_lend_mock_oracle.wasm \
  --source deployer \
  --network testnet)

echo "Deployed Mock Oracle Contract ID: $ORACLE_CONTRACT_ID"
```

### 4.2 Initialize Oracle Base Prices
```bash
NOW=$(date +%s)

# Set initial prices: USDC = $1.00 (10,000,000), XLM = $0.10 (1,000,000), EURC = $1.08 (10,800,000)
stellar contract invoke \
  --id $ORACLE_CONTRACT_ID \
  --source deployer \
  --network testnet \
  -- set_price \
  --asset USDC \
  --price 10000000 \
  --timestamp $NOW

stellar contract invoke \
  --id $ORACLE_CONTRACT_ID \
  --source deployer \
  --network testnet \
  -- set_price \
  --asset XLM \
  --price 1000000 \
  --timestamp $NOW
```

### 4.3 Deploy Lending Pool Contract
```bash
POOL_CONTRACT_ID=$(stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/stellar_lend_pool.wasm \
  --source deployer \
  --network testnet)

echo "Deployed Stellar Lend Pool Contract ID: $POOL_CONTRACT_ID"
```

### 4.4 Initialize Lending Pool
```bash
DEPLOYER_ADDR=$(stellar keys address deployer)

stellar contract invoke \
  --id $POOL_CONTRACT_ID \
  --source deployer \
  --network testnet \
  -- initialize \
  --admin $DEPLOYER_ADDR \
  --oracle $ORACLE_CONTRACT_ID
```

---

## 5. Reserve Market Initialization

Initialize the USDC reserve pool:

```bash
# USDC Testnet Contract Address
USDC_ASSET_ADDR="CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC"

# Initialize USDC Market
stellar contract invoke \
  --id $POOL_CONTRACT_ID \
  --source deployer \
  --network testnet \
  -- init_reserve \
  --asset $USDC_ASSET_ADDR \
  --config '{
    "asset_symbol": "USDC",
    "decimals": 7,
    "max_ltv_bps": 8000,
    "liquidation_threshold_bps": 8500,
    "liquidation_bonus_bps": 500,
    "reserve_factor_bps": 1000,
    "base_rate_bps": 200,
    "slope1_rate_bps": 400,
    "slope2_rate_bps": 7500,
    "optimal_utilization_bps": 8000
  }'
```

---

## 6. Configure Backend & Frontend Environment

Update `.env` in the root and subdirectories with the newly deployed contract IDs:

```env
STELLAR_NETWORK=testnet
STELLAR_RPC_URL=https://soroban-testnet.stellar.org
STELLAR_HORIZON_URL=https://horizon-testnet.stellar.org

LENDING_POOL_CONTRACT_ID=<YOUR_POOL_CONTRACT_ID>
PRICE_ORACLE_CONTRACT_ID=<YOUR_ORACLE_CONTRACT_ID>
```

Restart backend and indexer services:
```bash
npm run dev
```

---

## 7. Verification on Stellar Expert

Verify on Stellar Expert Testnet Explorer:
1. Navigate to: `https://stellar.expert/explorer/testnet/contract/<POOL_CONTRACT_ID>`
2. Inspect contract bytecode SHA256 hash.
3. Review invocation records for `initialize` and `init_reserve`.
4. Monitor live emitted events under the contract event log.

