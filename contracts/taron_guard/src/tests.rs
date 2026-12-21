use super::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    Bytes, Env,
};

#[contract]
struct MockOracle;

#[contractimpl]
impl MockOracle {
    pub fn set_price(env: Env, price: i128, ts: u64) {
        env.storage()
            .instance()
            .set(&symbol_short!("p"), &(price, ts));
    }
    pub fn lastprice(env: Env, _asset: ReflectorAsset) -> Option<PriceData> {
        env.storage()
            .instance()
            .get::<_, (i128, u64)>(&symbol_short!("p"))
            .map(|(price, timestamp)| PriceData { price, timestamp })
    }
}

#[contract]
struct WrongCodeToken;

#[contractimpl]
impl WrongCodeToken {
    pub fn transfer(env: Env, _from: Address, _to: Address, amount: i128) {
        if amount < 0 {
            env.panic_with_error(Error::from_contract_error(99));
        }
    }
    pub fn transfer_from(env: Env, _spender: Address, _from: Address, _to: Address, amount: i128) {
        if amount < 0 {
            env.panic_with_error(Error::from_contract_error(99));
        }
    }
    pub fn approve(
        env: Env,
        _from: Address,
        _spender: Address,
        amount: i128,
        _exp: u32,
    ) {
        if amount < 0 {
            env.panic_with_error(Error::from_contract_error(99));
        }
    }
}

struct EnvFixture {
    env: Env,
    admin: Address,
    k1: Address,
    k2: Address,
    k3: Address,
    borrower: Address,
    oracle1: Address,
    oracle2: Address,
    pool: Address,
    guard: Address,
}

fn setup(quorum_k: u32) -> EnvFixture {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_800_000_000);

    let admin = Address::generate(&env);
    let k1 = Address::generate(&env);
    let k2 = Address::generate(&env);
    let k3 = Address::generate(&env);
    let borrower = Address::generate(&env);

    let oracle1 = env.register(MockOracle, ());
    MockOracleClient::new(&env, &oracle1).set_price(&100_000_000_000_000, &1_800_000_000); // $1.00 @ 1e14
    let oracle2 = env.register(MockOracle, ());
    MockOracleClient::new(&env, &oracle2).set_price(&100_000_000, &1_800_000_000); // $1.00 @ 1e8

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

    let guard = env.register(TaronGuard, ());
    let keepers = vec![&env, k1.clone(), k2.clone(), k3.clone()];
    TaronGuardClient::new(&env, &guard).init(&GlobalConfig {
        admin: admin.clone(),
        pending_admin: None,
        paused: false,
        quorum_k,
        keepers,
        max_future_skew_s: DEFAULT_MAX_FUTURE_SKEW_S,
    });

    EnvFixture {
        env,
        admin,
        k1,
        k2,
        k3,
        borrower,
        oracle1,
        oracle2,
        pool,
        guard,
    }
}

fn default_asset_cfg(f: &EnvFixture, token: Address) -> AssetConfig {
    AssetConfig {
        token,
        enabled: true,
        paused: false,
        oracle_primary: f.oracle1.clone(),
        oracle_primary_asset: ReflectorAsset::Other(Symbol::new(&f.env, "USDC")),
        oracle_primary_decimals: 14,
        oracle_secondary: None,
        oracle_secondary_asset: ReflectorAsset::Other(Symbol::new(&f.env, "USDC")),
        oracle_secondary_decimals: 14,
        max_cross_oracle_bps: 300,
        pool: Some(f.pool.clone()),
        min_pool_depth: 50_000_0000000,
        max_oracle_age_s: 3600,
        max_snapshot_age_s: 300,
        min_sdex_depth: 25_000_0000000,
        max_deviation_bps: 500,
        max_ltv_bps: 7500,
    }
}

#[test]
fn ac1_sac_six_probe_attestation_passes() {
    let f = setup(1);
    let sac = f
        .env
        .register_stellar_asset_contract_v2(f.admin.clone())
        .address();
    let guard = TaronGuardClient::new(&f.env, &f.guard);
    let att = guard.probe_and_attest(&sac, &f.admin, &f.borrower);
    assert!(att.passed);
    assert_eq!(att.overall_status, ProbeStatus::Passed);
    assert_eq!(att.executable, ExecKind::StellarAsset);
    assert_eq!(att.checks.len(), 6);
    for c in att.checks.iter() {
        assert_eq!(c.status, ProbeStatus::Passed);
        assert_eq!(c.observed_err_code, 8);
    }
    assert_eq!(guard.assert_attested(&sac).executable, ExecKind::StellarAsset);
}

#[test]
fn ac2_ac3_yusdc_bad_patched_v2_upgrade_lockout() {
    let f = setup(1);
    let wasm_bad = f.env.deployer().upload_contract_wasm(Bytes::from_slice(
        &f.env,
        include_bytes!("../../../target/wasm32v1-none/release/yusdc_bad.wasm"),
    ));
    let wasm_patched = f.env.deployer().upload_contract_wasm(Bytes::from_slice(
        &f.env,
        include_bytes!("../../../target/wasm32v1-none/release/yusdc_patched.wasm"),
    ));
    let wasm_v2 = f.env.deployer().upload_contract_wasm(Bytes::from_slice(
        &f.env,
        include_bytes!("../../../target/wasm32v1-none/release/yusdc_patched_v2.wasm"),
    ));

    let token = f
        .env
        .deployer()
        .with_address(f.admin.clone(), [7u8; 32])
        .deploy_contract(soroban_sdk::ContractExecutable::Wasm(wasm_bad), ());
    let tok = yusdc_fixture::YusdcFixtureClient::new(&f.env, &token);
    tok.init(&f.admin);

    let guard = TaronGuardClient::new(&f.env, &f.guard);
    // AC-2: bad no-op persists passed=false (NOT rolled back!) & assert_attested reverts #5
    let bad_att = guard.probe_and_attest(&token, &f.admin, &f.borrower);
    assert!(!bad_att.passed);
    assert_eq!(bad_att.overall_status, ProbeStatus::NegativeAmountAccepted);
    assert_eq!(
        guard.try_assert_attested(&token),
        Err(Ok(TaronError::NegativeTransferAccepted))
    );

    // AC-3: upgrade to patched -> re-attest passes (6/6 #8)
    tok.upgrade(&wasm_patched);
    let ok_att = guard.probe_and_attest(&token, &f.admin, &f.borrower);
    assert!(ok_att.passed);
    assert_eq!(ok_att.executable, ExecKind::Wasm(wasm_patched.clone()));
    assert_eq!(
        guard.assert_attested(&token).executable,
        ExecKind::Wasm(wasm_patched)
    );

    // AC-3: upgrade to v2 (distinct hash) -> immediately reverts WasmHashMismatch (#4)
    tok.upgrade(&wasm_v2);
    assert_eq!(
        guard.try_assert_attested(&token),
        Err(Ok(TaronError::WasmHashMismatch))
    );
}

#[test]
fn ac4_auth_first_and_wrong_code_fail_closed() {
    let f = setup(1);
    let guard = TaronGuardClient::new(&f.env, &f.guard);

    // Wrong error code (#99 instead of #8) -> WrongErrorCode (#21)
    let wrong = f.env.register(WrongCodeToken, ());
    let att_w = guard.probe_and_attest(&wrong, &f.admin, &f.borrower);
    assert!(!att_w.passed);
    assert_eq!(att_w.overall_status, ProbeStatus::WrongErrorCode);
    assert_eq!(
        guard.try_assert_attested(&wrong),
        Err(Ok(TaronError::WrongErrorCode))
    );

    // Auth-first fixture with auth scoped ONLY to admin calling probe_and_attest -> #14
    let af = f.env.register(auth_first_fixture::AuthFirstFixture, ());
    f.env.mock_auths(&[MockAuth {
        address: &f.admin,
        invoke: &MockAuthInvoke {
            contract: &f.guard,
            fn_name: "probe_and_attest",
            args: (af.clone(), f.admin.clone(), f.borrower.clone()).into_val(&f.env),
            sub_invokes: &[],
        },
    }]);
    let att_af = guard.probe_and_attest(&af, &f.admin, &f.borrower);
    assert!(!att_af.passed);
    assert_eq!(
        att_af.overall_status,
        ProbeStatus::AuthBeforeAmountOrHostError
    );
    assert_eq!(
        guard.try_assert_attested(&af),
        Err(Ok(TaronError::ProbeInconclusive))
    );
}

#[test]
fn ac5_ac6_quorum_min_depth_median_spot_and_future_skew() {
    let f = setup(2); // 2-of-3 quorum
    let sac = f
        .env
        .register_stellar_asset_contract_v2(f.admin.clone())
        .address();
    let guard = TaronGuardClient::new(&f.env, &f.guard);
    guard.upsert_asset(&default_asset_cfg(&f, sac.clone()));
    guard.probe_and_attest(&sac, &f.admin, &f.borrower);

    // 0 snapshots -> #8
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &1_000_0000000, &500_0000000),
        Err(Ok(TaronError::SdexSnapshotMissing))
    );

    // AC-6: +16s future skew reverts #9; +10s succeeds
    assert_eq!(
        guard.try_submit_depth_snapshot(
            &f.k1,
            &sac,
            &60_000_0000000,
            &60_000_0000000,
            &100_000_000_000_000,
            &50,
            &1_800_000_016
        ),
        Err(Ok(TaronError::SdexSnapshotStale))
    );
    guard.submit_depth_snapshot(
        &f.k1,
        &sac,
        &60_000_0000000,
        &60_000_0000000,
        &100_000_000_000_000,
        &50,
        &1_800_000_010,
    );

    // Only 1 fresh snapshot with k=2 -> #18 QuorumNotMet
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &1_000_0000000, &500_0000000),
        Err(Ok(TaronError::QuorumNotMet))
    );

    // k2 honest + k3 rogue (huge spoofed depth + 100x fake spot) -> MIN depth=60k, median=$1.00!
    guard.submit_depth_snapshot(
        &f.k2,
        &sac,
        &65_000_0000000,
        &65_000_0000000,
        &100_500_000_000_000,
        &50,
        &1_800_000_000,
    );
    guard.submit_depth_snapshot(
        &f.k3,
        &sac,
        &999_999_0000000,
        &999_999_0000000,
        &10_000_000_000_000_000,
        &10,
        &1_800_000_000,
    );
    let dec = guard.check_borrow(&f.borrower, &sac, &1_000_0000000, &500_0000000);
    assert!(dec.approved);
    assert_eq!(dec.valid_keepers, 3);
    assert_eq!(dec.sdex_min_bid_depth, 60_000_0000000);
    assert_eq!(dec.sdex_median_spot_1e14, 100_500_000_000_000);

    // 1 rogue + 1 honest (k1 goes stale) -> median=$50.50 triggers #11 PriceDeviationTooHigh!
    guard.submit_depth_snapshot(
        &f.k1,
        &sac,
        &60_000_0000000,
        &60_000_0000000,
        &100_000_000_000_000,
        &50,
        &(1_800_000_000 - 600),
    );
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &1_000_0000000, &500_0000000),
        Err(Ok(TaronError::PriceDeviationTooHigh))
    );

    // All stale -> #9 SdexSnapshotStale
    guard.submit_depth_snapshot(
        &f.k2,
        &sac,
        &60_000_0000000,
        &60_000_0000000,
        &100_000_000_000_000,
        &50,
        &(1_800_000_000 - 600),
    );
    guard.submit_depth_snapshot(
        &f.k3,
        &sac,
        &60_000_0000000,
        &60_000_0000000,
        &100_000_000_000_000,
        &50,
        &(1_800_000_000 - 600),
    );
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &1_000_0000000, &500_0000000),
        Err(Ok(TaronError::SdexSnapshotStale))
    );
}

#[test]
fn ac7_secondary_oracle_pool_depth_and_cap82_math() {
    let f = setup(1);
    let sac = f
        .env
        .register_stellar_asset_contract_v2(f.admin.clone())
        .address();
    let guard = TaronGuardClient::new(&f.env, &f.guard);
    let mut cfg = default_asset_cfg(&f, sac.clone());
    cfg.oracle_secondary = Some(f.oracle2.clone());
    cfg.oracle_secondary_asset = ReflectorAsset::Other(Symbol::new(&f.env, "USDC"));
    cfg.oracle_secondary_decimals = 8;
    guard.upsert_asset(&cfg);
    guard.probe_and_attest(&sac, &f.admin, &f.borrower);
    guard.submit_depth_snapshot(
        &f.k1,
        &sac,
        &60_000_0000000,
        &60_000_0000000,
        &100_000_000_000_000,
        &50,
        &1_800_000_000,
    );

    // Healthy with 8-dec secondary normalized to 1e14
    let ok = guard.check_borrow(&f.borrower, &sac, &1_000_0000000, &500_0000000);
    assert_eq!(ok.secondary_oracle_price_1e14, Some(100_000_000_000_000));

    // Secondary deviates 10% (>3%) -> #20
    MockOracleClient::new(&f.env, &f.oracle2).set_price(&110_000_000, &1_800_000_000);
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &1_000_0000000, &500_0000000),
        Err(Ok(TaronError::SecondaryOracleDeviation))
    );
    MockOracleClient::new(&f.env, &f.oracle2).set_price(&100_000_000, &1_800_000_000);

    // Pool drained -> #7
    mock_pool::MockPoolClient::new(&f.env, &f.pool).set_reserves(&1_000_0000000, &1_000_0000000);
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &1_000_0000000, &500_0000000),
        Err(Ok(TaronError::PoolDepthTooLow))
    );
    mock_pool::MockPoolClient::new(&f.env, &f.pool).set_reserves(&100_000_0000000, &100_000_0000000);

    // Excess debt (>75% LTV) -> #13
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &1_000_0000000, &800_0000000),
        Err(Ok(TaronError::InsufficientCollateral))
    );

    // Invalid amount (<=0) -> #24
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &0, &1),
        Err(Ok(TaronError::InvalidAmount))
    );
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &i128::MIN, &1),
        Err(Ok(TaronError::InvalidAmount))
    );

    // i128::MAX at $2.00 -> MathOverflow (#12)
    MockOracleClient::new(&f.env, &f.oracle1).set_price(&200_000_000_000_000, &1_800_000_000);
    MockOracleClient::new(&f.env, &f.oracle2).set_price(&200_000_000, &1_800_000_000);
    guard.submit_depth_snapshot(
        &f.k1,
        &sac,
        &60_000_0000000,
        &60_000_0000000,
        &200_000_000_000_000,
        &50,
        &1_800_000_000,
    );
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &i128::MAX, &1),
        Err(Ok(TaronError::MathOverflow))
    );
}

#[test]
fn ac8_pause_two_step_admin_and_extend_ttls() {
    let f = setup(1);
    let sac = f
        .env
        .register_stellar_asset_contract_v2(f.admin.clone())
        .address();
    let guard = TaronGuardClient::new(&f.env, &f.guard);
    guard.upsert_asset(&default_asset_cfg(&f, sac.clone()));
    guard.probe_and_attest(&sac, &f.admin, &f.borrower);
    guard.submit_depth_snapshot(
        &f.k1,
        &sac,
        &60_000_0000000,
        &60_000_0000000,
        &100_000_000_000_000,
        &50,
        &1_800_000_000,
    );

    guard.set_global_pause(&true);
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &100_0000000, &50_0000000),
        Err(Ok(TaronError::GlobalPaused))
    );
    guard.set_global_pause(&false);

    guard.set_asset_pause(&sac, &true);
    assert_eq!(
        guard.try_check_borrow(&f.borrower, &sac, &100_0000000, &50_0000000),
        Err(Ok(TaronError::AssetPaused))
    );
    guard.set_asset_pause(&sac, &false);

    // NoPendingAdmin (#22)
    assert_eq!(guard.try_accept_admin(), Err(Ok(TaronError::NoPendingAdmin)));

    let new_admin = Address::generate(&f.env);
    guard.propose_admin(&new_admin);
    guard.accept_admin();
    assert_eq!(guard.get_global_config().admin, new_admin);

    // GlobalConfig + AssetList + AssetConfig + Attestation + 1 KeeperSnapshot = 5 keys
    assert_eq!(guard.extend_ttls(), 5);
}

#[test]
fn ac9_demo_lender_atomic_balance_conservation() {
    let f = setup(1);
    let col_sac = f
        .env
        .register_stellar_asset_contract_v2(f.admin.clone())
        .address();
    let debt_sac = f
        .env
        .register_stellar_asset_contract_v2(f.admin.clone())
        .address();
    StellarAssetClient::new(&f.env, &col_sac).mint(&f.borrower, &2_000_0000000);
    StellarAssetClient::new(&f.env, &debt_sac).mint(&f.admin, &5_000_0000000);

    let guard = TaronGuardClient::new(&f.env, &f.guard);
    guard.upsert_asset(&default_asset_cfg(&f, col_sac.clone()));
    guard.probe_and_attest(&col_sac, &f.admin, &f.borrower);
    guard.submit_depth_snapshot(
        &f.k1,
        &col_sac,
        &60_000_0000000,
        &60_000_0000000,
        &100_000_000_000_000,
        &50,
        &1_800_000_000,
    );

    let lender_addr = f.env.register(demo_lender::DemoLender, ());
    let lender = demo_lender::DemoLenderClient::new(&f.env, &lender_addr);
    lender.init(&f.admin, &f.guard, &col_sac, &debt_sac);
    lender.fund_liquidity(&f.admin, &5_000_0000000);

    let col_tok = TokenClient::new(&f.env, &col_sac);
    let debt_tok = TokenClient::new(&f.env, &debt_sac);

    // Trigger thin-book revert -> BOTH balances MUST remain strictly unchanged
    guard.submit_depth_snapshot(
        &f.k1,
        &col_sac,
        &50_0000,
        &50_0000,
        &10_000_000_000_000_000,
        &50,
        &1_800_000_000,
    );
    assert!(lender
        .try_borrow(&f.borrower, &1_000_0000000, &500_0000000)
        .is_err());
    assert_eq!(col_tok.balance(&f.borrower), 2_000_0000000);
    assert_eq!(debt_tok.balance(&f.borrower), 0);
    assert_eq!(lender.get_position(&f.borrower), None);

    // Restore healthy snapshot -> borrow succeeds and moves exact balances
    guard.submit_depth_snapshot(
        &f.k1,
        &col_sac,
        &60_000_0000000,
        &60_000_0000000,
        &100_000_000_000_000,
        &50,
        &1_800_000_000,
    );
    lender.borrow(&f.borrower, &1_000_0000000, &500_0000000);
    assert_eq!(col_tok.balance(&f.borrower), 1_000_0000000);
    assert_eq!(debt_tok.balance(&f.borrower), 500_0000000);
    assert_eq!(
        lender.get_position(&f.borrower).unwrap().debt_amount,
        500_0000000
    );

    // Full repay returns debt & releases all collateral
    lender.repay(&f.borrower, &500_0000000);
    assert_eq!(col_tok.balance(&f.borrower), 2_000_0000000);
    assert_eq!(debt_tok.balance(&f.borrower), 0);
    assert_eq!(lender.get_position(&f.borrower), None);
}
