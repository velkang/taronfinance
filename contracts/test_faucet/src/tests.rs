use crate::{FaucetError, TestFaucet, TestFaucetClient};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    Address, Env,
};
use yusdc_fixture::{YusdcFixture, YusdcFixtureClient};

const AMOUNT: i128 = 1_000_000_000; // 100 yUSDC
const DAY: u64 = 86_400;
const START: u64 = 1_797_692_200;

fn setup(stock: i128) -> (Env, YusdcFixtureClient<'static>, TestFaucetClient<'static>) {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(START);
    let token = YusdcFixtureClient::new(&env, &env.register(YusdcFixture, ()));
    token.init(&Address::generate(&env));
    let id = env.register(TestFaucet, (token.address.clone(), AMOUNT, DAY));
    token.mint(&id, &stock);
    let faucet = TestFaucetClient::new(&env, &id);
    (env, token, faucet)
}

#[test]
fn claim_pays_the_fixed_amount_from_stock() {
    let (env, token, faucet) = setup(AMOUNT * 3);
    let user = Address::generate(&env);
    assert_eq!(faucet.claim(&user), AMOUNT);
    assert_eq!(token.balance(&user), AMOUNT);
    assert_eq!(token.balance(&faucet.address), AMOUNT * 2);
}

#[test]
fn second_claim_waits_for_the_cooldown() {
    let (env, token, faucet) = setup(AMOUNT * 3);
    let user = Address::generate(&env);
    faucet.claim(&user);
    env.ledger().set_timestamp(START + DAY - 1);
    assert_eq!(
        faucet.try_claim(&user),
        Err(Ok(FaucetError::ClaimedRecently))
    );
    assert_eq!(token.balance(&user), AMOUNT);
    // Someone else is not affected.
    faucet.claim(&Address::generate(&env));
    env.ledger().set_timestamp(START + DAY);
    faucet.claim(&user);
    assert_eq!(token.balance(&user), AMOUNT * 2);
}

#[test]
fn empty_faucet_refuses_without_using_up_the_claim() {
    let (env, token, faucet) = setup(AMOUNT - 1);
    let user = Address::generate(&env);
    assert_eq!(faucet.try_claim(&user), Err(Ok(FaucetError::Empty)));
    token.mint(&faucet.address, &1);
    assert_eq!(faucet.claim(&user), AMOUNT);
}

#[test]
fn claim_needs_the_receivers_signature() {
    let (env, token, faucet) = setup(AMOUNT);
    env.set_auths(&[]);
    let user = Address::generate(&env);
    assert!(faucet.try_claim(&user).is_err());
    assert_eq!(token.balance(&user), 0);
}
