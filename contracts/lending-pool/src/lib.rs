#![no_std]

pub mod events;
pub mod math;
pub mod oracle;
pub mod types;

#[cfg(test)]
mod test;

use crate::events::*;
use crate::math::*;
use crate::oracle::get_valid_price;
use crate::types::*;
use soroban_sdk::{contract, contractimpl, token, Address, Env, Vec};

#[contract]
pub struct LendingPoolContract;

#[contractimpl]
impl LendingPoolContract {
    /// Initialize the protocol with admin and oracle contract address
    pub fn initialize(env: Env, admin: Address, oracle: Address) -> Result<(), LendError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(LendError::AlreadyInitialized);
        }
        admin.require_auth();

        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Oracle, &oracle);
        env.storage().instance().set(&DataKey::Paused, &false);
        let empty_reserves: Vec<Address> = Vec::new(&env);
        env.storage().instance().set(&DataKey::Reserves, &empty_reserves);

        Ok(())
    }

    /// Change admin
    pub fn set_admin(env: Env, new_admin: Address) -> Result<(), LendError> {
        Self::require_admin(&env)?;
        new_admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &new_admin);
        emit_admin_changed(&env, &new_admin);
        Ok(())
    }

    /// Change oracle
    pub fn set_oracle(env: Env, new_oracle: Address) -> Result<(), LendError> {
        Self::require_admin(&env)?;
        env.storage().instance().set(&DataKey::Oracle, &new_oracle);
        emit_oracle_changed(&env, &new_oracle);
        Ok(())
    }

    /// Emergency pause/unpause switch
    pub fn set_paused(env: Env, paused: bool) -> Result<(), LendError> {
        Self::require_admin(&env)?;
        env.storage().instance().set(&DataKey::Paused, &paused);
        emit_paused(&env, paused);
        Ok(())
    }

    /// Register a new asset reserve pool
    pub fn init_reserve(
        env: Env,
        asset: Address,
        config: ReserveConfig,
    ) -> Result<(), LendError> {
        Self::require_admin(&env)?;

        if env.storage().instance().has(&DataKey::Reserve(asset.clone())) {
            return Err(LendError::AssetAlreadyInitialized);
        }

        // Validate risk parameters
        if config.ltv > config.liq_threshold
            || config.liq_threshold > BPS_SCALE as u32
            || config.optimal_util > BPS_SCALE as u32
        {
            return Err(LendError::InvalidConfiguration);
        }

        let decimals = config.decimals;
        let ltv = config.ltv;
        let threshold = config.liq_threshold;

        let now = env.ledger().timestamp();
        let data = ReserveData {
            config,
            total_supplied: 0,
            total_shares: 0,
            total_borrowed: 0,
            borrow_index: INDEX_SCALE, // 1.0 initially
            last_update_time: now,
            accrued_protocol_fees: 0,
        };

        env.storage().instance().set(&DataKey::Reserve(asset.clone()), &data);

        let mut reserves: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Reserves)
            .unwrap_or(Vec::new(&env));
        reserves.push_back(asset.clone());
        env.storage().instance().set(&DataKey::Reserves, &reserves);

        emit_reserve_initialized(&env, &asset, decimals, ltv, threshold);
        Ok(())
    }

    /// Update reserve risk configuration
    pub fn update_reserve_config(
        env: Env,
        asset: Address,
        config: ReserveConfig,
    ) -> Result<(), LendError> {
        Self::require_admin(&env)?;

        let mut reserve: ReserveData = env
            .storage()
            .instance()
            .get(&DataKey::Reserve(asset.clone()))
            .ok_or(LendError::AssetNotSupported)?;

        if config.ltv > config.liq_threshold
            || config.liq_threshold > BPS_SCALE as u32
            || config.optimal_util > BPS_SCALE as u32
        {
            return Err(LendError::InvalidConfiguration);
        }

        reserve.config = config;
        env.storage().instance().set(&DataKey::Reserve(asset), &reserve);
        Ok(())
    }

    /// Accrue interest on a reserve
    pub fn accrue_interest(env: Env, asset: Address) -> Result<ReserveData, LendError> {
        let mut reserve: ReserveData = env
            .storage()
            .instance()
            .get(&DataKey::Reserve(asset.clone()))
            .ok_or(LendError::AssetNotSupported)?;

        let now = env.ledger().timestamp();
        if now <= reserve.last_update_time {
            return Ok(reserve);
        }

        let elapsed = now - reserve.last_update_time;
        reserve.last_update_time = now;

        if reserve.total_borrowed > 0 {
            let util = calculate_utilization(reserve.total_supplied, reserve.total_borrowed);
            let borrow_rate = calculate_borrow_rate(
                util,
                reserve.config.base_rate,
                reserve.config.optimal_util,
                reserve.config.slope1,
                reserve.config.slope2,
            );

            let (interest, fee, new_index) = calculate_interest_accrual(
                reserve.total_borrowed,
                reserve.borrow_index,
                borrow_rate,
                elapsed,
                reserve.config.reserve_factor,
            );

            reserve.total_borrowed += interest;
            reserve.borrow_index = new_index;
            reserve.accrued_protocol_fees += fee;
            // Suppliers receive interest minus the protocol reserve fee
            let supplier_interest = interest.saturating_sub(fee);
            reserve.total_supplied += supplier_interest;

            emit_interest_accrued(&env, &asset, interest, new_index, reserve.total_borrowed);
        }

        env.storage().instance().set(&DataKey::Reserve(asset), &reserve);
        Ok(reserve)
    }

    /// Supply assets to earn lending yield
    pub fn supply(env: Env, from: Address, asset: Address, amount: i128) -> Result<i128, LendError> {
        Self::check_not_paused(&env)?;
        from.require_auth();

        if amount <= 0 {
            return Err(LendError::InvalidAmount);
        }

        let mut reserve = Self::accrue_interest(env.clone(), asset.clone())?;
        if !reserve.config.is_active || reserve.config.is_frozen {
            return Err(LendError::ReserveFrozen);
        }

        if reserve.config.supply_cap > 0 && reserve.total_supplied + amount > reserve.config.supply_cap {
            return Err(LendError::SupplyCapExceeded);
        }

        // Calculate shares to mint
        let shares = if reserve.total_shares == 0 || reserve.total_supplied == 0 {
            amount
        } else {
            (amount * reserve.total_shares) / reserve.total_supplied
        };

        if shares <= 0 {
            return Err(LendError::ZeroShares);
        }

        // Transfer tokens from user to contract
        token::Client::new(&env, &asset).transfer(&from, &env.current_contract_address(), &amount);

        // Update reserve state
        reserve.total_supplied += amount;
        reserve.total_shares += shares;
        env.storage().instance().set(&DataKey::Reserve(asset.clone()), &reserve);

        // Update user shares
        let user_key = DataKey::UserSupplyShares(from.clone(), asset.clone());
        let current_shares: i128 = env.storage().instance().get(&user_key).unwrap_or(0);
        env.storage().instance().set(&user_key, &(current_shares + shares));

        emit_supplied(&env, &from, &asset, amount, shares);
        Ok(shares)
    }

    /// Withdraw supplied assets by redeeming shares
    pub fn withdraw(env: Env, to: Address, asset: Address, shares: i128) -> Result<i128, LendError> {
        Self::check_not_paused(&env)?;
        to.require_auth();

        if shares <= 0 {
            return Err(LendError::InvalidAmount);
        }

        let user_key = DataKey::UserSupplyShares(to.clone(), asset.clone());
        let current_shares: i128 = env.storage().instance().get(&user_key).unwrap_or(0);
        if current_shares < shares {
            return Err(LendError::InsufficientCollateral);
        }

        let mut reserve = Self::accrue_interest(env.clone(), asset.clone())?;

        // Calculate underlying amount
        let underlying_amount = (shares * reserve.total_supplied) / reserve.total_shares;

        // Check pool liquidity
        let available_liquidity = reserve.total_supplied.saturating_sub(reserve.total_borrowed);
        if available_liquidity < underlying_amount {
            return Err(LendError::InsufficientPoolLiquidity);
        }

        // Update user shares
        env.storage().instance().set(&user_key, &(current_shares - shares));

        // Update reserve
        reserve.total_supplied -= underlying_amount;
        reserve.total_shares -= shares;
        env.storage().instance().set(&DataKey::Reserve(asset.clone()), &reserve);

        // Transfer underlying tokens to user
        token::Client::new(&env, &asset).transfer(&env.current_contract_address(), &to, &underlying_amount);

        emit_withdrawn(&env, &to, &asset, underlying_amount, shares);
        Ok(underlying_amount)
    }

    /// Deposit asset directly as loan collateral
    pub fn deposit_collateral(env: Env, from: Address, asset: Address, amount: i128) -> Result<(), LendError> {
        Self::check_not_paused(&env)?;
        from.require_auth();

        if amount <= 0 {
            return Err(LendError::InvalidAmount);
        }

        let reserve: ReserveData = env
            .storage()
            .instance()
            .get(&DataKey::Reserve(asset.clone()))
            .ok_or(LendError::AssetNotSupported)?;

        if !reserve.config.is_active || reserve.config.is_frozen {
            return Err(LendError::ReserveFrozen);
        }

        // Transfer collateral tokens to contract
        token::Client::new(&env, &asset).transfer(&from, &env.current_contract_address(), &amount);

        let col_key = DataKey::UserCollateral(from.clone(), asset.clone());
        let current_col: i128 = env.storage().instance().get(&col_key).unwrap_or(0);
        env.storage().instance().set(&col_key, &(current_col + amount));

        emit_collateral_deposited(&env, &from, &asset, amount);
        Ok(())
    }

    /// Withdraw collateral if health factor remains >= 1.0 (10,000 bps)
    pub fn withdraw_collateral(env: Env, to: Address, asset: Address, amount: i128) -> Result<(), LendError> {
        Self::check_not_paused(&env)?;
        to.require_auth();

        if amount <= 0 {
            return Err(LendError::InvalidAmount);
        }

        let col_key = DataKey::UserCollateral(to.clone(), asset.clone());
        let current_col: i128 = env.storage().instance().get(&col_key).unwrap_or(0);
        if current_col < amount {
            return Err(LendError::NoCollateralToWithdraw);
        }

        // Optimistically deduct collateral
        env.storage().instance().set(&col_key, &(current_col - amount));

        // Verify account health
        let account_data = Self::get_user_account_data(env.clone(), to.clone())?;
        if account_data.total_debt_usd > 0 && account_data.health_factor < BPS_SCALE {
            // Revert state
            env.storage().instance().set(&col_key, &current_col);
            return Err(LendError::HealthFactorBelowOne);
        }

        // Transfer collateral to user
        token::Client::new(&env, &asset).transfer(&env.current_contract_address(), &to, &amount);

        emit_collateral_withdrawn(&env, &to, &asset, amount);
        Ok(())
    }

    /// Borrow assets against deposited collateral
    pub fn borrow(env: Env, borrower: Address, asset: Address, amount: i128) -> Result<(), LendError> {
        Self::check_not_paused(&env)?;
        borrower.require_auth();

        if amount <= 0 {
            return Err(LendError::InvalidAmount);
        }

        let mut reserve = Self::accrue_interest(env.clone(), asset.clone())?;
        if !reserve.config.is_active || reserve.config.is_frozen {
            return Err(LendError::ReserveFrozen);
        }

        // Check borrow cap
        if reserve.config.borrow_cap > 0 && reserve.total_borrowed + amount > reserve.config.borrow_cap {
            return Err(LendError::BorrowCapExceeded);
        }

        // Check available pool liquidity
        let available_liquidity = reserve.total_supplied.saturating_sub(reserve.total_borrowed);
        if available_liquidity < amount {
            return Err(LendError::InsufficientPoolLiquidity);
        }

        // Check oracle price and collateral borrowing power
        let oracle: Address = env.storage().instance().get(&DataKey::Oracle).ok_or(LendError::NotInitialized)?;
        let (price, price_decimals) = get_valid_price(&env, &oracle, &asset)?;
        let borrow_usd = amount_to_usd(amount, price, reserve.config.decimals, price_decimals);

        let account_data = Self::get_user_account_data(env.clone(), borrower.clone())?;
        if account_data.total_debt_usd + borrow_usd > account_data.borrowing_power_usd {
            return Err(LendError::InsufficientCollateral);
        }

        // Update user debt position
        let borrow_key = DataKey::UserBorrow(borrower.clone(), asset.clone());
        let current_borrow: UserBorrowPosition = env
            .storage()
            .instance()
            .get(&borrow_key)
            .unwrap_or(UserBorrowPosition {
                principal_scaled: 0,
                last_borrow_index: reserve.borrow_index,
            });

        let current_debt = (current_borrow.principal_scaled * reserve.borrow_index) / INDEX_SCALE;
        let new_debt = current_debt + amount;
        let new_principal_scaled = (new_debt * INDEX_SCALE) / reserve.borrow_index;

        env.storage().instance().set(
            &borrow_key,
            &UserBorrowPosition {
                principal_scaled: new_principal_scaled,
                last_borrow_index: reserve.borrow_index,
            },
        );

        // Update reserve
        reserve.total_borrowed += amount;
        env.storage().instance().set(&DataKey::Reserve(asset.clone()), &reserve);

        // Transfer borrowed tokens to borrower
        token::Client::new(&env, &asset).transfer(&env.current_contract_address(), &borrower, &amount);

        let util = calculate_utilization(reserve.total_supplied, reserve.total_borrowed);
        let borrow_rate = calculate_borrow_rate(
            util,
            reserve.config.base_rate,
            reserve.config.optimal_util,
            reserve.config.slope1,
            reserve.config.slope2,
        );

        emit_borrowed(&env, &borrower, &asset, amount, borrow_rate);
        Ok(())
    }

    /// Repay borrowed debt
    pub fn repay(
        env: Env,
        repayer: Address,
        borrower: Address,
        asset: Address,
        amount: i128,
    ) -> Result<i128, LendError> {
        Self::check_not_paused(&env)?;
        repayer.require_auth();

        if amount <= 0 {
            return Err(LendError::InvalidAmount);
        }

        let mut reserve = Self::accrue_interest(env.clone(), asset.clone())?;

        let borrow_key = DataKey::UserBorrow(borrower.clone(), asset.clone());
        let user_borrow: UserBorrowPosition = env
            .storage()
            .instance()
            .get(&borrow_key)
            .ok_or(LendError::NoDebtToRepay)?;

        let current_debt = (user_borrow.principal_scaled * reserve.borrow_index) / INDEX_SCALE;
        if current_debt <= 0 {
            return Err(LendError::NoDebtToRepay);
        }

        let actual_repay = amount.min(current_debt);
        let remaining_debt = current_debt - actual_repay;

        let new_principal_scaled = if remaining_debt == 0 {
            0
        } else {
            (remaining_debt * INDEX_SCALE) / reserve.borrow_index
        };

        env.storage().instance().set(
            &borrow_key,
            &UserBorrowPosition {
                principal_scaled: new_principal_scaled,
                last_borrow_index: reserve.borrow_index,
            },
        );

        reserve.total_borrowed = reserve.total_borrowed.saturating_sub(actual_repay);
        env.storage().instance().set(&DataKey::Reserve(asset.clone()), &reserve);

        // Transfer repayment from repayer to contract
        token::Client::new(&env, &asset).transfer(&repayer, &env.current_contract_address(), &actual_repay);

        emit_repaid(&env, &repayer, &borrower, &asset, actual_repay, remaining_debt);
        Ok(actual_repay)
    }

    /// Liquidate an unhealthy borrower position
    pub fn liquidate(
        env: Env,
        liquidator: Address,
        borrower: Address,
        collateral_asset: Address,
        debt_asset: Address,
        debt_to_cover: i128,
    ) -> Result<(), LendError> {
        Self::check_not_paused(&env)?;
        liquidator.require_auth();

        if liquidator == borrower {
            return Err(LendError::CannotLiquidateSelf);
        }

        if debt_to_cover <= 0 {
            return Err(LendError::InvalidAmount);
        }

        // Accrue interest on both reserves
        Self::accrue_interest(env.clone(), collateral_asset.clone())?;
        let mut debt_reserve = Self::accrue_interest(env.clone(), debt_asset.clone())?;
        let collateral_reserve: ReserveData = env
            .storage()
            .instance()
            .get(&DataKey::Reserve(collateral_asset.clone()))
            .ok_or(LendError::AssetNotSupported)?;

        // Verify borrower is unhealthy
        let account_data = Self::get_user_account_data(env.clone(), borrower.clone())?;
        if account_data.health_factor >= BPS_SCALE {
            return Err(LendError::PositionHealthy);
        }

        // Fetch borrower's debt in debt_asset
        let borrow_key = DataKey::UserBorrow(borrower.clone(), debt_asset.clone());
        let user_borrow: UserBorrowPosition = env
            .storage()
            .instance()
            .get(&borrow_key)
            .ok_or(LendError::NoDebtToRepay)?;

        let current_debt = (user_borrow.principal_scaled * debt_reserve.borrow_index) / INDEX_SCALE;
        if current_debt <= 0 {
            return Err(LendError::NoDebtToRepay);
        }

        // Close factor: 50% max of debt can be liquidated
        let max_debt_to_cover = (current_debt * 5000) / BPS_SCALE;
        let actual_debt_to_cover = debt_to_cover.min(max_debt_to_cover);
        if actual_debt_to_cover <= 0 {
            return Err(LendError::InvalidAmount);
        }

        // Get oracle prices
        let oracle: Address = env.storage().instance().get(&DataKey::Oracle).ok_or(LendError::NotInitialized)?;
        let (debt_price, debt_price_dec) = get_valid_price(&env, &oracle, &debt_asset)?;
        let (col_price, col_price_dec) = get_valid_price(&env, &oracle, &collateral_asset)?;

        // Calculate USD value of debt repaid
        let debt_value_usd = amount_to_usd(
            actual_debt_to_cover,
            debt_price,
            debt_reserve.config.decimals,
            debt_price_dec,
        );

        // Seize collateral value = debt_value_usd * (1 + liquidation_bonus)
        let bonus_multiplier = BPS_SCALE + collateral_reserve.config.liq_bonus as i128;
        let total_collateral_value_usd = (debt_value_usd * bonus_multiplier) / BPS_SCALE;

        // Convert USD seized to collateral tokens
        let total_collateral_seized = usd_to_amount(
            total_collateral_value_usd,
            col_price,
            collateral_reserve.config.decimals,
            col_price_dec,
        );

        // Verify borrower has enough collateral
        let col_key = DataKey::UserCollateral(borrower.clone(), collateral_asset.clone());
        let borrower_col: i128 = env.storage().instance().get(&col_key).unwrap_or(0);
        let actual_collateral_seized = total_collateral_seized.min(borrower_col);
        if actual_collateral_seized <= 0 {
            return Err(LendError::InsufficientCollateral);
        }

        // Protocol liquidation fee: 2% (200 bps) of seized collateral
        let protocol_fee = (actual_collateral_seized * 200) / BPS_SCALE;
        let liquidator_reward = actual_collateral_seized - protocol_fee;

        // Update borrower debt
        let remaining_debt = current_debt - actual_debt_to_cover;
        let new_principal_scaled = if remaining_debt == 0 {
            0
        } else {
            (remaining_debt * INDEX_SCALE) / debt_reserve.borrow_index
        };
        env.storage().instance().set(
            &borrow_key,
            &UserBorrowPosition {
                principal_scaled: new_principal_scaled,
                last_borrow_index: debt_reserve.borrow_index,
            },
        );
        debt_reserve.total_borrowed = debt_reserve.total_borrowed.saturating_sub(actual_debt_to_cover);
        env.storage().instance().set(&DataKey::Reserve(debt_asset.clone()), &debt_reserve);

        // Update borrower collateral
        env.storage().instance().set(&col_key, &(borrower_col - actual_collateral_seized));

        // Transfer debt repayment from liquidator to contract
        token::Client::new(&env, &debt_asset).transfer(
            &liquidator,
            &env.current_contract_address(),
            &actual_debt_to_cover,
        );

        // Transfer collateral reward from contract to liquidator
        token::Client::new(&env, &collateral_asset).transfer(
            &env.current_contract_address(),
            &liquidator,
            &liquidator_reward,
        );

        emit_liquidated(
            &env,
            &liquidator,
            &borrower,
            &collateral_asset,
            &debt_asset,
            actual_debt_to_cover,
            actual_collateral_seized,
            protocol_fee,
        );

        Ok(())
    }

    /// Query comprehensive user account risk metrics
    pub fn get_user_account_data(env: Env, user: Address) -> Result<UserAccountData, LendError> {
        let reserves: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Reserves)
            .unwrap_or(Vec::new(&env));

        let oracle: Address = env.storage().instance().get(&DataKey::Oracle).ok_or(LendError::NotInitialized)?;

        let mut total_collateral_usd: i128 = 0;
        let mut total_debt_usd: i128 = 0;
        let mut borrowing_power_usd: i128 = 0;
        let mut liquidation_threshold_usd: i128 = 0;

        for asset in reserves.iter() {
            let reserve: ReserveData = env
                .storage()
                .instance()
                .get(&DataKey::Reserve(asset.clone()))
                .ok_or(LendError::AssetNotSupported)?;

            let col_key = DataKey::UserCollateral(user.clone(), asset.clone());
            let col_amount: i128 = env.storage().instance().get(&col_key).unwrap_or(0);

            let borrow_key = DataKey::UserBorrow(user.clone(), asset.clone());
            let borrow_pos: Option<UserBorrowPosition> = env.storage().instance().get(&borrow_key);
            let debt_amount = if let Some(pos) = borrow_pos {
                (pos.principal_scaled * reserve.borrow_index) / INDEX_SCALE
            } else {
                0
            };

            if col_amount > 0 || debt_amount > 0 {
                let (price, price_dec) = get_valid_price(&env, &oracle, &asset)?;

                if col_amount > 0 {
                    let col_usd = amount_to_usd(col_amount, price, reserve.config.decimals, price_dec);
                    total_collateral_usd += col_usd;
                    borrowing_power_usd += (col_usd * reserve.config.ltv as i128) / BPS_SCALE;
                    liquidation_threshold_usd += (col_usd * reserve.config.liq_threshold as i128) / BPS_SCALE;
                }

                if debt_amount > 0 {
                    let debt_usd = amount_to_usd(debt_amount, price, reserve.config.decimals, price_dec);
                    total_debt_usd += debt_usd;
                }
            }
        }

        let health_factor = if total_debt_usd == 0 {
            i128::MAX
        } else {
            (liquidation_threshold_usd * BPS_SCALE) / total_debt_usd
        };

        let current_ltv = if total_collateral_usd == 0 {
            0
        } else {
            ((total_debt_usd * BPS_SCALE) / total_collateral_usd) as u32
        };

        Ok(UserAccountData {
            total_collateral_usd,
            total_debt_usd,
            borrowing_power_usd,
            liquidation_threshold_usd,
            health_factor,
            current_ltv,
        })
    }

    /// Query user position in a specific asset
    pub fn get_user_position(env: Env, user: Address, asset: Address) -> (i128, i128, i128) {
        let col_key = DataKey::UserCollateral(user.clone(), asset.clone());
        let collateral: i128 = env.storage().instance().get(&col_key).unwrap_or(0);

        let shares_key = DataKey::UserSupplyShares(user.clone(), asset.clone());
        let supply_shares: i128 = env.storage().instance().get(&shares_key).unwrap_or(0);

        let borrow_key = DataKey::UserBorrow(user, asset.clone());
        let borrow_pos: Option<UserBorrowPosition> = env.storage().instance().get(&borrow_key);
        let debt = if let Some(pos) = borrow_pos {
            let reserve_opt: Option<ReserveData> = env.storage().instance().get(&DataKey::Reserve(asset));
            if let Some(res) = reserve_opt {
                (pos.principal_scaled * res.borrow_index) / INDEX_SCALE
            } else {
                0
            }
        } else {
            0
        };

        (collateral, supply_shares, debt)
    }

    /// Query current interest rates for an asset (borrow_rate_bps, supply_rate_bps)
    pub fn get_rates(env: Env, asset: Address) -> Result<(i128, i128), LendError> {
        let reserve: ReserveData = env
            .storage()
            .instance()
            .get(&DataKey::Reserve(asset))
            .ok_or(LendError::AssetNotSupported)?;

        let util = calculate_utilization(reserve.total_supplied, reserve.total_borrowed);
        let borrow_rate = calculate_borrow_rate(
            util,
            reserve.config.base_rate,
            reserve.config.optimal_util,
            reserve.config.slope1,
            reserve.config.slope2,
        );
        let supply_rate = calculate_supply_rate(borrow_rate, util, reserve.config.reserve_factor);

        Ok((borrow_rate, supply_rate))
    }

    /// Query reserve data
    pub fn get_reserve_data(env: Env, asset: Address) -> Option<ReserveData> {
        env.storage().instance().get(&DataKey::Reserve(asset))
    }

    /// Get all registered reserve asset addresses
    pub fn get_reserves(env: Env) -> Vec<Address> {
        env.storage().instance().get(&DataKey::Reserves).unwrap_or(Vec::new(&env))
    }

    /// Check if protocol is paused
    pub fn is_paused(env: Env) -> bool {
        env.storage().instance().get(&DataKey::Paused).unwrap_or(false)
    }

    /// Helper: Require admin authorization
    fn require_admin(env: &Env) -> Result<Address, LendError> {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).ok_or(LendError::NotInitialized)?;
        admin.require_auth();
        Ok(admin)
    }

    /// Helper: Check pause status
    fn check_not_paused(env: &Env) -> Result<(), LendError> {
        let paused: bool = env.storage().instance().get(&DataKey::Paused).unwrap_or(false);
        if paused {
            return Err(LendError::ProtocolPaused);
        }
        Ok(())
    }
}
