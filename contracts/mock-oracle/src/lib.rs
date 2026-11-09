#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, Address, Env};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum OracleDataKey {
    Admin,
    Decimals,
    Price(Address),
}

#[contract]
pub struct MockOracleContract;

#[contractimpl]
impl MockOracleContract {
    pub fn initialize(env: Env, admin: Address, decimals: u32) {
        if env.storage().instance().has(&OracleDataKey::Admin) {
            panic!("already initialized");
        }
        admin.require_auth();
        env.storage().instance().set(&OracleDataKey::Admin, &admin);
        env.storage().instance().set(&OracleDataKey::Decimals, &decimals);
    }

    pub fn set_price(env: Env, caller: Address, asset: Address, price: i128, timestamp: u64) {
        let admin: Address = env.storage().instance().get(&OracleDataKey::Admin).expect("not initialized");
        caller.require_auth();
        if caller != admin {
            panic!("unauthorized");
        }
        if price <= 0 {
            panic!("price must be positive");
        }
        let data = PriceData { price, timestamp };
        env.storage().instance().set(&OracleDataKey::Price(asset), &data);
    }

    pub fn lastprice(env: Env, asset: Address) -> Option<PriceData> {
        env.storage().instance().get(&OracleDataKey::Price(asset))
    }

    pub fn decimals(env: Env) -> u32 {
        env.storage().instance().get(&OracleDataKey::Decimals).unwrap_or(7)
    }
}

