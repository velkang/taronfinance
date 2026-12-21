#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, vec, Address, Env, Error,
    Executable, IntoVal, Symbol, Val, Vec, I256,
};

/// Native SAC `ContractError::NegativeAmountError = 8` (`rs-soroban-env`).
pub const SAC_NEGATIVE_AMOUNT_ERR: u32 = 8;

/// Normalized SEP-40 price scale (1e14, matching Reflector CEX/DEX `decimals() = 14`).
pub const ORACLE_SCALE: i128 = 100_000_000_000_000;
pub const BPS_DENOM: i128 = 10_000;
pub const DEFAULT_MAX_FUTURE_SKEW_S: u64 = 15;

/// CAP-78 bounded TTL targets (in ledgers; ~5 s/ledger).
/// Testnet min_persistent_ttl is 120,960 (~7 d); mainnet is 2,073,600 (~120 d).
pub const TTL_EXTEND_TO: u32 = 518_400; // ~30 days on testnet
pub const TTL_MIN_EXT: u32 = 17_280; // ~1 day
pub const TTL_MAX_EXT: u32 = 518_400; // ~30 days

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum TaronError {
    Unauthorized = 1,
    NotAttested = 2,
    ExecutableMissing = 3,
    WasmHashMismatch = 4,
    NegativeTransferAccepted = 5,
    OracleMissingOrStale = 6,
    PoolDepthTooLow = 7,
    SdexSnapshotMissing = 8,
    SdexSnapshotStale = 9,
    SdexDepthTooLow = 10,
    PriceDeviationTooHigh = 11,
    MathOverflow = 12,
    InsufficientCollateral = 13,
    ProbeInconclusive = 14,
    AssetNotConfigured = 15,
    GlobalPaused = 16,
    AssetPaused = 17,
    QuorumNotMet = 18,
    InvalidConfig = 19,
    SecondaryOracleDeviation = 20,
    WrongErrorCode = 21,
    NoPendingAdmin = 22,
    AlreadyInitialized = 23,
    InvalidAmount = 24,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ExecKind {
    StellarAsset,
    Wasm(soroban_sdk::BytesN<32>),
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum ProbeStatus {
    Passed,
    NegativeAmountAccepted,
    WrongErrorCode,
    AuthBeforeAmountOrHostError,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProbeCheckResult {
    pub fn_name: Symbol,
    pub test_amount: i128,
    pub status: ProbeStatus,
    pub observed_err_code: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Attestation {
    pub executable: ExecKind,
    pub passed: bool,
    pub overall_status: ProbeStatus,
    pub checks: Vec<ProbeCheckResult>,
    pub attested_ts: u64,
}

/// SEP-40 Reflector Asset enum matching `lastprice(Asset)` on CCYOZJCO...RN63.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ReflectorAsset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DepthSnapshot {
    pub keeper: Address,
    pub bid_depth_quote: i128,
    pub ask_depth_quote: i128,
    pub spot_price_1e14: i128,
    pub spread_bps: u32,
    pub observed_ts: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GlobalConfig {
    pub admin: Address,
    pub pending_admin: Option<Address>,
    pub paused: bool,
    pub quorum_k: u32,
    pub keepers: Vec<Address>,
    pub max_future_skew_s: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AssetConfig {
    pub token: Address,
    pub enabled: bool,
    pub paused: bool,
    pub oracle_primary: Address,
    pub oracle_primary_asset: ReflectorAsset,
    pub oracle_primary_decimals: u32,
    pub oracle_secondary: Option<Address>,
    pub oracle_secondary_asset: ReflectorAsset,
    pub oracle_secondary_decimals: u32,
    pub max_cross_oracle_bps: u32,
    pub pool: Option<Address>,
    pub min_pool_depth: i128,
    pub max_oracle_age_s: u64,
    pub max_snapshot_age_s: u64,
    pub min_sdex_depth: i128,
    pub max_deviation_bps: u32,
    pub max_ltv_bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AggregatedSnapshot {
    pub valid_count: u32,
    pub quorum_k: u32,
    pub min_bid_depth_quote: i128,
    pub min_ask_depth_quote: i128,
    pub median_spot_price_1e14: i128,
    pub oldest_observed_ts: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BorrowDecision {
    pub approved: bool,
    pub oracle_price_1e14: i128,
    pub secondary_oracle_price_1e14: Option<i128>,
    pub pool_reserve_quote: Option<i128>,
    pub sdex_min_bid_depth: i128,
    pub sdex_median_spot_1e14: i128,
    pub valid_keepers: u32,
    pub collateral_value_quote: i128,
    pub max_debt_quote: i128,
    pub executable: ExecKind,
}

#[contracttype]
enum DataKey {
    GlobalConfig,
    AssetList,
    AssetConfig(Address),
    Attestation(Address),
    KeeperSnapshot(Address, Address),
}

#[contract]
pub struct TaronGuard;

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl_with_limits(key, TTL_EXTEND_TO, TTL_MIN_EXT, TTL_MAX_EXT);
}

fn load_global(env: &Env) -> Result<GlobalConfig, TaronError> {
    let key = DataKey::GlobalConfig;
    let cfg = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(TaronError::Unauthorized)?;
    bump_persistent(env, &key);
    Ok(cfg)
}

fn validate_keepers(keepers: &Vec<Address>, quorum_k: u32) -> Result<(), TaronError> {
    let n = keepers.len();
    if quorum_k == 0 || n == 0 || quorum_k > n {
        return Err(TaronError::InvalidConfig);
    }
    for i in 0..n {
        let a = keepers.get(i).ok_or(TaronError::InvalidConfig)?;
        for j in (i + 1)..n {
            let b = keepers.get(j).ok_or(TaronError::InvalidConfig)?;
            if a == b {
                return Err(TaronError::InvalidConfig);
            }
        }
    }
    Ok(())
}

fn contains_addr(list: &Vec<Address>, target: &Address) -> bool {
    for item in list.iter() {
        if &item == target {
            return true;
        }
    }
    false
}

fn exec_kind_of(token: &Address) -> Result<ExecKind, TaronError> {
    match token.executable() {
        Some(Executable::StellarAsset) => Ok(ExecKind::StellarAsset),
        Some(Executable::Wasm(hash)) => Ok(ExecKind::Wasm(hash)),
        Some(Executable::Account) | None => Err(TaronError::ExecutableMissing),
    }
}

fn status_precedence(s: ProbeStatus) -> u32 {
    match s {
        ProbeStatus::Passed => 0,
        ProbeStatus::AuthBeforeAmountOrHostError => 1,
        ProbeStatus::WrongErrorCode => 2,
        ProbeStatus::NegativeAmountAccepted => 3,
    }
}

fn status_to_error(s: ProbeStatus) -> TaronError {
    match s {
        ProbeStatus::NegativeAmountAccepted => TaronError::NegativeTransferAccepted,
        ProbeStatus::WrongErrorCode => TaronError::WrongErrorCode,
        ProbeStatus::AuthBeforeAmountOrHostError => TaronError::ProbeInconclusive,
        ProbeStatus::Passed => TaronError::ProbeInconclusive,
    }
}

fn run_single_probe(
    env: &Env,
    token: &Address,
    fn_name: Symbol,
    test_amount: i128,
    args: Vec<Val>,
) -> ProbeCheckResult {
    let outcome = env.try_invoke_contract::<(), Error>(token, &fn_name, args);
    let (status, observed_err_code) = match outcome {
        Ok(Ok(())) => (ProbeStatus::NegativeAmountAccepted, 0_u32),
        Err(Ok(err)) if err == Error::from_contract_error(SAC_NEGATIVE_AMOUNT_ERR) => {
            (ProbeStatus::Passed, SAC_NEGATIVE_AMOUNT_ERR)
        }
        Err(Ok(err)) if err == Error::from_contract_error(err.get_code()) => {
            (ProbeStatus::WrongErrorCode, err.get_code())
        }
        // Non-Contract host error (e.g. Error(Auth, InvalidAction) on auth-before-amount token!)
        _ => (ProbeStatus::AuthBeforeAmountOrHostError, u32::MAX),
    };
    ProbeCheckResult {
        fn_name,
        test_amount,
        status,
        observed_err_code,
    }
}

fn pow10_i256(env: &Env, exp: u32) -> Result<I256, TaronError> {
    let mut acc = I256::from_i128(env, 1);
    let ten = I256::from_i128(env, 10);
    for _ in 0..exp {
        acc = acc.checked_mul(&ten).ok_or(TaronError::MathOverflow)?;
    }
    Ok(acc)
}

fn normalize_price_to_1e14(env: &Env, price: i128, decimals: u32) -> Result<i128, TaronError> {
    if price <= 0 {
        return Err(TaronError::OracleMissingOrStale);
    }
    if decimals > 36 {
        return Err(TaronError::InvalidConfig);
    }
    let p = I256::from_i128(env, price);
    let norm = if decimals == 14 {
        p
    } else if decimals < 14 {
        let factor = pow10_i256(env, 14 - decimals)?;
        p.checked_mul(&factor).ok_or(TaronError::MathOverflow)?
    } else {
        let factor = pow10_i256(env, decimals - 14)?;
        p.checked_div(&factor).ok_or(TaronError::MathOverflow)?
    };
    let out = norm.to_i128().ok_or(TaronError::MathOverflow)?;
    if out <= 0 {
        return Err(TaronError::OracleMissingOrStale);
    }
    Ok(out)
}

fn fetch_oracle_1e14(
    env: &Env,
    oracle: &Address,
    asset: &ReflectorAsset,
    decimals: u32,
    max_age_s: u64,
    now: u64,
) -> Result<i128, TaronError> {
    let price_opt: Option<PriceData> = env.invoke_contract(
        oracle,
        &Symbol::new(env, "lastprice"),
        vec![env, asset.clone().into_val(env)],
    );
    let data = price_opt.ok_or(TaronError::OracleMissingOrStale)?;
    if data.price <= 0 || data.timestamp > now || now - data.timestamp > max_age_s {
        return Err(TaronError::OracleMissingOrStale);
    }
    normalize_price_to_1e14(env, data.price, decimals)
}

fn check_deviation_bps(
    env: &Env,
    actual: i128,
    reference: i128,
    max_bps: u32,
    err: TaronError,
) -> Result<(), TaronError> {
    let a = I256::from_i128(env, actual);
    let r = I256::from_i128(env, reference);
    let diff = if actual >= reference {
        a.checked_sub(&r)
    } else {
        r.checked_sub(&a)
    }
    .ok_or(TaronError::MathOverflow)?;
    let lhs = diff
        .checked_mul(&I256::from_i128(env, BPS_DENOM))
        .ok_or(TaronError::MathOverflow)?;
    let rhs = r
        .checked_mul(&I256::from_i128(env, max_bps as i128))
        .ok_or(TaronError::MathOverflow)?;
    if lhs > rhs {
        return Err(err);
    }
    Ok(())
}

fn aggregate_fresh_snapshots(
    env: &Env,
    global: &GlobalConfig,
    token: &Address,
    max_snapshot_age_s: u64,
    now: u64,
) -> Result<AggregatedSnapshot, TaronError> {
    let max_ts = now.saturating_add(global.max_future_skew_s);
    let mut total_seen: u32 = 0;
    let mut fresh_count: u32 = 0;
    let mut min_bid: i128 = i128::MAX;
    let mut min_ask: i128 = i128::MAX;
    let mut oldest_ts: u64 = u64::MAX;
    let mut spots: Vec<i128> = Vec::new(env);

    for keeper in global.keepers.iter() {
        let key = DataKey::KeeperSnapshot(token.clone(), keeper);
        if let Some(snap) = env.storage().persistent().get::<_, DepthSnapshot>(&key) {
            bump_persistent(env, &key);
            total_seen += 1;
            if snap.observed_ts <= max_ts && now.saturating_sub(snap.observed_ts) <= max_snapshot_age_s
            {
                fresh_count += 1;
                if snap.bid_depth_quote < min_bid {
                    min_bid = snap.bid_depth_quote;
                }
                if snap.ask_depth_quote < min_ask {
                    min_ask = snap.ask_depth_quote;
                }
                if snap.observed_ts < oldest_ts {
                    oldest_ts = snap.observed_ts;
                }
                spots.push_back(snap.spot_price_1e14);
            }
        }
    }

    if total_seen == 0 {
        return Err(TaronError::SdexSnapshotMissing);
    }
    if fresh_count == 0 {
        return Err(TaronError::SdexSnapshotStale);
    }
    if fresh_count < global.quorum_k {
        return Err(TaronError::QuorumNotMet);
    }

    // Insertion sort on tiny keeper quorum list (n typically 1..=7).
    let m = spots.len();
    for i in 1..m {
        let val = spots.get(i).ok_or(TaronError::MathOverflow)?;
        let mut j = i;
        while j > 0 {
            let prev = spots.get(j - 1).ok_or(TaronError::MathOverflow)?;
            if prev > val {
                spots.set(j, prev);
                j -= 1;
            } else {
                break;
            }
        }
        spots.set(j, val);
    }

    let median_spot_price_1e14 = if m % 2 == 1 {
        spots.get(m / 2).ok_or(TaronError::MathOverflow)?
    } else {
        let lo = I256::from_i128(env, spots.get(m / 2 - 1).ok_or(TaronError::MathOverflow)?);
        let hi = I256::from_i128(env, spots.get(m / 2).ok_or(TaronError::MathOverflow)?);
        lo.checked_add(&hi)
            .ok_or(TaronError::MathOverflow)?
            .checked_div(&I256::from_i128(env, 2))
            .ok_or(TaronError::MathOverflow)?
            .to_i128()
            .ok_or(TaronError::MathOverflow)?
    };

    Ok(AggregatedSnapshot {
        valid_count: fresh_count,
        quorum_k: global.quorum_k,
        min_bid_depth_quote: min_bid,
        min_ask_depth_quote: min_ask,
        median_spot_price_1e14,
        oldest_observed_ts: oldest_ts,
    })
}

/// Taron Finance (TaronFi) — multi-asset Soroban collateral safety guard.
///
/// Combines two preconditions inside ONE atomic `check_borrow` gate:
/// - Gate 1 (M-02): 6-probe SAC negative-amount parity (`#8`) bound to live `Address::executable()`
///   (CAP-85 `ExternalRef`-aware). NOTE (`soroban-sdk v30.1.0` `address.rs:334-354`): matching a
///   WASM hash does NOT vouch for prior storage written before an upgrade, and is safe only for a
///   callee checked immediately before invocation.
/// - Gate 2 (M-01): Primary Reflector SEP-40 oracle + optional secondary SEP-40 oracle + optional
///   onchain Soroban pool reserve check + `k-of-n` keeper classic SDEX `/order_book` snapshots
///   (MIN bid depth, median spot, `max_future_skew_s`). Honest hybrid boundary: Soroban cannot
///   read classic `LedgerKey::Offer` directly onchain.
#[contractimpl]
impl TaronGuard {
    pub fn init(env: Env, config: GlobalConfig) -> Result<(), TaronError> {
        if env.storage().persistent().has(&DataKey::GlobalConfig) {
            return Err(TaronError::AlreadyInitialized);
        }
        config.admin.require_auth();
        validate_keepers(&config.keepers, config.quorum_k)?;
        let mut clean = config;
        clean.pending_admin = None;
        let gkey = DataKey::GlobalConfig;
        env.storage().persistent().set(&gkey, &clean);
        bump_persistent(&env, &gkey);
        let akey = DataKey::AssetList;
        let empty: Vec<Address> = Vec::new(&env);
        env.storage().persistent().set(&akey, &empty);
        bump_persistent(&env, &akey);
        Ok(())
    }

    pub fn set_keepers(env: Env, keepers: Vec<Address>, quorum_k: u32) -> Result<(), TaronError> {
        let mut cfg = load_global(&env)?;
        cfg.admin.require_auth();
        validate_keepers(&keepers, quorum_k)?;
        cfg.keepers = keepers;
        cfg.quorum_k = quorum_k;
        let key = DataKey::GlobalConfig;
        env.storage().persistent().set(&key, &cfg);
        bump_persistent(&env, &key);
        Ok(())
    }

    pub fn set_max_future_skew(env: Env, max_future_skew_s: u64) -> Result<(), TaronError> {
        let mut cfg = load_global(&env)?;
        cfg.admin.require_auth();
        cfg.max_future_skew_s = max_future_skew_s;
        let key = DataKey::GlobalConfig;
        env.storage().persistent().set(&key, &cfg);
        bump_persistent(&env, &key);
        Ok(())
    }

    pub fn upsert_asset(env: Env, cfg: AssetConfig) -> Result<(), TaronError> {
        let g = load_global(&env)?;
        g.admin.require_auth();

        if cfg.max_ltv_bps > 10_000
            || cfg.max_deviation_bps > 10_000
            || cfg.max_cross_oracle_bps > 10_000
            || cfg.oracle_primary_decimals > 36
            || cfg.min_pool_depth < 0
            || cfg.min_sdex_depth < 0
        {
            return Err(TaronError::InvalidConfig);
        }
        if cfg.oracle_secondary.is_some() && cfg.oracle_secondary_decimals > 36 {
            return Err(TaronError::InvalidConfig);
        }

        let akey = DataKey::AssetConfig(cfg.token.clone());
        env.storage().persistent().set(&akey, &cfg);
        bump_persistent(&env, &akey);

        let lkey = DataKey::AssetList;
        let mut list: Vec<Address> = env
            .storage()
            .persistent()
            .get(&lkey)
            .unwrap_or_else(|| Vec::new(&env));
        if !contains_addr(&list, &cfg.token) {
            list.push_back(cfg.token);
            env.storage().persistent().set(&lkey, &list);
        }
        bump_persistent(&env, &lkey);
        Ok(())
    }

    pub fn set_global_pause(env: Env, paused: bool) -> Result<(), TaronError> {
        let mut cfg = load_global(&env)?;
        cfg.admin.require_auth();
        cfg.paused = paused;
        let key = DataKey::GlobalConfig;
        env.storage().persistent().set(&key, &cfg);
        bump_persistent(&env, &key);
        Ok(())
    }

    pub fn set_asset_pause(env: Env, token: Address, paused: bool) -> Result<(), TaronError> {
        let g = load_global(&env)?;
        g.admin.require_auth();
        let key = DataKey::AssetConfig(token);
        let mut acfg: AssetConfig = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(TaronError::AssetNotConfigured)?;
        acfg.paused = paused;
        env.storage().persistent().set(&key, &acfg);
        bump_persistent(&env, &key);
        Ok(())
    }

    pub fn propose_admin(env: Env, new_admin: Address) -> Result<(), TaronError> {
        let mut cfg = load_global(&env)?;
        cfg.admin.require_auth();
        cfg.pending_admin = Some(new_admin);
        let key = DataKey::GlobalConfig;
        env.storage().persistent().set(&key, &cfg);
        bump_persistent(&env, &key);
        Ok(())
    }

    pub fn accept_admin(env: Env) -> Result<(), TaronError> {
        let mut cfg = load_global(&env)?;
        let pending = cfg.pending_admin.ok_or(TaronError::NoPendingAdmin)?;
        pending.require_auth();
        cfg.admin = pending;
        cfg.pending_admin = None;
        let key = DataKey::GlobalConfig;
        env.storage().persistent().set(&key, &cfg);
        bump_persistent(&env, &key);
        Ok(())
    }

    /// Permissionless CAP-78 bounded TTL renewal helper for all active persistent keys.
    pub fn extend_ttls(env: Env) -> u32 {
        let mut count: u32 = 0;
        let gkey = DataKey::GlobalConfig;
        let global: Option<GlobalConfig> = env.storage().persistent().get(&gkey);
        if let Some(g) = global {
            bump_persistent(&env, &gkey);
            count += 1;
            let lkey = DataKey::AssetList;
            if let Some(assets) = env.storage().persistent().get::<_, Vec<Address>>(&lkey) {
                bump_persistent(&env, &lkey);
                count += 1;
                for token in assets.iter() {
                    let ckey = DataKey::AssetConfig(token.clone());
                    if env.storage().persistent().has(&ckey) {
                        bump_persistent(&env, &ckey);
                        count += 1;
                    }
                    let akey = DataKey::Attestation(token.clone());
                    if env.storage().persistent().has(&akey) {
                        bump_persistent(&env, &akey);
                        count += 1;
                    }
                    for keeper in g.keepers.iter() {
                        let skey = DataKey::KeeperSnapshot(token.clone(), keeper);
                        if env.storage().persistent().has(&skey) {
                            bump_persistent(&env, &skey);
                            count += 1;
                        }
                    }
                }
            }
        }
        count
    }

    /// Gate 1 (D2): executes 6 probes (`transfer`, `transfer_from`, `approve` x `-1` and `i128::MIN`).
    /// Always returns `Ok(att)` after writing storage so failed/inconclusive forensic records are
    /// NOT rolled back by Soroban. `assert_attested` and `check_borrow` revert on `!att.passed`.
    pub fn probe_and_attest(
        env: Env,
        token: Address,
        test_from: Address,
        test_to: Address,
    ) -> Result<Attestation, TaronError> {
        let g = load_global(&env)?;
        g.admin.require_auth();

        let exec = exec_kind_of(&token)?;
        let exp_ledger = env.ledger().sequence().saturating_add(100);
        let mut checks: Vec<ProbeCheckResult> = Vec::new(&env);

        let f_transfer = symbol_short!("transfer");
        let f_transfer_from = Symbol::new(&env, "transfer_from");
        let f_approve = symbol_short!("approve");

        checks.push_back(run_single_probe(
            &env,
            &token,
            f_transfer.clone(),
            -1,
            vec![
                &env,
                test_from.clone().into_val(&env),
                test_to.clone().into_val(&env),
                (-1_i128).into_val(&env),
            ],
        ));
        checks.push_back(run_single_probe(
            &env,
            &token,
            f_transfer,
            i128::MIN,
            vec![
                &env,
                test_from.clone().into_val(&env),
                test_to.clone().into_val(&env),
                i128::MIN.into_val(&env),
            ],
        ));
        checks.push_back(run_single_probe(
            &env,
            &token,
            f_transfer_from.clone(),
            -1,
            vec![
                &env,
                test_from.clone().into_val(&env),
                test_from.clone().into_val(&env),
                test_to.clone().into_val(&env),
                (-1_i128).into_val(&env),
            ],
        ));
        checks.push_back(run_single_probe(
            &env,
            &token,
            f_transfer_from,
            i128::MIN,
            vec![
                &env,
                test_from.clone().into_val(&env),
                test_from.clone().into_val(&env),
                test_to.clone().into_val(&env),
                i128::MIN.into_val(&env),
            ],
        ));
        checks.push_back(run_single_probe(
            &env,
            &token,
            f_approve.clone(),
            -1,
            vec![
                &env,
                test_from.clone().into_val(&env),
                test_to.clone().into_val(&env),
                (-1_i128).into_val(&env),
                exp_ledger.into_val(&env),
            ],
        ));
        checks.push_back(run_single_probe(
            &env,
            &token,
            f_approve,
            i128::MIN,
            vec![
                &env,
                test_from.into_val(&env),
                test_to.into_val(&env),
                i128::MIN.into_val(&env),
                exp_ledger.into_val(&env),
            ],
        ));

        let mut overall = ProbeStatus::Passed;
        for c in checks.iter() {
            if status_precedence(c.status) > status_precedence(overall) {
                overall = c.status;
            }
        }
        let att = Attestation {
            executable: exec,
            passed: overall == ProbeStatus::Passed,
            overall_status: overall,
            checks,
            attested_ts: env.ledger().timestamp(),
        };
        let key = DataKey::Attestation(token);
        env.storage().persistent().set(&key, &att);
        bump_persistent(&env, &key);
        Ok(att)
    }

    pub fn assert_attested(env: Env, token: Address) -> Result<Attestation, TaronError> {
        let live_exec = exec_kind_of(&token)?;
        let key = DataKey::Attestation(token);
        let att: Attestation = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(TaronError::NotAttested)?;
        bump_persistent(&env, &key);
        if att.executable != live_exec {
            return Err(TaronError::WasmHashMismatch);
        }
        if !att.passed {
            return Err(status_to_error(att.overall_status));
        }
        Ok(att)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn submit_depth_snapshot(
        env: Env,
        keeper: Address,
        token: Address,
        bid_depth_quote: i128,
        ask_depth_quote: i128,
        spot_price_1e14: i128,
        spread_bps: u32,
        observed_ts: u64,
    ) -> Result<(), TaronError> {
        let global = load_global(&env)?;
        if !contains_addr(&global.keepers, &keeper) {
            return Err(TaronError::Unauthorized);
        }
        keeper.require_auth();

        if bid_depth_quote < 0 || ask_depth_quote < 0 || spot_price_1e14 <= 0 {
            return Err(TaronError::InvalidAmount);
        }
        let now = env.ledger().timestamp();
        if observed_ts > now.saturating_add(global.max_future_skew_s) {
            return Err(TaronError::SdexSnapshotStale);
        }

        let snap = DepthSnapshot {
            keeper: keeper.clone(),
            bid_depth_quote,
            ask_depth_quote,
            spot_price_1e14,
            spread_bps,
            observed_ts,
        };
        let key = DataKey::KeeperSnapshot(token, keeper);
        env.storage().persistent().set(&key, &snap);
        bump_persistent(&env, &key);
        Ok(())
    }

    pub fn check_borrow(
        env: Env,
        _borrower: Address,
        collateral_token: Address,
        collateral_amount: i128,
        debt_amount_quote: i128,
    ) -> Result<BorrowDecision, TaronError> {
        if collateral_amount <= 0 || debt_amount_quote < 0 {
            return Err(TaronError::InvalidAmount);
        }
        let global = load_global(&env)?;
        if global.paused {
            return Err(TaronError::GlobalPaused);
        }
        let akey = DataKey::AssetConfig(collateral_token.clone());
        let acfg: AssetConfig = env
            .storage()
            .persistent()
            .get(&akey)
            .ok_or(TaronError::AssetNotConfigured)?;
        bump_persistent(&env, &akey);
        if !acfg.enabled {
            return Err(TaronError::AssetNotConfigured);
        }
        if acfg.paused {
            return Err(TaronError::AssetPaused);
        }

        // Gate 1: live bytecode hash & 6-probe SAC #8 parity check immediately before use
        let att = Self::assert_attested(env.clone(), collateral_token.clone())?;

        // Gate 2a: Primary SEP-40 oracle (Reflector CEX/DEX)
        let now = env.ledger().timestamp();
        let primary_1e14 = fetch_oracle_1e14(
            &env,
            &acfg.oracle_primary,
            &acfg.oracle_primary_asset,
            acfg.oracle_primary_decimals,
            acfg.max_oracle_age_s,
            now,
        )?;

        // Gate 2b: Optional secondary SEP-40 oracle cross-check
        let secondary_oracle_price_1e14 = if let Some(ref sec_oracle) = acfg.oracle_secondary {
            let sec_1e14 = fetch_oracle_1e14(
                &env,
                sec_oracle,
                &acfg.oracle_secondary_asset,
                acfg.oracle_secondary_decimals,
                acfg.max_oracle_age_s,
                now,
            )?;
            check_deviation_bps(
                &env,
                sec_1e14,
                primary_1e14,
                acfg.max_cross_oracle_bps,
                TaronError::SecondaryOracleDeviation,
            )?;
            Some(sec_1e14)
        } else {
            None
        };

        // Gate 2c: Optional trustless onchain Soroban pool reserve depth
        let pool_reserve_quote = if let Some(ref pool_addr) = acfg.pool {
            let (_res_a, res_b): (i128, i128) = env.invoke_contract(
                pool_addr,
                &Symbol::new(&env, "get_reserves"),
                vec![&env],
            );
            if res_b < acfg.min_pool_depth {
                return Err(TaronError::PoolDepthTooLow);
            }
            Some(res_b)
        } else {
            None
        };

        // Gate 2d: k-of-n classic SDEX `/order_book` quorum (MIN bid depth, median spot)
        let agg = aggregate_fresh_snapshots(
            &env,
            &global,
            &collateral_token,
            acfg.max_snapshot_age_s,
            now,
        )?;
        if agg.min_bid_depth_quote < acfg.min_sdex_depth {
            return Err(TaronError::SdexDepthTooLow);
        }

        // Gate 2e: Spot deviation vs primary oracle (CAP-82 I256)
        check_deviation_bps(
            &env,
            agg.median_spot_price_1e14,
            primary_1e14,
            acfg.max_deviation_bps,
            TaronError::PriceDeviationTooHigh,
        )?;

        // Gate 2f: Collateral value & max LTV (CAP-82 I256)
        let col_val_256 = I256::from_i128(&env, collateral_amount)
            .checked_mul(&I256::from_i128(&env, primary_1e14))
            .ok_or(TaronError::MathOverflow)?
            .checked_div(&I256::from_i128(&env, ORACLE_SCALE))
            .ok_or(TaronError::MathOverflow)?;
        let collateral_value_quote = col_val_256.to_i128().ok_or(TaronError::MathOverflow)?;

        let max_debt_quote = col_val_256
            .checked_mul(&I256::from_i128(&env, acfg.max_ltv_bps as i128))
            .ok_or(TaronError::MathOverflow)?
            .checked_div(&I256::from_i128(&env, BPS_DENOM))
            .ok_or(TaronError::MathOverflow)?
            .to_i128()
            .ok_or(TaronError::MathOverflow)?;

        if debt_amount_quote > max_debt_quote {
            return Err(TaronError::InsufficientCollateral);
        }

        Ok(BorrowDecision {
            approved: true,
            oracle_price_1e14: primary_1e14,
            secondary_oracle_price_1e14,
            pool_reserve_quote,
            sdex_min_bid_depth: agg.min_bid_depth_quote,
            sdex_median_spot_1e14: agg.median_spot_price_1e14,
            valid_keepers: agg.valid_count,
            collateral_value_quote,
            max_debt_quote,
            executable: att.executable,
        })
    }

    // ---- Read-only helpers (for Vite dashboard & watcher-cli; zero queryEvents) ----

    pub fn get_global_config(env: Env) -> Result<GlobalConfig, TaronError> {
        load_global(&env)
    }

    pub fn list_assets(env: Env) -> Vec<Address> {
        let key = DataKey::AssetList;
        let out = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or_else(|| Vec::new(&env));
        if env.storage().persistent().has(&key) {
            bump_persistent(&env, &key);
        }
        out
    }

    pub fn get_asset_config(env: Env, token: Address) -> Option<AssetConfig> {
        let key = DataKey::AssetConfig(token);
        let out = env.storage().persistent().get(&key);
        if out.is_some() {
            bump_persistent(&env, &key);
        }
        out
    }

    pub fn get_attestation(env: Env, token: Address) -> Option<Attestation> {
        let key = DataKey::Attestation(token);
        let out = env.storage().persistent().get(&key);
        if out.is_some() {
            bump_persistent(&env, &key);
        }
        out
    }

    pub fn get_snapshots(env: Env, token: Address) -> Vec<DepthSnapshot> {
        let mut out: Vec<DepthSnapshot> = Vec::new(&env);
        if let Some(g) = env
            .storage()
            .persistent()
            .get::<_, GlobalConfig>(&DataKey::GlobalConfig)
        {
            for keeper in g.keepers.iter() {
                let key = DataKey::KeeperSnapshot(token.clone(), keeper);
                if let Some(s) = env.storage().persistent().get::<_, DepthSnapshot>(&key) {
                    out.push_back(s);
                }
            }
        }
        out
    }
}

#[cfg(test)]
mod tests;
