use crate::types::{LendError, MAX_ORACLE_STALENESS_SECONDS};
use soroban_sdk::{contractclient, contracttype, Address, Env};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contractclient(name = "OracleClient")]
pub trait OracleInterface {
    fn lastprice(env: Env, asset: Address) -> Option<PriceData>;
    fn decimals(env: Env) -> u32;
}

pub fn get_valid_price(
    env: &Env,
    oracle_address: &Address,
    asset: &Address,
) -> Result<(i128, u32), LendError> {
    let client = OracleClient::new(env, oracle_address);
    let price_opt = client.lastprice(asset);

    if price_opt.is_none() {
        return Err(LendError::OraclePriceMissing);
    }

    let price_data = price_opt.unwrap();
    if price_data.price <= 0 {
        return Err(LendError::OraclePriceInvalid);
    }

    let current_time = env.ledger().timestamp();
    // Check future timestamp
    if price_data.timestamp > current_time + 60 {
        return Err(LendError::OraclePriceInvalid);
    }

    // Check staleness
    if current_time > price_data.timestamp + MAX_ORACLE_STALENESS_SECONDS {
        return Err(LendError::OraclePriceStale);
    }

    let decimals = client.decimals();
    Ok((price_data.price, decimals))
}
