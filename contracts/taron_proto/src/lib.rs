#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, vec, Address, BytesN, Env,
    Executable, IntoVal, Symbol, Val, I256,
};

/// CAP-78 bounded TTL targets (in ledgers; ~5 s/ledger).
/// Mainnet min_persistent_ttl is ~2,073,600 (120d); testnet is 120,960 (7d).
const TTL_EXTEND_TO: u32 = 518_400; // ~30 days on testnet; bounded cleanly
const TTL_MIN_EXT: u32 = 17_280; // ~1 day min extension
const TTL_MAX_EXT: u32 = 518_400; // ~30 days max extension

/// Native SAC `ContractError::NegativeAmountError = 8` (`rs-soroban-env`).
const SAC_NEGATIVE_AMOUNT_ERR: u32 = 8;

/// Reflector SEP-40 price scale (1e14).
const ORACLE_SCALE: i128 = 100_000_000_000_000;
const BPS_DENOM: i128 = 10_000;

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
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ExecKind {
    StellarAsset,
    Wasm(BytesN<32>),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Attestation {
    pub executable: ExecKind,
    pub passed: bool,
    pub observed_err_code: u32,
    pub attested_ts: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DepthSnapshot {
    pub bid_depth_quote: i128,
    pub ask_depth_quote: i128,
    pub spot_price_1e14: i128,
    pub observed_ts: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GateConfig {
    pub admin: Address,
    pub keeper: Address,
    pub oracle: Address,
    pub pool: Address,
    pub oracle_asset_other: Symbol,
    pub max_oracle_age_s: u64,
    pub max_snapshot_age_s: u64,
    pub min_pool_depth: i128,
    pub min_sdex_depth: i128,
    pub max_deviation_bps: u32,
    pub max_ltv_bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BorrowDecision {
    pub approved: bool,
    pub oracle_price_1e14: i128,
    pub pool_reserve_quote: i128,
    pub sdex_bid_depth: i128,
    pub collateral_value_quote: i128,
    pub executable: ExecKind,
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
enum DataKey {
    Config,
    Attestation(Address),
    Snapshot(Address),
}

#[contract]
pub struct TaronProto;

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl_with_limits(key, TTL_EXTEND_TO, TTL_MIN_EXT, TTL_MAX_EXT);
}

fn load_config(env: &Env) -> Result<GateConfig, TaronError> {
    env.storage()
        .persistent()
        .get(&DataKey::Config)
        .ok_or(TaronError::Unauthorized)
}

fn exec_kind_of(token: &Address) -> Result<ExecKind, TaronError> {
    match token.executable() {
        Some(Executable::StellarAsset) => Ok(ExecKind::StellarAsset),
        Some(Executable::Wasm(hash)) => Ok(ExecKind::Wasm(hash)),
        Some(Executable::Account) | None => Err(TaronError::ExecutableMissing),
    }
}

/// Taron Finance (TaronFi) Phase 10 prototype — ONE unified `check_borrow` guard combining:
/// - Gate 1 (M-02): SAC negative-transfer parity (`#8`) bound to live `Address::executable()`
///   (CAP-85 ExternalRef-aware; note `address.rs:334-354`: matching hash does NOT vouch for
///   prior storage written before an upgrade, and protects only a callee checked right before use).
/// - Gate 2 (M-01): Live Reflector CEX/DEX price + trustless Soroban pool reserve depth +
///   freshness-checked authorized classic SDEX `/order_book` snapshot (honest hybrid: Soroban
///   cannot read classic `LedgerKey::Offer` directly onchain).
#[contractimpl]
impl TaronProto {
    pub fn init(env: Env, config: GateConfig) {
        if env.storage().persistent().has(&DataKey::Config) {
            panic!("already initialized");
        }
        config.admin.require_auth();
        let key = DataKey::Config;
        env.storage().persistent().set(&key, &config);
        bump_persistent(&env, &key);
    }

    pub fn update_config(env: Env, config: GateConfig) -> Result<(), TaronError> {
        let old = load_config(&env)?;
        old.admin.require_auth();
        let key = DataKey::Config;
        env.storage().persistent().set(&key, &config);
        bump_persistent(&env, &key);
        Ok(())
    }

    /// Gate 1 (onchain probe path): invokes `token.transfer(from, to, -1)` via `try_invoke_contract`.
    /// Persists the attestation record in storage (returning `Ok(att)` so Soroban does NOT roll
    /// back failed evidence!), setting `att.passed = true` ONLY when the callee returns exact
    /// native SAC `Error(Contract, #8)`. `assert_attested` / `check_borrow` revert atomically on
    /// any `passed == false` record (`#5 NegativeTransferAccepted` or `#14 ProbeInconclusive`).
    pub fn probe_and_attest(
        env: Env,
        token: Address,
        test_from: Address,
        test_to: Address,
    ) -> Result<Attestation, TaronError> {
        let cfg = load_config(&env)?;
        cfg.admin.require_auth();

        let exec = exec_kind_of(&token)?;
        let args: soroban_sdk::Vec<Val> = vec![
            &env,
            test_from.into_val(&env),
            test_to.into_val(&env),
            (-1_i128).into_val(&env),
        ];

        let outcome = env.try_invoke_contract::<(), soroban_sdk::Error>(
            &token,
            &symbol_short!("transfer"),
            args,
        );

        let (passed, err_code) = match outcome {
            // Vulnerable R-XLM-013 no-op: negative transfer silently returned Ok(())
            Ok(Ok(())) => (false, 0_u32),
            // Exact native SAC ContractError::NegativeAmountError = 8
            Err(Ok(contract_err))
                if contract_err
                    == soroban_sdk::Error::from_contract_error(SAC_NEGATIVE_AMOUNT_ERR) =>
            {
                (true, SAC_NEGATIVE_AMOUNT_ERR)
            }
            // Any other error (e.g. auth-before-amount trap or custom error code) => fail closed
            Err(Ok(contract_err)) => (false, contract_err.get_code()),
            // Host abort (e.g. missing Auth on custom token calling require_auth first) => fail closed
            _ => (false, u32::MAX),
        };

        let key = DataKey::Attestation(token);
        let att = Attestation {
            executable: exec,
            passed,
            observed_err_code: err_code,
            attested_ts: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&key, &att);
        bump_persistent(&env, &key);
        Ok(att)
    }

    /// Gate 1 (fallback signed-attestation path if off-chain dual-probe runner is used).
    pub fn record_attestation(
        env: Env,
        token: Address,
        expected_wasm_hash: Option<BytesN<32>>,
        observed_err_code: u32,
        passed: bool,
    ) -> Result<Attestation, TaronError> {
        let cfg = load_config(&env)?;
        cfg.admin.require_auth();

        let live_exec = exec_kind_of(&token)?;
        if let Some(expected) = expected_wasm_hash {
            match &live_exec {
                ExecKind::Wasm(live_hash) if live_hash == &expected => {}
                _ => return Err(TaronError::WasmHashMismatch),
            }
        }
        let verified_pass = passed && observed_err_code == SAC_NEGATIVE_AMOUNT_ERR;
        let att = Attestation {
            executable: live_exec,
            passed: verified_pass,
            observed_err_code,
            attested_ts: env.ledger().timestamp(),
        };
        let key = DataKey::Attestation(token);
        env.storage().persistent().set(&key, &att);
        bump_persistent(&env, &key);
        Ok(att)
    }

    /// Enforces Gate 1 immediately before callee invocation (address.rs:334-354).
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
            if att.observed_err_code == 0 {
                return Err(TaronError::NegativeTransferAccepted);
            }
            return Err(TaronError::ProbeInconclusive);
        }
        Ok(att)
    }

    /// Gate 2 keeper input: classic SDEX `/order_book` depth snapshot (off-chain Horizon watcher).
    /// Fails closed in `check_borrow` when missing or stale (`max_snapshot_age_s`).
    pub fn submit_depth_snapshot(
        env: Env,
        token: Address,
        bid_depth_quote: i128,
        ask_depth_quote: i128,
        spot_price_1e14: i128,
        observed_ts: u64,
    ) -> Result<(), TaronError> {
        let cfg = load_config(&env)?;
        cfg.keeper.require_auth();

        if bid_depth_quote < 0 || ask_depth_quote < 0 || spot_price_1e14 <= 0 {
            return Err(TaronError::MathOverflow);
        }
        let now = env.ledger().timestamp();
        if observed_ts > now {
            return Err(TaronError::SdexSnapshotStale);
        }

        let snap = DepthSnapshot {
            bid_depth_quote,
            ask_depth_quote,
            spot_price_1e14,
            observed_ts,
        };
        let key = DataKey::Snapshot(token);
        env.storage().persistent().set(&key, &snap);
        bump_persistent(&env, &key);
        Ok(())
    }

    /// Unified borrow gate: checks Gate 1 (live WASM hash + `#8` attestation) AND Gate 2
    /// (Reflector CEX/DEX freshness + onchain `mock_pool` reserve depth + SDEX snapshot
    /// freshness/depth/deviation + CAP-82 I256 checked LTV math).
    pub fn check_borrow(
        env: Env,
        _borrower: Address,
        collateral_token: Address,
        collateral_amount: i128,
        debt_amount_quote: i128,
    ) -> Result<BorrowDecision, TaronError> {
        if collateral_amount <= 0 || debt_amount_quote < 0 {
            return Err(TaronError::MathOverflow);
        }
        let cfg = load_config(&env)?;

        // Gate 1: token behavior & executable hash match
        let att = Self::assert_attested(env.clone(), collateral_token.clone())?;

        // Gate 2a: live SEP-40 Reflector CEX/DEX price + freshness
        let asset = ReflectorAsset::Other(cfg.oracle_asset_other.clone());
        let price_opt: Option<PriceData> = env.invoke_contract(
            &cfg.oracle,
            &Symbol::new(&env, "lastprice"),
            vec![&env, asset.into_val(&env)],
        );
        let price_data = price_opt.ok_or(TaronError::OracleMissingOrStale)?;
        let now = env.ledger().timestamp();
        if price_data.price <= 0
            || price_data.timestamp > now
            || now - price_data.timestamp > cfg.max_oracle_age_s
        {
            return Err(TaronError::OracleMissingOrStale);
        }

        // Gate 2b: trustless onchain Soroban pool reserve depth
        let (_res_a, res_b): (i128, i128) = env.invoke_contract(
            &cfg.pool,
            &Symbol::new(&env, "get_reserves"),
            vec![&env],
        );
        if res_b < cfg.min_pool_depth {
            return Err(TaronError::PoolDepthTooLow);
        }

        // Gate 2c: freshness-checked authorized classic SDEX `/order_book` snapshot
        let snap_key = DataKey::Snapshot(collateral_token);
        let snap: DepthSnapshot = env
            .storage()
            .persistent()
            .get(&snap_key)
            .ok_or(TaronError::SdexSnapshotMissing)?;
        bump_persistent(&env, &snap_key);
        if snap.observed_ts > now || now - snap.observed_ts > cfg.max_snapshot_age_s {
            return Err(TaronError::SdexSnapshotStale);
        }
        if snap.bid_depth_quote < cfg.min_sdex_depth {
            return Err(TaronError::SdexDepthTooLow);
        }

        // Gate 2d: price deviation vs Reflector (CAP-82 checked 256-bit math)
        let oracle_p = I256::from_i128(&env, price_data.price);
        let snap_p = I256::from_i128(&env, snap.spot_price_1e14);
        let diff = if snap.spot_price_1e14 >= price_data.price {
            snap_p.checked_sub(&oracle_p)
        } else {
            oracle_p.checked_sub(&snap_p)
        }
        .ok_or(TaronError::MathOverflow)?;
        let diff_bps = diff
            .checked_mul(&I256::from_i128(&env, BPS_DENOM))
            .ok_or(TaronError::MathOverflow)?;
        let max_allowed = oracle_p
            .checked_mul(&I256::from_i128(&env, cfg.max_deviation_bps as i128))
            .ok_or(TaronError::MathOverflow)?;
        if diff_bps > max_allowed {
            return Err(TaronError::PriceDeviationTooHigh);
        }

        // Gate 2e: collateral valuation & max LTV (CAP-82 checked I256)
        let col_val_256 = I256::from_i128(&env, collateral_amount)
            .checked_mul(&oracle_p)
            .ok_or(TaronError::MathOverflow)?
            .checked_div(&I256::from_i128(&env, ORACLE_SCALE))
            .ok_or(TaronError::MathOverflow)?;
        let collateral_value_quote = col_val_256.to_i128().ok_or(TaronError::MathOverflow)?;

        let max_debt_256 = col_val_256
            .checked_mul(&I256::from_i128(&env, cfg.max_ltv_bps as i128))
            .ok_or(TaronError::MathOverflow)?
            .checked_div(&I256::from_i128(&env, BPS_DENOM))
            .ok_or(TaronError::MathOverflow)?;
        let max_debt = max_debt_256.to_i128().ok_or(TaronError::MathOverflow)?;

        if debt_amount_quote > max_debt {
            return Err(TaronError::InsufficientCollateral);
        }

        Ok(BorrowDecision {
            approved: true,
            oracle_price_1e14: price_data.price,
            pool_reserve_quote: res_b,
            sdex_bid_depth: snap.bid_depth_quote,
            collateral_value_quote,
            executable: att.executable,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::{
        contract, contractimpl,
        testutils::{Address as _, Ledger},
        token::StellarAssetClient,
        Env,
    };

    #[contract]
    struct MockReflector;

    #[contractimpl]
    impl MockReflector {
        pub fn set_price(env: Env, price: i128, ts: u64) {
            env.storage().instance().set(&symbol_short!("p"), &(price, ts));
        }
        pub fn lastprice(env: Env, _asset: ReflectorAsset) -> Option<PriceData> {
            env.storage()
                .instance()
                .get::<_, (i128, u64)>(&symbol_short!("p"))
                .map(|(price, timestamp)| PriceData { price, timestamp })
        }
    }

    // Custom SEP-41 token that checks `from.require_auth()` BEFORE `amount < 0`
    // (verifies Phase 6b catch: probe fails closed with ProbeInconclusive #14!).
    #[contract]
    struct AuthFirstToken;

    #[contractimpl]
    impl AuthFirstToken {
        pub fn transfer(_env: Env, from: Address, _to: Address, amount: i128) {
            from.require_auth();
            if amount < 0 {
                _env.panic_with_error(soroban_sdk::Error::from_contract_error(8));
            }
        }
    }

    struct Setup {
        env: Env,
        admin: Address,
        _keeper: Address,
        borrower: Address,
        pool: Address,
        oracle: Address,
        gate: Address,
    }

    fn setup() -> Setup {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_800_000_000);

        let admin = Address::generate(&env);
        let keeper = Address::generate(&env);
        let borrower = Address::generate(&env);

        let oracle = env.register(MockReflector, ());
        let oracle_client = MockReflectorClient::new(&env, &oracle);
        oracle_client.set_price(&100_000_000_000_000, &1_800_000_000); // $1.00 at 1e14

        let tok_a = Address::generate(&env);
        let tok_b = Address::generate(&env);
        let pool = env.register(mock_pool::MockPool, ());
        mock_pool::MockPoolClient::new(&env, &pool).init(
            &admin,
            &tok_a,
            &tok_b,
            &100_000_0000000,
            &100_000_0000000,
        );

        let gate = env.register(TaronProto, ());
        TaronProtoClient::new(&env, &gate).init(&GateConfig {
            admin: admin.clone(),
            keeper: keeper.clone(),
            oracle: oracle.clone(),
            pool: pool.clone(),
            oracle_asset_other: Symbol::new(&env, "USDC"),
            max_oracle_age_s: 3600,
            max_snapshot_age_s: 300,
            min_pool_depth: 50_000_0000000,
            min_sdex_depth: 25_000_0000000,
            max_deviation_bps: 500,
            max_ltv_bps: 7500,
        });

        Setup {
            env,
            admin,
            _keeper: keeper,
            borrower,
            pool,
            oracle,
            gate,
        }
    }

    #[test]
    fn t1_native_sac_passes_gate1() {
        let s = setup();
        let sac = s.env.register_stellar_asset_contract_v2(s.admin.clone());
        let sac_addr = sac.address();
        let _ = StellarAssetClient::new(&s.env, &sac_addr);

        let client = TaronProtoClient::new(&s.env, &s.gate);
        let att = client.probe_and_attest(&sac_addr, &s.admin, &s.borrower);
        assert!(att.passed);
        assert_eq!(att.executable, ExecKind::StellarAsset);
        assert_eq!(att.observed_err_code, SAC_NEGATIVE_AMOUNT_ERR);
    }

    #[test]
    fn t2_yusdc_bad_vs_t3_patched_vs_t4_upgrade_mismatch() {
        let s = setup();
        let wasm_bad = s.env.deployer().upload_contract_wasm(
            soroban_sdk::Bytes::from_slice(
                &s.env,
                include_bytes!("../../../target/wasm32v1-none/release/yusdc_bad.wasm"),
            ),
        );
        let wasm_patched = s.env.deployer().upload_contract_wasm(
            soroban_sdk::Bytes::from_slice(
                &s.env,
                include_bytes!("../../../target/wasm32v1-none/release/yusdc_patched.wasm"),
            ),
        );
        let wasm_v2 = s.env.deployer().upload_contract_wasm(
            soroban_sdk::Bytes::from_slice(
                &s.env,
                include_bytes!("../../../target/wasm32v1-none/release/yusdc_patched_v2.wasm"),
            ),
        );

        let token = s
            .env
            .deployer()
            .with_address(s.admin.clone(), [1u8; 32])
            .deploy_contract(soroban_sdk::ContractExecutable::Wasm(wasm_bad), ());
        let tok_client = yusdc_fixture::YusdcFixtureClient::new(&s.env, &token);
        tok_client.init(&s.admin);

        let gate = TaronProtoClient::new(&s.env, &s.gate);

        // T2: bad no-op stores passed=false (NOT rolled back) & blocks assert_attested (#5)
        let bad_att = gate.probe_and_attest(&token, &s.admin, &s.borrower);
        assert!(!bad_att.passed);
        assert_eq!(bad_att.observed_err_code, 0);
        assert_eq!(
            gate.try_assert_attested(&token),
            Err(Ok(TaronError::NegativeTransferAccepted))
        );

        // T3: upgrade to patched -> probe passes and records new wasm hash
        tok_client.upgrade(&wasm_patched);
        let att = gate.probe_and_attest(&token, &s.admin, &s.borrower);
        assert!(att.passed);
        assert_eq!(att.executable, ExecKind::Wasm(wasm_patched.clone()));
        assert_eq!(gate.assert_attested(&token).executable, ExecKind::Wasm(wasm_patched));

        // T4: upgrade to v2 (different wasm hash) -> immediately reverts WasmHashMismatch (#4)
        tok_client.upgrade(&wasm_v2);
        assert_eq!(
            gate.try_assert_attested(&token),
            Err(Ok(TaronError::WasmHashMismatch))
        );
    }

    #[test]
    fn t5_healthy_t6_yieldblox_spike_t7_stale_t8_overflow() {
        let s = setup();
        let sac = s.env.register_stellar_asset_contract_v2(s.admin.clone()).address();
        let gate = TaronProtoClient::new(&s.env, &s.gate);
        gate.probe_and_attest(&sac, &s.admin, &s.borrower);

        // T5: healthy borrow passes
        gate.submit_depth_snapshot(
            &sac,
            &60_000_0000000,
            &60_000_0000000,
            &100_000_000_000_000, // $1.00
            &1_800_000_000,
        );
        let dec = gate.check_borrow(&s.borrower, &sac, &1_000_0000000, &500_0000000);
        assert!(dec.approved);
        assert_eq!(dec.collateral_value_quote, 1_000_0000000);

        // T6a: drained onchain pool reverts PoolDepthTooLow (#7)
        mock_pool::MockPoolClient::new(&s.env, &s.pool).set_reserves(&500_0000000, &500_0000000);
        assert_eq!(
            gate.try_check_borrow(&s.borrower, &sac, &1_000_0000000, &500_0000000),
            Err(Ok(TaronError::PoolDepthTooLow))
        );

        // Restore pool, test T6b: YieldBlox 100x thin-book SDEX spike reverts SdexDepthTooLow (#10)
        mock_pool::MockPoolClient::new(&s.env, &s.pool).set_reserves(&100_000_0000000, &100_000_0000000);
        gate.submit_depth_snapshot(
            &sac,
            &50_0000,              // $0.05 executable depth
            &50_0000,
            &10_000_000_000_000_000, // $100.00 (100x spike)
            &1_800_000_000,
        );
        assert_eq!(
            gate.try_check_borrow(&s.borrower, &sac, &1_000_0000000, &500_0000000),
            Err(Ok(TaronError::SdexDepthTooLow))
        );

        // Deep book but 100x price deviation -> reverts PriceDeviationTooHigh (#11)
        gate.submit_depth_snapshot(
            &sac,
            &60_000_0000000,
            &60_000_0000000,
            &10_000_000_000_000_000,
            &1_800_000_000,
        );
        assert_eq!(
            gate.try_check_borrow(&s.borrower, &sac, &1_000_0000000, &500_0000000),
            Err(Ok(TaronError::PriceDeviationTooHigh))
        );

        // T7: stale SDEX snapshot (10 min old > 5 min max) -> fails closed SdexSnapshotStale (#9)
        gate.submit_depth_snapshot(
            &sac,
            &60_000_0000000,
            &60_000_0000000,
            &100_000_000_000_000,
            &(1_800_000_000 - 600),
        );
        assert_eq!(
            gate.try_check_borrow(&s.borrower, &sac, &1_000_0000000, &500_0000000),
            Err(Ok(TaronError::SdexSnapshotStale))
        );

        // T8: i128::MIN rejected; i128::MAX at $2.00 overflows i128 -> MathOverflow (#12)
        MockReflectorClient::new(&s.env, &s.oracle).set_price(&200_000_000_000_000, &1_800_000_000);
        gate.submit_depth_snapshot(
            &sac,
            &60_000_0000000,
            &60_000_0000000,
            &200_000_000_000_000,
            &1_800_000_000,
        );
        assert_eq!(
            gate.try_check_borrow(&s.borrower, &sac, &i128::MIN, &1),
            Err(Ok(TaronError::MathOverflow))
        );
        assert_eq!(
            gate.try_check_borrow(&s.borrower, &sac, &i128::MAX, &1),
            Err(Ok(TaronError::MathOverflow))
        );
    }

    #[test]
    fn phase6b_auth_before_amount_fails_closed() {
        let s = setup();
        // Reset auths to ONLY the admin authorizing `probe_and_attest`, NOT `AuthFirstToken.transfer`.
        // Because `AuthFirstToken` calls `from.require_auth()` BEFORE checking `amount < 0`,
        // our probe catches the non-#8 host auth abort and fails closed with ProbeInconclusive (#14)!
        let tok = s.env.register(AuthFirstToken, ());
        s.env.set_auths(&[]);
        let gate = TaronProtoClient::new(&s.env, &s.gate);
        // Without auth mocking, admin auth fails first unless signed — test direct inner token error
        // behavior by keeping mock_auths scoped to probe_and_attest only via mock_auths.
        s.env.mock_auths(&[soroban_sdk::testutils::MockAuth {
            address: &s.admin,
            invoke: &soroban_sdk::testutils::MockAuthInvoke {
                contract: &s.gate,
                fn_name: "probe_and_attest",
                args: (tok.clone(), s.admin.clone(), s.borrower.clone()).into_val(&s.env),
                sub_invokes: &[],
            },
        }]);
        let att = gate.probe_and_attest(&tok, &s.admin, &s.borrower);
        assert!(!att.passed);
        assert_eq!(
            gate.try_assert_attested(&tok),
            Err(Ok(TaronError::ProbeInconclusive))
        );
    }
}
