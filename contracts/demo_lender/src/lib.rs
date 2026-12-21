#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short, token::TokenClient, vec, Address, Env,
    IntoVal, Symbol, Val,
};

const TTL_EXTEND_TO: u32 = 518_400; // ~30 days on testnet
const TTL_MIN_EXT: u32 = 17_280; // ~1 day
const TTL_MAX_EXT: u32 = 518_400; // ~30 days

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LenderConfig {
    pub admin: Address,
    pub guard: Address,
    pub collateral_token: Address,
    pub debt_token: Address,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Position {
    pub collateral_amount: i128,
    pub debt_amount: i128,
}

#[contracttype]
enum DataKey {
    Config,
    Position(Address),
}

fn bump(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl_with_limits(key, TTL_EXTEND_TO, TTL_MIN_EXT, TTL_MAX_EXT);
}

#[contract]
pub struct DemoLender;

/// Thin lending wrapper proving real atomic balance conservation with `TaronGuard`.
/// NOT a full lending protocol (no interest accrual, dynamic rates, or liquidations).
#[contractimpl]
impl DemoLender {
    pub fn init(
        env: Env,
        admin: Address,
        guard: Address,
        collateral_token: Address,
        debt_token: Address,
    ) {
        if env.storage().persistent().has(&DataKey::Config) {
            panic!("already initialized");
        }
        admin.require_auth();
        let cfg = LenderConfig {
            admin,
            guard,
            collateral_token,
            debt_token,
        };
        let key = DataKey::Config;
        env.storage().persistent().set(&key, &cfg);
        bump(&env, &key);
    }

    pub fn get_config(env: Env) -> LenderConfig {
        let key = DataKey::Config;
        let cfg: LenderConfig = env.storage().persistent().get(&key).expect("not initialized");
        bump(&env, &key);
        cfg
    }

    pub fn fund_liquidity(env: Env, from: Address, amount: i128) {
        from.require_auth();
        assert!(amount > 0, "amount must be positive");
        let cfg = Self::get_config(env.clone());
        let this = env.current_contract_address();
        TokenClient::new(&env, &cfg.debt_token).transfer(&from, &this, &amount);
    }

    /// Calls `TaronGuard::check_borrow` immediately before moving tokens.
    /// Any guard error aborts atomically — both token balances stay strictly unchanged.
    pub fn borrow(env: Env, borrower: Address, collateral_amount: i128, debt_amount: i128) -> Val {
        borrower.require_auth();
        let cfg = Self::get_config(env.clone());

        let decision: Val = env.invoke_contract(
            &cfg.guard,
            &Symbol::new(&env, "check_borrow"),
            vec![
                &env,
                borrower.clone().into_val(&env),
                cfg.collateral_token.clone().into_val(&env),
                collateral_amount.into_val(&env),
                debt_amount.into_val(&env),
            ],
        );

        let this = env.current_contract_address();
        TokenClient::new(&env, &cfg.collateral_token).transfer(
            &borrower,
            &this,
            &collateral_amount,
        );
        if debt_amount > 0 {
            TokenClient::new(&env, &cfg.debt_token).transfer(&this, &borrower, &debt_amount);
        }

        let pkey = DataKey::Position(borrower);
        let mut pos: Position = env
            .storage()
            .persistent()
            .get(&pkey)
            .unwrap_or(Position {
                collateral_amount: 0,
                debt_amount: 0,
            });
        pos.collateral_amount = pos
            .collateral_amount
            .checked_add(collateral_amount)
            .expect("collateral overflow");
        pos.debt_amount = pos
            .debt_amount
            .checked_add(debt_amount)
            .expect("debt overflow");
        env.storage().persistent().set(&pkey, &pos);
        bump(&env, &pkey);

        decision
    }

    pub fn repay(env: Env, borrower: Address, debt_amount: i128) -> Position {
        borrower.require_auth();
        assert!(debt_amount > 0, "debt_amount must be positive");
        let cfg = Self::get_config(env.clone());
        let pkey = DataKey::Position(borrower.clone());
        let mut pos: Position = env
            .storage()
            .persistent()
            .get(&pkey)
            .expect("no open position");
        assert!(debt_amount <= pos.debt_amount, "repay exceeds debt");

        let release = if debt_amount == pos.debt_amount {
            pos.collateral_amount
        } else {
            // Proportional integer collateral release (floor)
            (pos.collateral_amount
                .checked_mul(debt_amount)
                .expect("mul overflow"))
                / pos.debt_amount
        };

        let this = env.current_contract_address();
        TokenClient::new(&env, &cfg.debt_token).transfer(&borrower, &this, &debt_amount);
        if release > 0 {
            TokenClient::new(&env, &cfg.collateral_token).transfer(&this, &borrower, &release);
        }

        pos.debt_amount -= debt_amount;
        pos.collateral_amount -= release;
        if pos.debt_amount == 0 && pos.collateral_amount == 0 {
            env.storage().persistent().remove(&pkey);
        } else {
            env.storage().persistent().set(&pkey, &pos);
            bump(&env, &pkey);
        }
        let _ = symbol_short!("repay");
        pos
    }

    pub fn get_position(env: Env, borrower: Address) -> Option<Position> {
        let key = DataKey::Position(borrower);
        env.storage().persistent().get(&key)
    }

    pub fn extend_ttls(env: Env) -> u32 {
        if env.storage().persistent().has(&DataKey::Config) {
            bump(&env, &DataKey::Config);
            1
        } else {
            0
        }
    }
}
