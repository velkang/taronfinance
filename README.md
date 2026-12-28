# TaronFi

**Fake prices shouldn't unlock real loans.** TaronFi (Taron Finance) is a safety check for crypto lending apps on Stellar. It checks a token right before a loan. If a check fails, no money moves.

**[Try the live site](https://taronfi.velkan.xyz)**. You don't need a wallet to look around.

*Test network only. No real money. Not audited. Built for Stellar Hacks: Full Orbit.*

## The problem

Crypto lending apps work like pawn shops: you hand over one token (the collateral) and borrow another. If the app is fooled about what your token is worth, you can walk off with far more than you left.

That happened on Stellar in February 2026. Someone pushed the price of a barely traded token from about $1.06 to about $107, then borrowed roughly $10 million against it from a lending pool called YieldBlox ([BlockSec's report](https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain)).

## What TaronFi checks

1. **Can we trust the token?** TaronFi tests that the token's code rejects invalid transfers. If the code changes later, loans stop until it's checked again.
2. **Could you really sell it?** TaronFi compares the price with another source and checks that there are enough real buyers. If the price data is too old, loans wait.

Lending apps add TaronFi to their loan process, so borrowers and depositors don't have to do anything extra.

## What works today

- The checks and a small demo lending app run on Stellar's test network. No real lending app uses TaronFi yet.
- The home page has simulations of an attack and a loan. The safety check page shows live test network results. Anyone with a test wallet can get free demo tokens and take a loan on the [Try it](https://taronfi.velkan.xyz/integrate) page.
- The demo token, yUSDC, is ours, and we make up its buyer numbers every two minutes so test loans keep working. XLM uses the real test network order book.
- Our contract tests replay a 100× price jump like the YieldBlox one, and the loan is refused. We haven't run that case as a test network transaction.
- The data on real buyers comes from three off-chain reporters, and at least two must report. We run all three for this demo, so you're trusting us for now.

To check it yourself without a wallet or Rust, install Node.js 22.18 or newer and [pnpm](https://pnpm.io), then run:

```bash
pnpm install && pnpm run demo
```

---

## Technical Overview

`TaronGuard` is a Soroban contract that a lender calls inside its borrow function. If either gate fails, the whole transaction reverts. The gates target two verified 2026 Stellar incidents:

| Incident | What failed | Reported size |
| --- | --- | --- |
| **YieldBlox** (`R-XLM-001`), a lending pool | A manipulated price in a nearly empty market | `~$10M–$10.97M` |
| **Ultra/Aquarius** (`R-XLM-013`), an exchange | A token that reported success on negative transfers, combined with missing input checks in the exchange | `~$119.6K` |

1. **Gate 1 — Negative-Transfer Parity & Live Upgrade Lock (`CAP-85`):** Runs 6 onchain probes (`transfer`, `transfer_from`, `approve` × `-1`, `i128::MIN`) against the token contract, persists forensic evidence (`Ok(att)`) even on failure (no rollback), and checks live `Address::executable()` immediately before borrow use so any 1-line WASM upgrade instantly reverts **`#4 WasmHashMismatch`**.
2. **Gate 2 — Exit-Market Depth & Cross-Checks:** Combines live **Reflector CEX/DEX SEP-40** prices (`1e14`), optional secondary SEP-40 cross-oracle checks (`#20`), optional onchain Soroban pool reserves (`#7`), and **`k-of-n` (`2-of-3` demo) keeper snapshots** of classic Horizon `/order_book` `±2%` depth using **`MIN` bid depth**, **median spot**, and a **`15 s` future-skew guard** (`#9`).

> **Scope Note:** The combined `~$10.12M–$11.09M` figure used in this repo covers `R-XLM-001` + `R-XLM-013`. **`R-XLM-012` (CometDEX `$717.5K`) is excluded** because it is an AMM math bug outside TaronFi's two gates. Not a Blend fork, not an audit certificate.

**Live API:** [`/api/status`](https://taronfi.velkan.xyz/api/status) · [`/api/orderbook`](https://taronfi.velkan.xyz/api/orderbook) · [`/api/scenarios`](https://taronfi.velkan.xyz/api/scenarios)

---

## Live Testnet Proof Archive (Protocol 30)

All contracts deployed and verified on **Stellar Testnet** (`2026-12-19`, `soroban-sdk = "=30.1.0"`, `stellar-cli 30.1.0`).

| Contract             | Testnet ID                                                                                                                                                              | Notes                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **`TaronGuard`**     | [`CCDKX5SMGN347IMAH3AZJ3GNWKRDGPM72XS462HE5ZK62SBCXE4RNXHS`](https://stellar.expert/explorer/testnet/contract/CCDKX5SMGN347IMAH3AZJ3GNWKRDGPM72XS462HE5ZK62SBCXE4RNXHS) | `24,402 B` · `2-of-3` keeper quorum · `CAP-78` TTL · `CAP-82` `I256` math |
| **`DemoLender`**     | [`CBHGAHEES4SEMFHGNAWPY4UYGCQ552DVOROMOEJ7K2M5HNXZ2UBSDDYB`](https://stellar.expert/explorer/testnet/contract/CBHGAHEES4SEMFHGNAWPY4UYGCQ552DVOROMOEJ7K2M5HNXZ2UBSDDYB) | `6,451 B` · Thin borrow/repay wrapper · funded with `500 XLM`             |
| `yusdc_fixture`      | [`CAVJIJZOZ6BKFXUS5D6KZ4L26VG7DQFAR3ZLSZ4NUWKPKPO6WLOOY3RQ`](https://stellar.expert/explorer/testnet/contract/CAVJIJZOZ6BKFXUS5D6KZ4L26VG7DQFAR3ZLSZ4NUWKPKPO6WLOOY3RQ) | Upgrades `bad` → `patched` → `v2` (distinct WASM hashes below)            |
| `auth_first_fixture` | [`CDCKX7BSNQRZTEOBTLLFXK3S3DSSJYK5PTG7DGF5JZB2XY4YTOYEVLMC`](https://stellar.expert/explorer/testnet/contract/CDCKX7BSNQRZTEOBTLLFXK3S3DSSJYK5PTG7DGF5JZB2XY4YTOYEVLMC) | Calls `require_auth()` before checking `amount < 0` → `#14`               |
| `mock_pool`          | [`CAE3BC4LDR7VABQAGDXWK23AOLALSTGZQAGEIQTHQ3CZB5LCNHU4DOLR`](https://stellar.expert/explorer/testnet/contract/CAE3BC4LDR7VABQAGDXWK23AOLALSTGZQAGEIQTHQ3CZB5LCNHU4DOLR) | Optional Soroban reserve-depth fixture (`CAP-78` TTL)                     |
| `test_faucet`        | [`CCR62GN4MHDWDPLA5K76VNFYOXDC23M2XV7RYKGW6UBSFKAQTMPERDOZ`](https://stellar.expert/explorer/testnet/contract/CCR62GN4MHDWDPLA5K76VNFYOXDC23M2XV7RYKGW6UBSFKAQTMPERDOZ) | Added `2026-12-28` · `100` yUSDC per address per day                      |
| Circle `USDC` SAC    | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) | Canonical Gate 1 SAC baseline (NOT Blend `USDC`)                          |
| Native `XLM` SAC     | [`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) | Scenario 3 collateral & `DemoLender` debt token                           |
| Reflector CEX/DEX    | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) | SEP-40 primary oracle, `decimals() = 14` (NOT expiring DEX)               |

### Verified Scenario Transaction Hashes (`stellar.expert`)

| Scenario                             | Outcome                                            | Testnet Tx Hash                                                                                                                                                                                                                                                 |
| ------------------------------------ | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 — Circle `USDC` SAC Baseline**   | `StellarAsset`, `6/6` `#8 PASS`                    | [`facf16c0…b5b8`](https://stellar.expert/explorer/testnet/tx/facf16c08f1b3d5e603a5af8553c5b14eda3f3cdc2a19a0f542fe1536a11b5b8)                                                                                                                                  |
| **2a — `yusdc_bad` No-Op**           | Persists `passed: false` (`Ok(att)`), reverts `#5` | [`0feda4ab…75bb`](https://stellar.expert/explorer/testnet/tx/0feda4ab9181f861d4dad4405c898a52c78bd6ae42006fcbfbfcfcd96e4975bb)                                                                                                                                  |
| **2b — Upgrade → `patched` & Pass**  | Upgrade + `6/6` `#8 PASS`                          | [`a0751f84…9d2`](https://stellar.expert/explorer/testnet/tx/a0751f84cbf9f19265a42fbb7a53392b770b73c012704ea77147a11fe69c59d2) · [`64312461…0b43`](https://stellar.expert/explorer/testnet/tx/64312461df2eb5ab3966227b8c7d458814107d576ad6e24c6a01c029f2360b43)  |
| **2c — Upgrade → `v2` Invalidation** | `assert_attested` reverted `Error(Contract, #4)`   | [`71204151…a648`](https://stellar.expert/explorer/testnet/tx/7120415129c87d79f1074b2e410c47179b45b662584fb6bd31fdd25a7a83a648)                                                                                                                                  |
| **2d — `auth_first_fixture`**        | `AuthBeforeAmountOrHostError`, reverts `#14`       | [`50a68044…838e`](https://stellar.expert/explorer/testnet/tx/50a680442b03d5a74aa932b37d1e129d1b07600e87e61f4242cd8a3a31cd838e)                                                                                                                                  |
| **3 — Native `XLM` SAC Baseline**    | `StellarAsset`, `6/6` `#8 PASS`                    | [`f6a6fb92…28a1`](https://stellar.expert/explorer/testnet/tx/f6a6fb92cfa2eab36e0e42dd6c52227609861a9ce87d3d07d0c809bc2e5628a1)                                                                                                                                  |
| **4 — `2-of-3` Keeper Quorum**       | Healthy `approved: true` (K1 + K2 snapshots)       | [`55b8eabb…98dd`](https://stellar.expert/explorer/testnet/tx/55b8eabbd24d33fe5829bf72639f1ae7402038d167d2a1f084372e3c3aa098dd) · [`63cf4c37…9974`](https://stellar.expert/explorer/testnet/tx/63cf4c370cb494692714c13da5099f55d0f043021193fe736c82c5fc66b39974) |
| **5 — Wallet-Signed Loan**           | `borrow` approved: `100` yUSDC in, `10` XLM out    | [`698af110…54a2`](https://stellar.expert/explorer/testnet/tx/698af11099354af0cbc03546ad74cbd83408a87fdcf0d2aca72e1efc970554a2) |

Full archive: [`deployments/testnet.json`](deployments/testnet.json) · [`evidence/p0_tx_hashes.json`](evidence/p0_tx_hashes.json).

> **Observed Protocol 30 RPC Quirk (Scenario 2d):** When `probe_and_attest` trapped 6 `Error(Auth, InvalidAction)` calls inside `try_invoke_contract` and wrote `Attestation` containing `AuthBeforeAmountOrHostError`, `simulateTransaction` under-estimated `write_bytes: 1360` while actual ledger execution wrote `1500` bytes (`ResourceLimitExceeded`). Bumping `write_bytes` to `2048` succeeded at ledger `6333593`.

---

## Live Testnet Demo (No Rust, No Wallet Keys)

Requires Node.js `>= 22.18`:

```bash
pnpm install && pnpm run demo
```

Verified wall-clock runtime: **`~3.65 s`** (writes [`evidence/last_run.json`](evidence/last_run.json)). Checks live `TaronGuard` global config, Circle `USDC` SAC, `yusdc_v2`, `auth_first_fixture` (`#14`), Reflector `XLM`/`USDC` (`1e14`), live Horizon `±2%` `/order_book` depth, and `check_borrow` fail-closed state.

---

## Architecture & What It Is / Is Not

- **Contracts (`contracts/`):** `taron_guard`, `demo_lender`, `yusdc_fixture`, `auth_first_fixture`, `mock_pool`, `test_faucet` (plus prototype `taron_proto`).
- **Off-chain Watcher (`watcher-cli/`):** Pure integer/rational `±2%` Horizon `/order_book` module (`bids[].amount` is already in `counter` USDC; `asks[].amount` is in `base` XLM × `price_r.n/d`), RPC `getLatestLedger.result.closeTime` (never `Date.now()`), zero `queryEvents`.
- **Cloudflare Workers + Static Assets + Cron (`worker/`, `wrangler.jsonc`):** Built with **Vite 7** (`web/dist/`) + **`wrangler` (`4.176.0`)**. `@stellar/stellar-sdk` `17.5.0` Ed25519 signing verified live inside **`workerd 2026-12-16`**.
- **Test loans for everyone:** `test_faucet` gives any testnet wallet 100 yUSDC a day. yUSDC is a demo token, so the cron submits a **synthetic, fixed $60,000 depth** for it at Reflector's USDC price. XLM snapshots use the live testnet order book.
- **Interactive Dashboard (`web/`):** Read-only **"Check Before You Deposit"** pre-deposit check for everyday DeFi users + pool curator/integrator view + all 4 scenario panels + `@creit.tech/stellar-wallets-kit` **`2.8.0`** explicitly pinned to `Networks.TESTNET` with blocking red mismatch banner.

| What TaronFi IS                                                                                                                         | What TaronFi is NOT                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Atomic borrow-time Soroban guard combining live `CAP-85` 6-probe `#8` checks + `k-of-n` `±2%` order-book depth + Reflector cross-checks | Not a replacement for manual audits; not a Blend fork; not an off-chain scanner alone |
| Covered exploit classes: `~$10.12M–$11.09M` (`R-XLM-001` + `R-XLM-013`)                                                                 | `R-XLM-012` CometDEX (`$717.5K`), AMM math bugs, and issuer clawbacks are excluded    |

---

## Path to Mainnet

**Target lender (not yet contacted, no endorsement):** a curator-run USPC/USDC market on [Templar Precept](https://github.com/Templar-Protocol/precept). On `2026-12-22` the pool held about **3.1M USPC** of collateral, priced at net asset value, while the classic Stellar DEX had **no USDC bids** for USPC. Holders may have other exits, such as issuer redemption, that we have not measured.

1. **Talk to the lender** (January 2027), then run **shadow mode**: 30 days of public, read-only verdicts on that market, with exit sources added beyond the classic DEX.
2. **Harden:** independent audit, three keepers from separate organizations, multisig and timelock admin.
3. **Mainnet pilot:** a failed check alerts the curator, who can pause new borrows through Precept's own pause policy. Liquidations keep working. Live Precept pools cannot be upgraded, so this route is not atomic.
4. **Atomic integration:** one lender calls `check_borrow` inside its own borrow function, as `DemoLender` does on testnet today.

---

## Reproducible Build & Test Commands

```bash
# 1. Deterministic WASM rebuilds + SHA-256 verification (run first: the Rust tests load these files)
./scripts/rebuild.sh
(cd artifacts/wasm && shasum -a 256 -c SHA256SUMS.txt)

# 2. Rust unit & integration tests (11/11 passing)
cargo test --workspace

# 3. Watcher CLI unit tests + live testnet demo
pnpm --filter @taronfi/watcher-cli test && pnpm run demo

# 4. Cloudflare Worker tests + full Vite + Worker build & Wrangler dry-run
pnpm --filter @taronfi/worker test
pnpm run typecheck:web && pnpm run test:web && pnpm run build && pnpm run deploy:dry-run
```

---

## Caveats & Security Boundaries

- **Prior-storage caveat (verbatim, `soroban-sdk v30.1.0 address.rs:334-354`):** `Address::executable()` does NOT guarantee prior storage written before an upgrade; it is safe only for checking a callee immediately before invocation.
- **Off-chain SDEX snapshot:** Classic Stellar SDEX `LedgerKey::Offer` cannot be read directly from Soroban contracts; `TaronGuard` uses an off-chain keeper snapshot (badged in UI & CLI) paired with trustless optional Soroban pool reserves and onchain Reflector SEP-40 prices.
- **Single-org demo keepers:** Testnet uses 3 single-org keeper keys (`2-of-3` quorum). Production requires independent keeper organizations and a multisig/timelock admin.
- **Testnet spread behavior:** Live testnet `XLM/USDC` often sits at `~952 bps` spread (`>4%`), so strict `±2%` depth legitimately reports **`$0.00`** rather than widening the band to fake green numbers.

Licensed under [MIT](LICENSE).
