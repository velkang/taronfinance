#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token::TokenClient, Address, Env,
};

#[cfg(test)]
mod tests;

/// Codes start at 101 so they never collide with TaronError (1-24).
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum FaucetError {
    ClaimedRecently = 101,
    Empty = 102,
}

#[contracttype]
enum DataKey {
    Token,
    Amount,
    Cooldown,
    LastClaim(Address),
}

#[contract]
pub struct TestFaucet;

const TTL_EXTEND_TO: u32 = 518_400; // ~30 days on testnet
const TTL_MIN_EXT: u32 = 17_280; // ~1 day

/// Gives out a fixed amount of a demo token, once per address per cooldown.
/// TESTNET ONLY. Pays from its own balance, so it never holds minting rights.
#[contractimpl]
impl TestFaucet {
    pub fn __constructor(env: Env, token: Address, amount: i128, cooldown_s: u64) {
        assert!(amount > 0, "amount must be positive");
        let store = env.storage().instance();
        store.set(&DataKey::Token, &token);
        store.set(&DataKey::Amount, &amount);
        store.set(&DataKey::Cooldown, &cooldown_s);
    }

    /// Sends the fixed amount to `to`, who must sign. Returns the amount sent.
    pub fn claim(env: Env, to: Address) -> Result<i128, FaucetError> {
        to.require_auth();
        let store = env.storage().instance();
        let token: Address = store.get(&DataKey::Token).expect("not initialized");
        let amount: i128 = store.get(&DataKey::Amount).expect("not initialized");
        let cooldown: u64 = store.get(&DataKey::Cooldown).expect("not initialized");

        let now = env.ledger().timestamp();
        let key = DataKey::LastClaim(to.clone());
        let last: Option<u64> = env.storage().persistent().get(&key);
        if last.is_some_and(|t| now.saturating_sub(t) < cooldown) {
            return Err(FaucetError::ClaimedRecently);
        }

        let this = env.current_contract_address();
        let client = TokenClient::new(&env, &token);
        if client.balance(&this) < amount {
            return Err(FaucetError::Empty);
        }

        env.storage().persistent().set(&key, &now);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_MIN_EXT, TTL_EXTEND_TO);
        store.extend_ttl(TTL_MIN_EXT, TTL_EXTEND_TO);
        client.transfer(&this, &to, &amount);
        Ok(amount)
    }
}
