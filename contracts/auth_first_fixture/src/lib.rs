#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, Address, Env, Error, String};

const TTL_EXTEND_TO: u32 = 518_400; // ~30 days on testnet
const TTL_MIN_EXT: u32 = 17_280; // ~1 day
const TTL_MAX_EXT: u32 = 518_400; // ~30 days

#[contracttype]
enum DataKey {
    Admin,
    Balance(Address),
}

fn bump(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl_with_limits(key, TTL_EXTEND_TO, TTL_MIN_EXT, TTL_MAX_EXT);
}

#[contract]
pub struct AuthFirstFixture;

/// Standalone SEP-41-like token fixture calling `require_auth()` BEFORE checking `amount < 0`.
/// Used in Taron Finance Scenario 2 to prove Gate 1 fails closed with `ProbeInconclusive (#14)`
/// instead of silently passing tokens whose auth order masks negative-amount behavior.
#[contractimpl]
impl AuthFirstFixture {
    pub fn init(env: Env, admin: Address) {
        if env.storage().persistent().has(&DataKey::Admin) {
            env.panic_with_error(Error::from_contract_error(1));
        }
        env.storage().persistent().set(&DataKey::Admin, &admin);
        bump(&env, &DataKey::Admin);
    }

    pub fn decimals(_env: Env) -> u32 {
        7
    }

    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "afUSDC")
    }

    pub fn mint(env: Env, to: Address, amount: i128) {
        let admin: Address = env
            .storage()
            .persistent()
            .get(&DataKey::Admin)
            .expect("not initialized");
        admin.require_auth();
        if amount < 0 {
            env.panic_with_error(Error::from_contract_error(8));
        }
        let bal = Self::balance(env.clone(), to.clone());
        let next = bal.checked_add(amount).expect("overflow");
        let key = DataKey::Balance(to);
        env.storage().persistent().set(&key, &next);
        bump(&env, &key);
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Balance(id))
            .unwrap_or(0)
    }

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        // Deliberately checks auth BEFORE amount < 0 (masks negative-amount probe!).
        from.require_auth();
        if amount < 0 {
            env.panic_with_error(Error::from_contract_error(8));
        }
        let from_bal = Self::balance(env.clone(), from.clone());
        let to_bal = Self::balance(env.clone(), to.clone());
        if from_bal < amount {
            env.panic_with_error(Error::from_contract_error(10));
        }
        let fk = DataKey::Balance(from);
        let tk = DataKey::Balance(to);
        env.storage().persistent().set(&fk, &(from_bal - amount));
        env.storage().persistent().set(&tk, &(to_bal + amount));
        bump(&env, &fk);
        bump(&env, &tk);
    }

    pub fn transfer_from(env: Env, spender: Address, _from: Address, _to: Address, amount: i128) {
        spender.require_auth();
        if amount < 0 {
            env.panic_with_error(Error::from_contract_error(8));
        }
    }

    pub fn approve(
        env: Env,
        from: Address,
        _spender: Address,
        amount: i128,
        _expiration_ledger: u32,
    ) {
        from.require_auth();
        if amount < 0 {
            env.panic_with_error(Error::from_contract_error(8));
        }
    }

    pub fn extend_ttls(env: Env) -> u32 {
        if env.storage().persistent().has(&DataKey::Admin) {
            bump(&env, &DataKey::Admin);
            1
        } else {
            0
        }
    }
}
