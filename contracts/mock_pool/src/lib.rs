#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, Address, Env};

const TTL_EXTEND_TO: u32 = 518_400; // ~30 days on testnet
const TTL_MIN_EXT: u32 = 17_280; // ~1 day
const TTL_MAX_EXT: u32 = 518_400; // ~30 days

#[contracttype]
#[derive(Clone)]
pub struct PoolState {
    pub admin: Address,
    pub token_a: Address,
    pub token_b: Address,
    pub reserve_a: i128,
    pub reserve_b: i128,
}

#[contracttype]
enum DataKey {
    State,
}

#[contract]
pub struct MockPool;

/// Minimal deterministic Soroban reserve fixture for Taron Finance (TaronFi) Phase 10 prototype testing.
/// NOT a real AMM or lending pool — exists solely to expose trustless cross-contract
/// reserve reads representing healthy vs drained onchain pool depth.
#[contractimpl]
impl MockPool {
    pub fn init(
        env: Env,
        admin: Address,
        token_a: Address,
        token_b: Address,
        reserve_a: i128,
        reserve_b: i128,
    ) {
        if env.storage().persistent().has(&DataKey::State) {
            panic!("already initialized");
        }
        let state = PoolState {
            admin,
            token_a,
            token_b,
            reserve_a,
            reserve_b,
        };
        env.storage().persistent().set(&DataKey::State, &state);
    }

    pub fn set_reserves(env: Env, reserve_a: i128, reserve_b: i128) {
        let mut state: PoolState = env
            .storage()
            .persistent()
            .get(&DataKey::State)
            .expect("not initialized");
        state.admin.require_auth();
        assert!(reserve_a >= 0 && reserve_b >= 0, "negative reserve");
        state.reserve_a = reserve_a;
        state.reserve_b = reserve_b;
        env.storage().persistent().set(&DataKey::State, &state);
    }

    pub fn get_reserves(env: Env) -> (i128, i128) {
        let state: PoolState = env
            .storage()
            .persistent()
            .get(&DataKey::State)
            .expect("not initialized");
        (state.reserve_a, state.reserve_b)
    }

    pub fn extend_ttls(env: Env) -> u32 {
        if env.storage().persistent().has(&DataKey::State) {
            env.storage().persistent().extend_ttl_with_limits(
                &DataKey::State,
                TTL_EXTEND_TO,
                TTL_MIN_EXT,
                TTL_MAX_EXT,
            );
            1
        } else {
            0
        }
    }
}
