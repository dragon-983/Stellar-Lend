use soroban_sdk::{contracterror, contracttype, Address};

pub const BPS_SCALE: i128 = 10_000;
pub const INDEX_SCALE: i128 = 10_000_000; // 1e7
pub const SECONDS_PER_YEAR: u64 = 31_536_000;
pub const MAX_ORACLE_STALENESS_SECONDS: u64 = 600; // 10 minutes

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum LendError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    ProtocolPaused = 4,
    AssetAlreadyInitialized = 5,
    AssetNotSupported = 6,
    ReserveFrozen = 7,
    SupplyCapExceeded = 8,
    BorrowCapExceeded = 9,
    InsufficientPoolLiquidity = 10,
    InvalidAmount = 11,
    OraclePriceMissing = 12,
    OraclePriceStale = 13,
    OraclePriceInvalid = 14,
    HealthFactorBelowOne = 15,
    PositionHealthy = 16,
    CloseFactorExceeded = 17,
    InsufficientCollateral = 18,
    InvalidConfiguration = 19,
    MathOverflow = 20,
    ZeroShares = 21,
    NoDebtToRepay = 22,
    NoCollateralToWithdraw = 23,
    CannotLiquidateSelf = 24,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ReserveConfig {
    pub decimals: u32,
    pub reserve_factor: u32,    // Basis points (e.g. 1000 = 10%)
    pub base_rate: u32,         // Basis points (e.g. 200 = 2% APY)
    pub optimal_util: u32,      // Basis points (e.g. 8000 = 80%)
    pub slope1: u32,            // Basis points (e.g. 400 = 4% APY)
    pub slope2: u32,            // Basis points (e.g. 7500 = 75% APY)
    pub ltv: u32,               // Basis points (e.g. 7500 = 75% max borrow power)
    pub liq_threshold: u32,     // Basis points (e.g. 8000 = 80% liquidation trigger)
    pub liq_bonus: u32,         // Basis points (e.g. 500 = 5% liquidation bonus)
    pub supply_cap: i128,       // Maximum supply in token units
    pub borrow_cap: i128,       // Maximum borrow in token units
    pub is_active: bool,
    pub is_frozen: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ReserveData {
    pub config: ReserveConfig,
    pub total_supplied: i128,
    pub total_shares: i128,
    pub total_borrowed: i128,
    pub borrow_index: i128,         // Scaled by INDEX_SCALE (1e7)
    pub last_update_time: u64,
    pub accrued_protocol_fees: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct UserBorrowPosition {
    pub principal_scaled: i128,
    pub last_borrow_index: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct UserAccountData {
    pub total_collateral_usd: i128,      // 7 decimals
    pub total_debt_usd: i128,            // 7 decimals
    pub borrowing_power_usd: i128,       // 7 decimals (sum collateral * LTV)
    pub liquidation_threshold_usd: i128, // 7 decimals (sum collateral * threshold)
    pub health_factor: i128,             // Basis points (10000 = 1.0, i128::MAX if 0 debt)
    pub current_ltv: u32,                // Basis points
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Oracle,
    Paused,
    Reserves,
    Reserve(Address),
    UserCollateral(Address, Address),   // (user, asset) -> i128
    UserSupplyShares(Address, Address), // (user, asset) -> i128
    UserBorrow(Address, Address),       // (user, asset) -> UserBorrowPosition
}
