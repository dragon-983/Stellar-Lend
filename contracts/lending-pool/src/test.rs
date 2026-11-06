#![cfg(test)]

use crate::oracle::PriceData;
use crate::types::*;
use crate::LendingPoolContract;
use crate::LendingPoolContractClient;
use soroban_sdk::{
    contract, contractimpl, testutils::{Address as _, Ledger}, token, Address, Env
};

// Mock Oracle for testing
#[contract]
pub struct TestOracleContract;

#[contractimpl]
impl TestOracleContract {
    pub fn lastprice(env: Env, asset: Address) -> Option<PriceData> {
        env.storage().instance().get(&asset)
    }

    pub fn set_price(env: Env, asset: Address, price: i128, timestamp: u64) {
        env.storage().instance().set(&asset, &PriceData { price, timestamp });
    }

    pub fn decimals(_env: Env) -> u32 {
        7
    }
}

fn create_token<'a>(env: &Env, admin: &Address) -> (Address, token::Client<'a>, token::StellarAssetClient<'a>) {
    let contract_id = env.register_stellar_asset_contract_v2(admin.clone());
    let client = token::Client::new(env, &contract_id.address());
    let admin_client = token::StellarAssetClient::new(env, &contract_id.address());
    (contract_id.address(), client, admin_client)
}

fn setup_protocol<'a>(
    env: &'a Env,
) -> (
    LendingPoolContractClient<'a>,
    Address,
    Address,
    TestOracleContractClient<'a>,
) {
    let admin = Address::generate(env);
    let oracle_id = env.register(TestOracleContract, ());
    let oracle_client = TestOracleContractClient::new(env, &oracle_id);

    let pool_id = env.register(LendingPoolContract, ());
    let pool_client = LendingPoolContractClient::new(env, &pool_id);

    pool_client.initialize(&admin, &oracle_id);

    (pool_client, admin, oracle_id, oracle_client)
}

fn default_usdc_config() -> ReserveConfig {
    ReserveConfig {
        decimals: 7,
        reserve_factor: 1000, // 10%
        base_rate: 200,       // 2%
        optimal_util: 8000,   // 80%
        slope1: 400,          // 4%
        slope2: 7500,         // 75%
        ltv: 8000,            // 80%
        liq_threshold: 8500,  // 85%
        liq_bonus: 500,       // 5%
        supply_cap: 10_000_000 * 10_000_000, // 10M USDC
        borrow_cap: 8_000_000 * 10_000_000,  // 8M USDC
        is_active: true,
        is_frozen: false,
    }
}

fn default_xlm_config() -> ReserveConfig {
    ReserveConfig {
        decimals: 7,
        reserve_factor: 1000, // 10%
        base_rate: 200,       // 2%
        optimal_util: 7000,   // 70%
        slope1: 500,          // 5%
        slope2: 8000,         // 80%
        ltv: 7000,            // 70%
        liq_threshold: 7500,  // 75%
        liq_bonus: 800,       // 8%
        supply_cap: 50_000_000 * 10_000_000, // 50M XLM
        borrow_cap: 35_000_000 * 10_000_000, // 35M XLM
        is_active: true,
        is_frozen: false,
    }
}

#[test]
fn test_initialization_and_admin_controls() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, admin, oracle, _) = setup_protocol(&env);

    // Re-initialization must fail
    let err = pool.try_initialize(&admin, &oracle);
    assert!(err.is_err());

    assert_eq!(pool.is_paused(), false);
    pool.set_paused(&true);
    assert_eq!(pool.is_paused(), true);
    pool.set_paused(&false);
    assert_eq!(pool.is_paused(), false);

    let new_admin = Address::generate(&env);
    pool.set_admin(&new_admin);

    let new_oracle = Address::generate(&env);
    pool.set_oracle(&new_oracle);
}

#[test]
fn test_reserve_registration_and_validation() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, _) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (usdc, _, _) = create_token(&env, &token_admin);

    // Valid registration
    let config = default_usdc_config();
    pool.init_reserve(&usdc, &config);

    // Duplicate registration must fail
    let err = pool.try_init_reserve(&usdc, &config);
    assert!(err.is_err());

    // Invalid config (ltv > liq_threshold)
    let (xlm, _, _) = create_token(&env, &token_admin);
    let mut bad_config = default_xlm_config();
    bad_config.ltv = 9000;
    bad_config.liq_threshold = 8000; // ltv > liq_threshold invalid
    let err2 = pool.try_init_reserve(&xlm, &bad_config);
    assert!(err2.is_err());

    let reserves = pool.get_reserves();
    assert_eq!(reserves.len(), 1);
    assert_eq!(reserves.get(0).unwrap(), usdc);
}

#[test]
fn test_supply_and_withdraw_share_accounting() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, _) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (usdc, usdc_client, usdc_admin) = create_token(&env, &token_admin);
    pool.init_reserve(&usdc, &default_usdc_config());

    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    let scale: i128 = 10_000_000;
    usdc_admin.mint(&alice, &(1000 * scale));
    usdc_admin.mint(&bob, &(1000 * scale));

    // Alice supplies 100 USDC -> receives 100 shares
    let alice_shares = pool.supply(&alice, &usdc, &(100 * scale));
    assert_eq!(alice_shares, 100 * scale);
    assert_eq!(usdc_client.balance(&pool.address), 100 * scale);

    let reserve = pool.get_reserve_data(&usdc).unwrap();
    assert_eq!(reserve.total_supplied, 100 * scale);
    assert_eq!(reserve.total_shares, 100 * scale);

    // Bob supplies 200 USDC -> receives 200 shares
    let bob_shares = pool.supply(&bob, &usdc, &(200 * scale));
    assert_eq!(bob_shares, 200 * scale);

    // Alice withdraws 50 shares -> receives 50 USDC
    let withdrawn = pool.withdraw(&alice, &usdc, &(50 * scale));
    assert_eq!(withdrawn, 50 * scale);
    assert_eq!(usdc_client.balance(&alice), 950 * scale);

    // Alice withdraws remaining 50 shares -> receives 50 USDC
    let withdrawn_remaining = pool.withdraw(&alice, &usdc, &(50 * scale));
    assert_eq!(withdrawn_remaining, 50 * scale);
    assert_eq!(usdc_client.balance(&alice), 1000 * scale);

    // Alice has 0 shares left, withdrawing more must fail
    let err = pool.try_withdraw(&alice, &usdc, &(1 * scale));
    assert!(err.is_err());
}

#[test]
fn test_collateral_deposit_and_safe_withdrawal() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, oracle) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (xlm, _, xlm_admin) = create_token(&env, &token_admin);
    pool.init_reserve(&xlm, &default_xlm_config());

    // Set XLM price: $0.15 (15_000_000 in 7 decimals)
    env.ledger().set_timestamp(1_000_000);
    oracle.set_price(&xlm, &1_500_000, &1_000_000);

    let user = Address::generate(&env);
    let scale: i128 = 10_000_000;
    xlm_admin.mint(&user, &(1000 * scale));

    // Deposit 500 XLM as collateral
    pool.deposit_collateral(&user, &xlm, &(500 * scale));
    let (col, _, debt) = pool.get_user_position(&user, &xlm);
    assert_eq!(col, 500 * scale);
    assert_eq!(debt, 0);

    // User has no debt, can withdraw any amount of collateral up to 500
    pool.withdraw_collateral(&user, &xlm, &(200 * scale));
    let (col_after, _, _) = pool.get_user_position(&user, &xlm);
    assert_eq!(col_after, 300 * scale);

    // Cannot withdraw more than remaining 300
    let err = pool.try_withdraw_collateral(&user, &xlm, &(301 * scale));
    assert!(err.is_err());
}

#[test]
fn test_borrowing_within_and_exceeding_limits() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, oracle) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (xlm, _, xlm_admin) = create_token(&env, &token_admin);
    let (usdc, _, usdc_admin) = create_token(&env, &token_admin);

    pool.init_reserve(&xlm, &default_xlm_config());
    pool.init_reserve(&usdc, &default_usdc_config());

    env.ledger().set_timestamp(1_000_000);
    // XLM price: $0.10 (1_000_000 in 7 decimals)
    oracle.set_price(&xlm, &1_000_000, &1_000_000);
    // USDC price: $1.00 (10_000_000 in 7 decimals)
    oracle.set_price(&usdc, &10_000_000, &1_000_000);

    let scale: i128 = 10_000_000;

    // Supplier deposits 10,000 USDC into pool for lending liquidity
    let lender = Address::generate(&env);
    usdc_admin.mint(&lender, &(10_000 * scale));
    pool.supply(&lender, &usdc, &(10_000 * scale));

    // Borrower deposits 1,000 XLM as collateral ($100 collateral value)
    // XLM LTV is 70% -> max borrowing power = $70 USDC
    let borrower = Address::generate(&env);
    xlm_admin.mint(&borrower, &(1_000 * scale));
    pool.deposit_collateral(&borrower, &xlm, &(1_000 * scale));

    let acct = pool.get_user_account_data(&borrower);
    assert_eq!(acct.total_collateral_usd, 100 * scale);
    assert_eq!(acct.borrowing_power_usd, 70 * scale);
    assert_eq!(acct.total_debt_usd, 0);

    // Borrow $50 USDC -> should succeed ($50 <= $70)
    pool.borrow(&borrower, &usdc, &(50 * scale));
    let (_, _, debt) = pool.get_user_position(&borrower, &usdc);
    assert_eq!(debt, 50 * scale);

    let acct_after = pool.get_user_account_data(&borrower);
    assert_eq!(acct_after.total_debt_usd, 50 * scale);
    // Health factor = (100 * 0.75 liquidation threshold) / 50 = 75 / 50 = 1.5 = 15000 bps
    assert_eq!(acct_after.health_factor, 15_000);

    // Attempting to borrow another $30 USDC -> total $80 > $70 max borrow power -> must FAIL
    let err = pool.try_borrow(&borrower, &usdc, &(30 * scale));
    assert!(err.is_err());

    // Collateral withdrawal check: Borrower cannot withdraw collateral if it violates health factor
    // Withdrawing 500 XLM leaves 500 XLM = $50 col * 0.75 = $37.50 liq threshold < $50 debt -> HF < 1.0 -> REVERT
    let err_wdr = pool.try_withdraw_collateral(&borrower, &xlm, &(500 * scale));
    assert!(err_wdr.is_err());
}

#[test]
fn test_repayment_partial_and_full() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, oracle) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (xlm, _, xlm_admin) = create_token(&env, &token_admin);
    let (usdc, usdc_client, usdc_admin) = create_token(&env, &token_admin);

    pool.init_reserve(&xlm, &default_xlm_config());
    pool.init_reserve(&usdc, &default_usdc_config());

    env.ledger().set_timestamp(1_000_000);
    oracle.set_price(&xlm, &1_000_000, &1_000_000);
    oracle.set_price(&usdc, &10_000_000, &1_000_000);

    let scale: i128 = 10_000_000;
    let lender = Address::generate(&env);
    usdc_admin.mint(&lender, &(10_000 * scale));
    pool.supply(&lender, &usdc, &(10_000 * scale));

    let borrower = Address::generate(&env);
    xlm_admin.mint(&borrower, &(1_000 * scale));
    pool.deposit_collateral(&borrower, &xlm, &(1_000 * scale));

    pool.borrow(&borrower, &usdc, &(60 * scale));
    assert_eq!(usdc_client.balance(&borrower), 60 * scale);

    // Partial repay 20 USDC
    let repaid = pool.repay(&borrower, &borrower, &usdc, &(20 * scale));
    assert_eq!(repaid, 20 * scale);
    let (_, _, debt_mid) = pool.get_user_position(&borrower, &usdc);
    assert_eq!(debt_mid, 40 * scale);

    // Full repay remaining 40 USDC
    let repaid_full = pool.repay(&borrower, &borrower, &usdc, &(40 * scale));
    assert_eq!(repaid_full, 40 * scale);
    let (_, _, debt_final) = pool.get_user_position(&borrower, &usdc);
    assert_eq!(debt_final, 0);

    // Repaying when 0 debt must fail
    let err = pool.try_repay(&borrower, &borrower, &usdc, &(10 * scale));
    assert!(err.is_err());
}

#[test]
fn test_interest_rate_accrual_and_compounding() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, oracle) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (xlm, _, xlm_admin) = create_token(&env, &token_admin);
    let (usdc, _, usdc_admin) = create_token(&env, &token_admin);

    pool.init_reserve(&xlm, &default_xlm_config());
    pool.init_reserve(&usdc, &default_usdc_config());

    env.ledger().set_timestamp(1_000_000);
    oracle.set_price(&xlm, &10_000_000, &1_000_000);  // $1.00
    oracle.set_price(&usdc, &10_000_000, &1_000_000); // $1.00

    let scale: i128 = 10_000_000;
    let lender = Address::generate(&env);
    usdc_admin.mint(&lender, &(1_000 * scale));
    pool.supply(&lender, &usdc, &(1_000 * scale));

    let borrower = Address::generate(&env);
    xlm_admin.mint(&borrower, &(2_000 * scale));
    pool.deposit_collateral(&borrower, &xlm, &(2_000 * scale));

    // Borrow 500 USDC (50% utilization)
    pool.borrow(&borrower, &usdc, &(500 * scale));

    let (borrow_rate, supply_rate) = pool.get_rates(&usdc);
    // At 50% util (optimal is 80%): base 2% + (5000/8000)*4% = 2% + 2.5% = 4.5% = 450 bps
    assert_eq!(borrow_rate, 450);
    // supply_rate = 450 * 0.5 * 0.9 = 202 bps (~2.02%)
    assert_eq!(supply_rate, 202);

    // Advance ledger by 1 year (31_536_000 seconds)
    env.ledger().set_timestamp(1_000_000 + 31_536_000);
    oracle.set_price(&xlm, &10_000_000, &(1_000_000 + 31_536_000));
    oracle.set_price(&usdc, &10_000_000, &(1_000_000 + 31_536_000));

    // Accrue interest
    let reserve = pool.accrue_interest(&usdc);
    // Borrowed was 500. 4.5% interest on 500 = 22.5 USDC interest accrued
    assert!(reserve.total_borrowed > 500 * scale);
    assert!(reserve.borrow_index > INDEX_SCALE);
    assert!(reserve.accrued_protocol_fees > 0);

    // Borrower's debt increased by interest accrued
    let (_, _, debt_with_interest) = pool.get_user_position(&borrower, &usdc);
    assert!(debt_with_interest > 500 * scale);
}

#[test]
fn test_liquidation_of_unhealthy_position() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, oracle) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (xlm, xlm_client, xlm_admin) = create_token(&env, &token_admin);
    let (usdc, _usdc_client, usdc_admin) = create_token(&env, &token_admin);

    pool.init_reserve(&xlm, &default_xlm_config());
    pool.init_reserve(&usdc, &default_usdc_config());

    let scale: i128 = 10_000_000;
    env.ledger().set_timestamp(1_000_000);

    // Initial prices: XLM = $1.00, USDC = $1.00
    oracle.set_price(&xlm, &10_000_000, &1_000_000);
    oracle.set_price(&usdc, &10_000_000, &1_000_000);

    // Lender supplies 10,000 USDC
    let lender = Address::generate(&env);
    usdc_admin.mint(&lender, &(10_000 * scale));
    pool.supply(&lender, &usdc, &(10_000 * scale));

    // Borrower deposits 100 XLM as collateral ($100 value)
    let borrower = Address::generate(&env);
    xlm_admin.mint(&borrower, &(100 * scale));
    pool.deposit_collateral(&borrower, &xlm, &(100 * scale));

    // Borrower borrows 70 USDC (healthy: HF = (100 * 0.75) / 70 = 1.071 = 10714 bps)
    pool.borrow(&borrower, &usdc, &(70 * scale));
    let acct_init = pool.get_user_account_data(&borrower);
    assert!(acct_init.health_factor > BPS_SCALE);

    // Liquidator setup
    let liquidator = Address::generate(&env);
    usdc_admin.mint(&liquidator, &(1000 * scale));

    // Attempting to liquidate a healthy position must FAIL
    let err_healthy = pool.try_liquidate(&liquidator, &borrower, &xlm, &usdc, &(35 * scale));
    assert!(err_healthy.is_err());

    // Market crash: XLM drops from $1.00 to $0.80 ($8_000_000 in 7 decimals)
    oracle.set_price(&xlm, &8_000_000, &1_000_000);

    // Check new health factor:
    // Collateral value = $80. Liquidation threshold = $80 * 0.75 = $60.
    // Total debt = $70.
    // Health factor = 60 / 70 = 0.857 = 8571 bps (< 10000 bps) -> UNHEALTHY!
    let acct_unhealthy = pool.get_user_account_data(&borrower);
    assert!(acct_unhealthy.health_factor < BPS_SCALE);

    // Liquidator liquidates 35 USDC (50% max close factor of 70 USDC debt)
    pool.liquidate(&liquidator, &borrower, &xlm, &usdc, &(35 * scale));

    // Liquidator receives seized XLM collateral with 8% bonus minus 2% protocol fee
    let liquidator_xlm_balance = xlm_client.balance(&liquidator);
    assert!(liquidator_xlm_balance > 0);

    // Borrower debt is reduced to 35 USDC
    let (_, _, remaining_debt) = pool.get_user_position(&borrower, &usdc);
    assert_eq!(remaining_debt, 35 * scale);

    // Liquidating self is prohibited
    let err_self = pool.try_liquidate(&borrower, &borrower, &xlm, &usdc, &(10 * scale));
    assert!(err_self.is_err());
}

#[test]
fn test_oracle_staleness_and_missing_prices() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, oracle) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (xlm, _, xlm_admin) = create_token(&env, &token_admin);
    pool.init_reserve(&xlm, &default_xlm_config());

    let scale: i128 = 10_000_000;
    let user = Address::generate(&env);
    xlm_admin.mint(&user, &(100 * scale));
    pool.deposit_collateral(&user, &xlm, &(100 * scale));

    // Price not set in oracle yet -> query must fail with OraclePriceMissing
    let err_missing = pool.try_get_user_account_data(&user);
    assert!(err_missing.is_err());

    // Price set with stale timestamp (current time 1,000,000, timestamp 100,000 > 600s old)
    env.ledger().set_timestamp(1_000_000);
    oracle.set_price(&xlm, &10_000_000, &100_000);

    let err_stale = pool.try_get_user_account_data(&user);
    assert!(err_stale.is_err());

    // Fresh price -> succeeds
    oracle.set_price(&xlm, &10_000_000, &999_800);
    let ok = pool.get_user_account_data(&user);
    assert_eq!(ok.total_collateral_usd, 100 * scale);
}

#[test]
fn test_emergency_pause_behavior() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, oracle) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (usdc, _, usdc_admin) = create_token(&env, &token_admin);
    pool.init_reserve(&usdc, &default_usdc_config());

    let scale: i128 = 10_000_000;
    env.ledger().set_timestamp(1_000_000);
    oracle.set_price(&usdc, &10_000_000, &1_000_000);

    let alice = Address::generate(&env);
    usdc_admin.mint(&alice, &(500 * scale));

    // Admin pauses protocol
    pool.set_paused(&true);

    // Operations must revert with ProtocolPaused
    assert!(pool.try_supply(&alice, &usdc, &(100 * scale)).is_err());
    assert!(pool.try_withdraw(&alice, &usdc, &(50 * scale)).is_err());
    assert!(pool.try_deposit_collateral(&alice, &usdc, &(100 * scale)).is_err());
    assert!(pool.try_withdraw_collateral(&alice, &usdc, &(50 * scale)).is_err());
    assert!(pool.try_borrow(&alice, &usdc, &(50 * scale)).is_err());
    assert!(pool.try_repay(&alice, &alice, &usdc, &(50 * scale)).is_err());

    // Unpause
    pool.set_paused(&false);
    assert!(pool.supply(&alice, &usdc, &(100 * scale)) > 0);
}

#[test]
fn test_supply_and_borrow_cap_enforcement() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, oracle) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (usdc, _, usdc_admin) = create_token(&env, &token_admin);

    let mut config = default_usdc_config();
    let scale: i128 = 10_000_000;
    config.supply_cap = 500 * scale; // Only 500 max supply
    config.borrow_cap = 200 * scale; // Only 200 max borrow
    pool.init_reserve(&usdc, &config);

    env.ledger().set_timestamp(1_000_000);
    oracle.set_price(&usdc, &10_000_000, &1_000_000);

    let user = Address::generate(&env);
    usdc_admin.mint(&user, &(1000 * scale));

    // Supply 400 (under 500 cap) succeeds
    pool.supply(&user, &usdc, &(400 * scale));

    // Supply 200 more -> total 600 > 500 cap -> REVERT
    let err_sup = pool.try_supply(&user, &usdc, &(200 * scale));
    assert!(err_sup.is_err());

    // Deposit collateral to borrow
    pool.deposit_collateral(&user, &usdc, &(400 * scale));

    // Borrow 150 (under 200 borrow cap) succeeds
    pool.borrow(&user, &usdc, &(150 * scale));

    // Borrow 100 more -> total 250 > 200 borrow cap -> REVERT
    let err_bor = pool.try_borrow(&user, &usdc, &(100 * scale));
    assert!(err_bor.is_err());
}

#[test]
fn test_insufficient_pool_liquidity_on_withdraw() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, oracle) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (usdc, _, usdc_admin) = create_token(&env, &token_admin);
    pool.init_reserve(&usdc, &default_usdc_config());

    let scale: i128 = 10_000_000;
    env.ledger().set_timestamp(1_000_000);
    oracle.set_price(&usdc, &10_000_000, &1_000_000);

    let lender = Address::generate(&env);
    let borrower = Address::generate(&env);

    usdc_admin.mint(&lender, &(1000 * scale));
    usdc_admin.mint(&borrower, &(2000 * scale));

    // Lender supplies 1000 USDC
    let shares = pool.supply(&lender, &usdc, &(1000 * scale));

    // Borrower deposits 1000 USDC as collateral and borrows 800 USDC
    pool.deposit_collateral(&borrower, &usdc, &(1000 * scale));
    pool.borrow(&borrower, &usdc, &(800 * scale));

    // Pool now has: supplied = 1000, borrowed = 800, available cash = 200
    // Lender tries to withdraw all 1000 shares -> only 200 cash available -> REVERT
    let err = pool.try_withdraw(&lender, &usdc, &shares);
    assert!(err.is_err());

    // Withdrawing 200 shares (200 USDC) succeeds
    let partial_shares = 200 * scale;
    let withdrawn = pool.withdraw(&lender, &usdc, &partial_shares);
    assert_eq!(withdrawn, 200 * scale);
}

#[test]
fn test_kinked_rate_model_utilization_curve() {
    use crate::math::{calculate_borrow_rate, calculate_supply_rate, calculate_utilization};

    let base_rate = 200;      // 2.0%
    let optimal_util = 8000;  // 80.0%
    let slope1 = 400;         // 4.0%
    let slope2 = 7500;        // 75.0%
    let reserve_factor = 1000; // 10.0%

    // 0% utilization: rate = base_rate = 2.0%
    let util_0 = calculate_utilization(1000, 0);
    assert_eq!(util_0, 0);
    let rate_0 = calculate_borrow_rate(util_0, base_rate, optimal_util, slope1, slope2);
    assert_eq!(rate_0, 200);
    let sup_0 = calculate_supply_rate(rate_0, util_0, reserve_factor);
    assert_eq!(sup_0, 0);

    // 40% utilization (half of optimal 80%):
    // rate = 200 + (4000/8000)*400 = 200 + 200 = 400 (4.0%)
    let util_40 = 4000;
    let rate_40 = calculate_borrow_rate(util_40, base_rate, optimal_util, slope1, slope2);
    assert_eq!(rate_40, 400);

    // 80% utilization (at optimal):
    // rate = 200 + 400 = 600 (6.0%)
    let util_80 = 8000;
    let rate_80 = calculate_borrow_rate(util_80, base_rate, optimal_util, slope1, slope2);
    assert_eq!(rate_80, 600);

    // 90% utilization (above optimal):
    // excess = 1000 / 2000 = 0.5 * slope2 (7500) = 3750
    // rate = 200 + 400 + 3750 = 4350 (43.5%)
    let util_90 = 9000;
    let rate_90 = calculate_borrow_rate(util_90, base_rate, optimal_util, slope1, slope2);
    assert_eq!(rate_90, 4350);

    // 100% utilization:
    // rate = 200 + 400 + 7500 = 8100 (81.0%)
    let util_100 = 10000;
    let rate_100 = calculate_borrow_rate(util_100, base_rate, optimal_util, slope1, slope2);
    assert_eq!(rate_100, 8100);
}

#[test]
fn test_zero_and_negative_amount_rejections() {
    let env = Env::default();
    env.mock_all_auths();
    let (pool, _, _, _) = setup_protocol(&env);

    let token_admin = Address::generate(&env);
    let (usdc, _, _) = create_token(&env, &token_admin);
    pool.init_reserve(&usdc, &default_usdc_config());

    let user = Address::generate(&env);

    assert!(pool.try_supply(&user, &usdc, &0).is_err());
    assert!(pool.try_supply(&user, &usdc, &-50).is_err());
    assert!(pool.try_withdraw(&user, &usdc, &0).is_err());
    assert!(pool.try_withdraw(&user, &usdc, &-10).is_err());
    assert!(pool.try_deposit_collateral(&user, &usdc, &0).is_err());
    assert!(pool.try_deposit_collateral(&user, &usdc, &-10).is_err());
    assert!(pool.try_withdraw_collateral(&user, &usdc, &0).is_err());
    assert!(pool.try_borrow(&user, &usdc, &0).is_err());
    assert!(pool.try_repay(&user, &user, &usdc, &0).is_err());
}

