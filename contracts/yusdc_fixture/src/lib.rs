#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, Address, BytesN, Env, Error, String};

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
pub struct YusdcFixture;

/// Minimal SEP-41-like token fixture for Taron Finance (TaronFi) Phase 10 prototype testing.
///
/// Build variants:
/// - `--features bad`: faithful R-XLM-013 negative-transfer no-op (silently returns `()`).
/// - `--features patched` (default): enforces SAC Error(Contract, #8) (`NegativeAmountError`).
/// - `--features v2`: same logic as `patched` with one inert metadata value changed (distinct WASM hash).
#[contractimpl]
impl YusdcFixture {
    pub fn init(env: Env, admin: Address) {
        if env.storage().persistent().has(&DataKey::Admin) {
            panic_with_code(&env, 1);
        }
        env.storage().persistent().set(&DataKey::Admin, &admin);
    }

    pub fn decimals(_env: Env) -> u32 {
        7
    }

    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "yUSDC")
    }

    pub fn extend_ttls(env: Env) -> u32 {
        let mut count = 0u32;
        if env.storage().persistent().has(&DataKey::Admin) {
            bump(&env, &DataKey::Admin);
            count += 1;
        }
        count
    }

    pub fn version(_env: Env) -> u32 {
        #[cfg(feature = "v2")]
        {
            2
        }
        #[cfg(not(feature = "v2"))]
        {
            1
        }
    }

    pub fn mint(env: Env, to: Address, amount: i128) {
        let admin: Address = env
            .storage()
            .persistent()
            .get(&DataKey::Admin)
            .expect("not initialized");
        admin.require_auth();
        if amount < 0 {
            panic_with_code(&env, 8);
        }
        let bal = Self::balance(env.clone(), to.clone());
        let next = bal.checked_add(amount).expect("overflow");
        env.storage().persistent().set(&DataKey::Balance(to), &next);
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Balance(id))
            .unwrap_or(0)
    }

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        #[cfg(feature = "bad")]
        {
            // Faithful R-XLM-013 bug: negative amount silently no-ops and returns Ok(()).
            if amount < 0 {
                return;
            }
        }
        #[cfg(not(feature = "bad"))]
        {
            // Matches native SAC rs-soroban-env order: check negative BEFORE require_auth().
            if amount < 0 {
                panic_with_code(&env, 8);
            }
        }

        from.require_auth();

        let from_bal = Self::balance(env.clone(), from.clone());
        let to_bal = Self::balance(env.clone(), to.clone());
        if from_bal < amount {
            panic_with_code(&env, 10);
        }
        let next_from = from_bal.checked_sub(amount).expect("underflow");
        let next_to = to_bal.checked_add(amount).expect("overflow");
        env.storage()
            .persistent()
            .set(&DataKey::Balance(from), &next_from);
        env.storage()
            .persistent()
            .set(&DataKey::Balance(to), &next_to);
    }

    pub fn transfer_from(_env: Env, spender: Address, from: Address, to: Address, amount: i128) {
        #[cfg(feature = "bad")]
        {
            if amount < 0 {
                return;
            }
        }
        #[cfg(not(feature = "bad"))]
        {
            if amount < 0 {
                panic_with_code(&_env, 8);
            }
        }
        spender.require_auth();
        let _ = (from, to);
    }

    pub fn approve(
        _env: Env,
        from: Address,
        _spender: Address,
        amount: i128,
        _expiration_ledger: u32,
    ) {
        #[cfg(feature = "bad")]
        {
            if amount < 0 {
                return;
            }
        }
        #[cfg(not(feature = "bad"))]
        {
            if amount < 0 {
                panic_with_code(&_env, 8);
            }
        }
        from.require_auth();
    }

    pub fn upgrade(env: Env, new_wasm_hash: BytesN<32>) {
        let admin: Address = env
            .storage()
            .persistent()
            .get(&DataKey::Admin)
            .expect("not initialized");
        admin.require_auth();
        env.deployer()
            .update_current_contract(soroban_sdk::ContractExecutable::Wasm(new_wasm_hash));
    }
}

fn panic_with_code(env: &Env, code: u32) -> ! {
    env.panic_with_error(Error::from_contract_error(code));
}
