#!/usr/bin/env bash
set -euo pipefail

# TaronFi Phase 10 testnet prototype runner — BUILDER-EXECUTED ONLY.
# Uses throwaway testnet keys funded via Friendbot. Never uses mainnet keys or .env secrets.
#
# Prerequisites:
#   - stellar-cli 30.1.0 (`stellar --version`)
#   - rustup target wasm32v1-none installed
#   - Two throwaway testnet identities created & funded (stellar-cli 30.1.0 — no --global flag):
#       stellar keys generate taron-admin --network testnet --fund
#       stellar keys generate taron-borrower --network testnet --fund

ADMIN="${ADMIN:-taron-admin}"
BORROWER="${BORROWER:-taron-borrower}"
NETWORK="${NETWORK:-testnet}"

CIRCLE_USDC_SAC="CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"
REFLECTOR_CEX_DEX="CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63"
HORIZON_TESTNET="https://horizon-testnet.stellar.org"

echo "==> Checking toolchain"
stellar --version

echo "==> Building 3 yusdc_fixture variants + mock_pool + taron_proto (stellar-cli 30.1.0)"
stellar contract build --package yusdc-fixture --no-default-features --features bad
cp target/wasm32v1-none/release/yusdc_fixture.wasm target/wasm32v1-none/release/yusdc_bad.wasm
stellar contract build --package yusdc-fixture --no-default-features --features patched
cp target/wasm32v1-none/release/yusdc_fixture.wasm target/wasm32v1-none/release/yusdc_patched.wasm
stellar contract build --package yusdc-fixture --no-default-features --features "patched,v2"
cp target/wasm32v1-none/release/yusdc_fixture.wasm target/wasm32v1-none/release/yusdc_patched_v2.wasm
stellar contract build --package mock-pool
stellar contract build --package taron-proto

mkdir -p evidence
ADMIN_ADDR="$(stellar keys address "$ADMIN")"
BORROWER_ADDR="$(stellar keys address "$BORROWER")"
echo "Admin:    $ADMIN_ADDR"
echo "Borrower: $BORROWER_ADDR"

echo "==> Uploading fixture WASMs"
HASH_BAD="$(stellar contract upload --network "$NETWORK" --source "$ADMIN" --wasm target/wasm32v1-none/release/yusdc_bad.wasm)"
HASH_PATCHED="$(stellar contract upload --network "$NETWORK" --source "$ADMIN" --wasm target/wasm32v1-none/release/yusdc_patched.wasm)"
HASH_V2="$(stellar contract upload --network "$NETWORK" --source "$ADMIN" --wasm target/wasm32v1-none/release/yusdc_patched_v2.wasm)"
echo "HASH_BAD=$HASH_BAD"
echo "HASH_PATCHED=$HASH_PATCHED"
echo "HASH_V2=$HASH_V2"

echo "==> Deploying yusdc_fixture (starting bad), mock_pool, taron_proto"
YUSDC_ID="$(stellar contract deploy --network "$NETWORK" --source "$ADMIN" --wasm-hash "$HASH_BAD")"
POOL_ID="$(stellar contract deploy --network "$NETWORK" --source "$ADMIN" --wasm target/wasm32v1-none/release/mock_pool.wasm)"
GATE_ID="$(stellar contract deploy --network "$NETWORK" --source "$ADMIN" --wasm target/wasm32v1-none/release/taron_proto.wasm)"
echo "YUSDC_ID=$YUSDC_ID"
echo "POOL_ID=$POOL_ID"
echo "GATE_ID=$GATE_ID"

echo "==> Initializing fixtures & TaronFi"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$YUSDC_ID" -- init --admin "$ADMIN_ADDR"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$POOL_ID" -- init \
  --admin "$ADMIN_ADDR" --token_a "$YUSDC_ID" --token_b "$CIRCLE_USDC_SAC" \
  --reserve_a 1000000000000 --reserve_b 1000000000000

CONFIG_JSON=$(cat <<EOF
{"admin":"$ADMIN_ADDR","keeper":"$ADMIN_ADDR","oracle":"$REFLECTOR_CEX_DEX","pool":"$POOL_ID","oracle_asset_other":"USDC","max_oracle_age_s":3600,"max_snapshot_age_s":300,"min_pool_depth":"500000000000","min_sdex_depth":"250000000000","max_deviation_bps":500,"max_ltv_bps":7500}
EOF
)
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" -- init --config "$CONFIG_JSON"

echo "==> Probing live Horizon testnet /order_book (XLM/USDC)"
curl -sf "$HORIZON_TESTNET/order_book?selling_asset_type=native&buying_asset_type=credit_alphanum4&buying_asset_code=USDC&buying_asset_issuer=GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5&limit=5" > evidence/horizon_order_book.json

echo "==> T1: Native Circle testnet USDC SAC baseline"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" -- \
  probe_and_attest --token "$CIRCLE_USDC_SAC" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"

echo "==> T2: yusdc_bad negative-transfer no-op (persists passed=false, assert_attested reverts #5)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" -- \
  probe_and_attest --token "$YUSDC_ID" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" --send=no -- \
  assert_attested --token "$YUSDC_ID" || true

echo "==> T3: Upgrade yusdc -> patched & attest"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$YUSDC_ID" -- upgrade --new_wasm_hash "$HASH_PATCHED"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" -- \
  probe_and_attest --token "$YUSDC_ID" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"

echo "==> T4: Upgrade yusdc -> v2 (1-logic/version diff) -> EXPECT WasmHashMismatch (#4)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$YUSDC_ID" -- upgrade --new_wasm_hash "$HASH_V2"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" --send=no -- \
  assert_attested --token "$YUSDC_ID" || true

echo "==> Re-attesting v2 for T5-T7"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" -- \
  probe_and_attest --token "$YUSDC_ID" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"

# Use the latest testnet ledger closeTime (not local Mac clock) to avoid 1-5s clock skew (#9).
NOW_TS="$(curl -sf -X POST https://soroban-testnet.stellar.org -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"getLatestLedger"}' | python3 -c "import sys,json; print(int(json.load(sys.stdin)['result']['closeTime']))")"
ORACLE_JSON="$(stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$REFLECTOR_CEX_DEX" --send=no -- lastprice --asset '{"Other":"USDC"}')"
PRICE_1E14="$(echo "$ORACLE_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin)['price'])")"
echo "Live Reflector USDC price (1e14): $PRICE_1E14 @ ledger closeTime=$NOW_TS"

echo "==> T5: Healthy borrow (EXPECT approved: true)"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" -- \
  submit_depth_snapshot --token "$YUSDC_ID" --bid_depth_quote 600000000000 --ask_depth_quote 600000000000 \
  --spot_price_1e14 "$PRICE_1E14" --observed_ts "$NOW_TS"
stellar contract invoke --network "$NETWORK" --source "$BORROWER" --id "$GATE_ID" --send=no -- \
  check_borrow --borrower "$BORROWER_ADDR" --collateral_token "$YUSDC_ID" --collateral_amount 10000000000 --debt_amount_quote 5000000000

echo "==> T6: Synthetic YieldBlox 100x thin-book spike (EXPECT Error #10 SdexDepthTooLow)"
SPIKE_PRICE="$(python3 -c "print(int('$PRICE_1E14') * 100)")"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" -- \
  submit_depth_snapshot --token "$YUSDC_ID" --bid_depth_quote 500000 --ask_depth_quote 500000 \
  --spot_price_1e14 "$SPIKE_PRICE" --observed_ts "$NOW_TS"
stellar contract invoke --network "$NETWORK" --source "$BORROWER" --id "$GATE_ID" --send=no -- \
  check_borrow --borrower "$BORROWER_ADDR" --collateral_token "$YUSDC_ID" --collateral_amount 10000000000 --debt_amount_quote 5000000000 || true

echo "==> T7: Stale snapshot 10m old (EXPECT Error #9 SdexSnapshotStale)"
STALE_TS="$((NOW_TS - 600))"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GATE_ID" -- \
  submit_depth_snapshot --token "$YUSDC_ID" --bid_depth_quote 600000000000 --ask_depth_quote 600000000000 \
  --spot_price_1e14 "$PRICE_1E14" --observed_ts "$STALE_TS"
stellar contract invoke --network "$NETWORK" --source "$BORROWER" --id "$GATE_ID" --send=no -- \
  check_borrow --borrower "$BORROWER_ADDR" --collateral_token "$YUSDC_ID" --collateral_amount 10000000000 --debt_amount_quote 5000000000 || true

echo "==> Done! Contract IDs saved below — record tx hashes into evidence/proto_evidence.json:"
cat <<EOF | tee evidence/contracts.json
{
  "yusdc_id": "$YUSDC_ID",
  "pool_id": "$POOL_ID",
  "gate_id": "$GATE_ID",
  "wasm_hashes": {
    "bad": "$HASH_BAD",
    "patched": "$HASH_PATCHED",
    "v2": "$HASH_V2"
  },
  "oracle": "$REFLECTOR_CEX_DEX",
  "circle_usdc_sac": "$CIRCLE_USDC_SAC",
  "observed_ts": $NOW_TS
}
EOF
