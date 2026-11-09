import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3006', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl:
    process.env.DATABASE_URL || 'postgres:///stellar_lend?host=/var/run/postgresql',
  stellar: {
    network: process.env.STELLAR_NETWORK || 'testnet',
    rpcUrl: process.env.STELLAR_RPC_URL || 'https://soroban-testnet.stellar.org',
    horizonUrl: process.env.STELLAR_HORIZON_URL || 'https://horizon-testnet.stellar.org',
    networkPassphrase:
      process.env.STELLAR_NETWORK_PASSPHRASE || 'Test SDF Network ; September 2015',
    lendingPoolContractId:
      process.env.LENDING_POOL_CONTRACT_ID ||
      'CBLENDINGPOOLSTELLARLEND777777777777777777777777777777777',
    priceOracleContractId:
      process.env.PRICE_ORACLE_CONTRACT_ID ||
      'CBORACLESTELLARLEND8888888888888888888888888888888888888',
    usdcContractId:
      process.env.USDC_TOKEN_CONTRACT_ID ||
      'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCUSDC',
    xlmContractId:
      process.env.XLM_TOKEN_CONTRACT_ID ||
      'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCXLM',
  },
};

