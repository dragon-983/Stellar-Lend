use crate::types::{BPS_SCALE, SECONDS_PER_YEAR};

/// Calculate utilization rate in basis points (0 to 10,000)
pub fn calculate_utilization(total_supplied: i128, total_borrowed: i128) -> i128 {
    if total_supplied == 0 {
        return 0;
    }
    let util = (total_borrowed.saturating_mul(BPS_SCALE)) / total_supplied;
    if util > BPS_SCALE {
        BPS_SCALE
    } else {
        util
    }
}

/// Calculate borrow interest rate in basis points (annual APY)
pub fn calculate_borrow_rate(
    utilization_bps: i128,
    base_rate_bps: u32,
    optimal_util_bps: u32,
    slope1_bps: u32,
    slope2_bps: u32,
) -> i128 {
    let optimal = optimal_util_bps as i128;
    let base = base_rate_bps as i128;
    let slope1 = slope1_bps as i128;
    let slope2 = slope2_bps as i128;

    if optimal == 0 {
        return base;
    }

    if utilization_bps <= optimal {
        // base + (util / optimal) * slope1
        base + (utilization_bps * slope1) / optimal
    } else {
        // base + slope1 + ((util - optimal) / (10000 - optimal)) * slope2
        let excess_util = utilization_bps - optimal;
        let excess_capacity = BPS_SCALE - optimal;
        if excess_capacity <= 0 {
            base + slope1 + slope2
        } else {
            base + slope1 + (excess_util * slope2) / excess_capacity
        }
    }
}

/// Calculate supply interest rate in basis points (annual APY)
pub fn calculate_supply_rate(borrow_rate_bps: i128, utilization_bps: i128, reserve_factor_bps: u32) -> i128 {
    let factor = (BPS_SCALE - reserve_factor_bps as i128).max(0);
    // supply_rate = borrow_rate * util * (1 - reserve_factor)
    let rate_times_util = (borrow_rate_bps * utilization_bps) / BPS_SCALE;
    (rate_times_util * factor) / BPS_SCALE
}

/// Calculate accrued interest and updated borrow index over time elapsed
pub fn calculate_interest_accrual(
    total_borrowed: i128,
    borrow_index: i128,
    borrow_rate_bps: i128,
    time_elapsed_seconds: u64,
    reserve_factor_bps: u32,
) -> (i128, i128, i128) {
    if time_elapsed_seconds == 0 || total_borrowed == 0 || borrow_rate_bps == 0 {
        return (0, 0, borrow_index);
    }

    let elapsed = time_elapsed_seconds as i128;
    let denominator = (SECONDS_PER_YEAR as i128) * BPS_SCALE;

    // interest = (total_borrowed * borrow_rate * elapsed) / (SECONDS_PER_YEAR * 10000)
    let accrued_interest = (total_borrowed * borrow_rate_bps * elapsed) / denominator;

    // protocol_fee = (accrued_interest * reserve_factor) / 10000
    let protocol_fee = (accrued_interest * (reserve_factor_bps as i128)) / BPS_SCALE;

    // index_increase = (borrow_index * borrow_rate * elapsed) / (SECONDS_PER_YEAR * 10000)
    let index_increase = (borrow_index * borrow_rate_bps * elapsed) / denominator;
    let new_borrow_index = borrow_index + index_increase;

    (accrued_interest, protocol_fee, new_borrow_index)
}

/// Convert asset amount to USD with 7 decimals precision
/// amount has `asset_decimals`, price has `price_decimals` (typically 7)
/// Result is in 7 decimals USD
pub fn amount_to_usd(amount: i128, price: i128, asset_decimals: u32, price_decimals: u32) -> i128 {
    if amount == 0 || price == 0 {
        return 0;
    }
    // value = amount * price / 10^asset_decimals
    // adjusted for target 7 decimals
    let ten: i128 = 10;
    let asset_divisor = ten.pow(asset_decimals);
    let raw_value = amount * price;

    let target_decimals: i128 = 7;
    let diff = target_decimals - (price_decimals as i128);

    if diff >= 0 {
        let mult = ten.pow(diff as u32);
        (raw_value * mult) / asset_divisor
    } else {
        let div = ten.pow((-diff) as u32);
        (raw_value / div) / asset_divisor
    }
}

/// Convert USD value (7 decimals) to asset amount with `asset_decimals`
pub fn usd_to_amount(usd_value: i128, price: i128, asset_decimals: u32, price_decimals: u32) -> i128 {
    if usd_value == 0 || price == 0 {
        return 0;
    }
    let ten: i128 = 10;
    let asset_multiplier = ten.pow(asset_decimals);

    let target_decimals: i128 = 7;
    let diff = target_decimals - (price_decimals as i128);

    if diff >= 0 {
        let mult = ten.pow(diff as u32);
        (usd_value * asset_multiplier) / (price * mult)
    } else {
        let div = ten.pow((-diff) as u32);
        ((usd_value * div) * asset_multiplier) / price
    }
}
