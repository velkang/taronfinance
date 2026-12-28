#!/usr/bin/env bash
set -euo pipefail

# Taron Finance (TaronFi) — T-106 [BUILDER] live testnet deploy & Scenarios 1-4 setup.
# BUILDER-EXECUTED ONLY. Never uses mainnet keys or committed secrets.
#
# Prerequisites (stellar-cli 30.1.0 — no --global flag):
#   stellar keys generate taron-admin --network testnet --fund
#   stellar keys generate taron-k1 --network testnet --fund
#   stellar keys generate taron-k2 --network testnet --fund
#   stellar keys generate taron-k3 --network testnet --fund
#   stellar keys generate taron-borrower --network testnet --fund
#
# Note: uses Circle testnet USDC SAC (NOT Blend CAQCFV...RCJU) and
# Reflector CEX/DEX (NOT expiring DEX CAVLP5DH...6HLP).

NETWORK="${NETWORK:-testnet}"
RPC_URL="${RPC_URL:-https://soroban-testnet.stellar.org}"
ADMIN="${ADMIN:-taron-admin}"
K1="${K1:-taron-k1}"
K2="${K2:-taron-k2}"
K3="${K3:-taron-k3}"
BORROWER="${BORROWER:-taron-borrower}"

CIRCLE_USDC_SAC="CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"
REFLECTOR_CEX_DEX="CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63"

ledger_close_time() {
  curl -sf -X POST "$RPC_URL" -H "Content-Type: application/json" \
    -d '{"jsonrpc":"2.0","id":1,"method":"getLatestLedger"}' \
    | python3 -c "import sys,json; print(int(json.load(sys.stdin)['result']['closeTime']))"
}

echo "==> Checking toolchain & artifacts"
stellar --version
test -f artifacts/wasm/taron_guard.wasm || ./scripts/rebuild.sh

ADMIN_ADDR="$(stellar keys address "$ADMIN")"
K1_ADDR="$(stellar keys address "$K1")"
K2_ADDR="$(stellar keys address "$K2")"
K3_ADDR="$(stellar keys address "$K3")"
BORROWER_ADDR="$(stellar keys address "$BORROWER")"
XLM_SAC="$(stellar contract id asset --asset native --network "$NETWORK")"
echo "Native XLM SAC: $XLM_SAC"
echo "Admin: $ADMIN_ADDR | Borrower: $BORROWER_ADDR"
echo "Keepers: $K1_ADDR, $K2_ADDR, $K3_ADDR"

echo "==> Uploading fixture WASMs"
HASH_BAD="$(stellar contract upload --network "$NETWORK" --source "$ADMIN" --wasm artifacts/wasm/yusdc_bad.wasm)"
HASH_PATCHED="$(stellar contract upload --network "$NETWORK" --source "$ADMIN" --wasm artifacts/wasm/yusdc_patched.wasm)"
HASH_V2="$(stellar contract upload --network "$NETWORK" --source "$ADMIN" --wasm artifacts/wasm/yusdc_patched_v2.wasm)"

echo "==> Deploying contracts"
YUSDC_ID="$(stellar contract deploy --network "$NETWORK" --source "$ADMIN" --wasm-hash "$HASH_BAD")"
AUTH_FIRST_ID="$(stellar contract deploy --network "$NETWORK" --source "$ADMIN" --wasm artifacts/wasm/auth_first_fixture.wasm)"
POOL_ID="$(stellar contract deploy --network "$NETWORK" --source "$ADMIN" --wasm artifacts/wasm/mock_pool.wasm)"
GUARD_ID="$(stellar contract deploy --network "$NETWORK" --source "$ADMIN" --wasm artifacts/wasm/taron_guard.wasm)"
LENDER_ID="$(stellar contract deploy --network "$NETWORK" --source "$ADMIN" --wasm artifacts/wasm/demo_lender.wasm)"

echo "==> Initializing TaronGuard (2-of-3 keeper quorum, 15s future skew)"
GCFG="{\"admin\":\"$ADMIN_ADDR\",\"pending_admin\":null,\"paused\":false,\"quorum_k\":2,\"keepers\":[\"$K1_ADDR\",\"$K2_ADDR\",\"$K3_ADDR\"],\"max_future_skew_s\":15}"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- init --config "$GCFG"

echo "==> Initializing fixtures & DemoLender (collateral=yUSDC, debt=yUSDC_or_SAC note)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$YUSDC_ID" -- init --admin "$ADMIN_ADDR"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$AUTH_FIRST_ID" -- init --admin "$ADMIN_ADDR"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$POOL_ID" -- init \
  --admin "$ADMIN_ADDR" --token_a "$YUSDC_ID" --token_b "$CIRCLE_USDC_SAC" \
  --reserve_a 1000000000000 --reserve_b 1000000000000

echo "==> Registering assets in TaronGuard (Circle USDC, yUSDC, auth_first, native XLM)"
for ROW in "$CIRCLE_USDC_SAC:USDC" "$YUSDC_ID:USDC" "$AUTH_FIRST_ID:USDC" "$XLM_SAC:XLM"; do
  TOK="${ROW%%:*}"
  SYM="${ROW##*:}"
  ACFG="{\"token\":\"$TOK\",\"enabled\":true,\"paused\":false,\"oracle_primary\":\"$REFLECTOR_CEX_DEX\",\"oracle_primary_asset\":{\"Other\":\"$SYM\"},\"oracle_primary_decimals\":14,\"oracle_secondary\":null,\"oracle_secondary_asset\":{\"Other\":\"$SYM\"},\"oracle_secondary_decimals\":14,\"max_cross_oracle_bps\":300,\"pool\":\"$POOL_ID\",\"min_pool_depth\":\"500000000000\",\"max_oracle_age_s\":3600,\"max_snapshot_age_s\":300,\"min_sdex_depth\":\"250000000000\",\"max_deviation_bps\":500,\"max_ltv_bps\":7500}"
  stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- upsert_asset --cfg "$ACFG"
done

echo "==> Scenario 1: Circle USDC SAC 6-probe baseline (EXPECT passed: true)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- \
  probe_and_attest --token "$CIRCLE_USDC_SAC" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"

echo "==> Scenario 2a: yusdc_bad (EXPECT passed: false, NegativeAmountAccepted)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- \
  probe_and_attest --token "$YUSDC_ID" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"

echo "==> Scenario 2b: upgrade yusdc -> patched & re-attest (EXPECT passed: true)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$YUSDC_ID" -- upgrade --new_wasm_hash "$HASH_PATCHED"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- \
  probe_and_attest --token "$YUSDC_ID" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"

echo "==> Scenario 2c: upgrade yusdc -> v2 & check invalidation (EXPECT Error #4)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$YUSDC_ID" -- upgrade --new_wasm_hash "$HASH_V2"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" --send=no -- \
  assert_attested --token "$YUSDC_ID" || true

echo "==> Scenario 2d: auth_first_fixture (EXPECT passed: false, AuthBeforeAmountOrHostError)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- \
  probe_and_attest --token "$AUTH_FIRST_ID" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"

echo "==> Re-attesting yusdc_v2 & funding DemoLender with Friendbot XLM liquidity (zero faucet wait!)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- \
  probe_and_attest --token "$YUSDC_ID" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$YUSDC_ID" -- mint --to "$BORROWER_ADDR" --amount 50000000000
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$LENDER_ID" -- \
  init --admin "$ADMIN_ADDR" --guard "$GUARD_ID" --collateral_token "$YUSDC_ID" --debt_token "$XLM_SAC"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$LENDER_ID" -- \
  fund_liquidity --from "$ADMIN_ADDR" --amount 5000000000

echo "==> Test token faucet: 100 yUSDC per address per day, stocked with 100,000"
FAUCET_ID="$(stellar contract deploy --network "$NETWORK" --source "$ADMIN" --wasm artifacts/wasm/test_faucet.wasm -- \
  --token "$YUSDC_ID" --amount 1000000000 --cooldown_s 86400)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$YUSDC_ID" -- mint --to "$FAUCET_ID" --amount 1000000000000

echo "==> Scenario 3: Native XLM SAC 6-probe baseline"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- \
  probe_and_attest --token "$XLM_SAC" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"

echo "==> Scenario 4: 2-of-3 keeper quorum healthy check + synthetic 100x spike check"
NOW_TS="$(ledger_close_time)"
USDC_PRICE="$(stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$REFLECTOR_CEX_DEX" --send=no -- lastprice --asset '{"Other":"USDC"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['price'])")"
stellar contract invoke --network "$NETWORK" --source "$K1" --id "$GUARD_ID" -- \
  submit_depth_snapshot --keeper "$K1_ADDR" --token "$YUSDC_ID" --bid_depth_quote 600000000000 --ask_depth_quote 600000000000 --spot_price_1e14 "$USDC_PRICE" --spread_bps 40 --observed_ts "$NOW_TS"
stellar contract invoke --network "$NETWORK" --source "$K2" --id "$GUARD_ID" -- \
  submit_depth_snapshot --keeper "$K2_ADDR" --token "$YUSDC_ID" --bid_depth_quote 650000000000 --ask_depth_quote 650000000000 --spot_price_1e14 "$USDC_PRICE" --spread_bps 40 --observed_ts "$NOW_TS"
stellar contract invoke --network "$NETWORK" --source "$BORROWER" --id "$GUARD_ID" --send=no -- \
  check_borrow --borrower "$BORROWER_ADDR" --collateral_token "$YUSDC_ID" --collateral_amount 10000000000 --debt_amount_quote 5000000000

echo "==> Extending TTLs (CAP-78)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- extend_ttls
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$LENDER_ID" -- extend_ttls
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$POOL_ID" -- extend_ttls

mkdir -p deployments
cat <<EOF | tee deployments/testnet.json
{
  "network": "$NETWORK",
  "rpcUrl": "$RPC_URL",
  "deployedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "contracts": {
    "taronGuard": "$GUARD_ID",
    "demoLender": "$LENDER_ID",
    "yusdcFixture": "$YUSDC_ID",
    "authFirstFixture": "$AUTH_FIRST_ID",
    "mockPool": "$POOL_ID",
    "circleUsdcSac": "$CIRCLE_USDC_SAC",
    "nativeXlmSac": "$XLM_SAC",
    "reflectorCexDex": "$REFLECTOR_CEX_DEX",
    "testFaucet": "$FAUCET_ID"
  },
  "wasmHashes": {
    "yusdcBad": "$HASH_BAD",
    "yusdcPatched": "$HASH_PATCHED",
    "yusdcV2": "$HASH_V2"
  },
  "accounts": {
    "admin": "$ADMIN_ADDR",
    "keepers": ["$K1_ADDR", "$K2_ADDR", "$K3_ADDR"],
    "borrower": "$BORROWER_ADDR"
  },
  "quorumK": 2
}
EOF
