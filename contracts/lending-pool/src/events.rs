use soroban_sdk::{symbol_short, Address, Env};

pub fn emit_reserve_initialized(env: &Env, asset: &Address, decimals: u32, ltv: u32, threshold: u32) {
    env.events().publish(
        (symbol_short!("LEND"), symbol_short!("res_init")),
        (asset.clone(), decimals, ltv, threshold),
    );
}

pub fn emit_supplied(env: &Env, user: &Address, asset: &Address, amount: i128, shares: i128) {
    env.events().publish(
        (symbol_short!("LEND"), symbol_short!("supply")),
        (user.clone(), asset.clone(), amount, shares),
    );
}

pub fn emit_withdrawn(env: &Env, user: &Address, asset: &Address, amount: i128, shares: i128) {
    env.events().publish(
        (symbol_short!("LEND"), symbol_short!("withdraw")),
        (user.clone(), asset.clone(), amount, shares),
    );
}

pub fn emit_collateral_deposited(env: &Env, user: &Address, asset: &Address, amount: i128) {
    env.events().publish(
        (symbol_short!("LEND"), symbol_short!("col_dep")),
        (user.clone(), asset.clone(), amount),
    );
}

pub fn emit_collateral_withdrawn(env: &Env, user: &Address, asset: &Address, amount: i128) {
    env.events().publish(
        (symbol_short!("LEND"), symbol_short!("col_wdr")),
        (user.clone(), asset.clone(), amount),
    );
}

pub fn emit_borrowed(env: &Env, user: &Address, asset: &Address, amount: i128, borrow_rate: i128) {
    env.events().publish(
        (symbol_short!("LEND"), symbol_short!("borrow")),
        (user.clone(), asset.clone(), amount, borrow_rate),
    );
}

pub fn emit_repaid(
    env: &Env,
    repayer: &Address,
    borrower: &Address,
    asset: &Address,
    amount: i128,
    remaining_debt: i128,
) {
    env.events().publish(
        (symbol_short!("LEND"), symbol_short!("repay")),
        (repayer.clone(), borrower.clone(), asset.clone(), amount, remaining_debt),
    );
}

pub fn emit_liquidated(
    env: &Env,
    liquidator: &Address,
    borrower: &Address,
    collateral_asset: &Address,
    debt_asset: &Address,
    debt_repaid: i128,
    collateral_seized: i128,
    protocol_fee: i128,
) {
    env.events().publish(
        (symbol_short!("LEND"), symbol_short!("liquid")),
        (
            liquidator.clone(),
            borrower.clone(),
            collateral_asset.clone(),
            debt_asset.clone(),
            debt_repaid,
            collateral_seized,
            protocol_fee,
        ),
    );
}

pub fn emit_interest_accrued(env: &Env, asset: &Address, interest: i128, new_index: i128, total_borrowed: i128) {
    env.events().publish(
        (symbol_short!("LEND"), symbol_short!("accrue")),
        (asset.clone(), interest, new_index, total_borrowed),
    );
}

pub fn emit_paused(env: &Env, is_paused: bool) {
    env.events().publish((symbol_short!("LEND"), symbol_short!("pause")), is_paused);
}

pub fn emit_admin_changed(env: &Env, new_admin: &Address) {
    env.events().publish((symbol_short!("LEND"), symbol_short!("set_admin")), new_admin.clone());
}

pub fn emit_oracle_changed(env: &Env, new_oracle: &Address) {
    env.events().publish((symbol_short!("LEND"), symbol_short!("set_orcl")), new_oracle.clone());
}
