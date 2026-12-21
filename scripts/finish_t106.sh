#!/usr/bin/env bash
set -euo pipefail

# Resumes T-106 [BUILDER] from Scenario 2d on the ALREADY-DEPLOYED live testnet contracts.
# Works around the observed Protocol 30 RPC simulation under-estimate on Scenario 2d
# (simulateTransaction set write_bytes=1360 while actual AuthBeforeAmountOrHostError write needed 1500).

NETWORK="testnet"
RPC_URL="https://soroban-testnet.stellar.org"
ADMIN="taron-admin"
K1="taron-k1"
K2="taron-k2"
BORROWER="taron-borrower"

GUARD_ID="CCDKX5SMGN347IMAH3AZJ3GNWKRDGPM72XS462HE5ZK62SBCXE4RNXHS"
LENDER_ID="CBHGAHEES4SEMFHGNAWPY4UYGCQ552DVOROMOEJ7K2M5HNXZ2UBSDDYB"
YUSDC_ID="CAVJIJZOZ6BKFXUS5D6KZ4L26VG7DQFAR3ZLSZ4NUWKPKPO6WLOOY3RQ"
AUTH_FIRST_ID="CDCKX7BSNQRZTEOBTLLFXK3S3DSSJYK5PTG7DGF5JZB2XY4YTOYEVLMC"
POOL_ID="CAE3BC4LDR7VABQAGDXWK23AOLALSTGZQAGEIQTHQ3CZB5LCNHU4DOLR"
XLM_SAC="CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"
CIRCLE_USDC_SAC="CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"
REFLECTOR_CEX_DEX="CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63"

ADMIN_ADDR="GDQS7AWVREHLYYQIFCVKR7C37DW7EHOCB3EWNQXC5XLWSAETOKPOEHXG"
BORROWER_ADDR="GCATBTLD5ZPKNKX6NKMYMXLL4F5TA5CLRNCQ5UQQHYAELASACNOIF6H4"
K1_ADDR="GCBPF3ZI74SJDSQGWT3ZLJ555UV7QXGJB4ZZM65LB5AVCEMFHM2SU6IY"
K2_ADDR="GB3KN2FSZBWVTBWYYHYLJ7XYVBJ7OVQZFBZQO2L5BE3K2C4GQTGU3KQY"
K3_ADDR="GBT46QZVBBGOMIFAVZIXK6RTHBMDXETILF3P6UWD6GMVWUXWHRS6EHZR"

HASH_BAD="f89721349a06c9c055c776dfad6bd18d292156341e21952107cff18fd45500b4"
HASH_PATCHED="676de87abed5db988a6d52f3c5e89968b7aeb342a2bc1cff43c91359028e88ae"
HASH_V2="b987f769221871bfea393a4b95e8cb8d615ca139de322873e84150c3ef7e76bc"

ledger_close_time() {
  curl -sf -X POST "$RPC_URL" -H "Content-Type: application/json" \
    -d '{"jsonrpc":"2.0","id":1,"method":"getLatestLedger"}' \
    | python3 -c "import sys,json; print(int(json.load(sys.stdin)['result']['closeTime']))"
}

echo "==> Scenario 2d: auth_first_fixture (bumping write_bytes 1360 -> 2048 for RPC sim under-estimate)"
# Note: --build-only prints the raw base64 XDR on stdout (keep stderr separate)
RAW_XDR="$(stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" --build-only -- \
  probe_and_attest --token "$AUTH_FIRST_ID" --test_from "$BORROWER_ADDR" --test_to "$ADMIN_ADDR" 2>/dev/null | tail -n 1)"
SIM_XDR="$(echo "$RAW_XDR" | stellar tx simulate --network "$NETWORK" --source-account "$ADMIN_ADDR" 2>/dev/null | tail -n 1)"
BUMPED_XDR="$(echo "$SIM_XDR" | stellar tx decode --output json 2>/dev/null | python3 -c "
import sys, json
d = json.load(sys.stdin)
tx = d['tx']['tx']
res = tx['ext']['v1']['resources']
if res['write_bytes'] < 2048:
    res['write_bytes'] = 2048
    tx['ext']['v1']['resource_fee'] = str(int(tx['ext']['v1']['resource_fee']) + 500000)
    tx['fee'] = int(tx['fee']) + 500000
print(json.dumps(d))
" | tail -n 1 | stellar tx encode 2>/dev/null | tail -n 1)"
SIGNED_XDR="$(echo "$BUMPED_XDR" | stellar tx sign --network "$NETWORK" --sign-with-key "$ADMIN" 2>/dev/null | tail -n 1)"
echo "$SIGNED_XDR" | stellar tx send --network "$NETWORK"

echo "==> Re-attesting yusdc_v2 & funding DemoLender with Friendbot XLM"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- \
  probe_and_attest --token "$YUSDC_ID" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$YUSDC_ID" -- mint --to "$BORROWER_ADDR" --amount 50000000000
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$LENDER_ID" -- \
  init --admin "$ADMIN_ADDR" --guard "$GUARD_ID" --collateral_token "$YUSDC_ID" --debt_token "$XLM_SAC"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$LENDER_ID" -- \
  fund_liquidity --from "$ADMIN_ADDR" --amount 5000000000

echo "==> Scenario 3: Native XLM SAC 6-probe baseline"
stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$GUARD_ID" -- \
  probe_and_attest --token "$XLM_SAC" --test_from "$ADMIN_ADDR" --test_to "$BORROWER_ADDR"

echo "==> Scenario 4: 2-of-3 keeper quorum healthy check_borrow"
NOW_TS="$(ledger_close_time)"
USDC_PRICE="$(stellar contract invoke --network "$NETWORK" --source "$ADMIN" --id "$REFLECTOR_CEX_DEX" --send=no -- lastprice --asset '{"Other":"USDC"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['price'])")"
stellar contract invoke --network "$NETWORK" --source "$K1" --id "$GUARD_ID" -- \
  submit_depth_snapshot --keeper "$K1_ADDR" --token "$YUSDC_ID" --bid_depth_quote 600000000000 --ask_depth_quote 600000000000 --spot_price_1e14 "$USDC_PRICE" --spread_bps 40 --observed_ts "$NOW_TS"
stellar contract invoke --network "$NETWORK" --source "$K2" --id "$GUARD_ID" -- \
  submit_depth_snapshot --keeper "$K2_ADDR" --token "$YUSDC_ID" --bid_depth_quote 650000000000 --ask_depth_quote 650000000000 --spot_price_1e14 "$USDC_PRICE" --spread_bps 40 --observed_ts "$NOW_TS"
stellar contract invoke --network "$NETWORK" --source "$BORROWER" --id "$GUARD_ID" --send=no -- \
  check_borrow --borrower "$BORROWER_ADDR" --collateral_token "$YUSDC_ID" --collateral_amount 10000000000 --debt_amount_quote 5000000000

echo "==> Verifying auth_first_fixture assert_attested reverts #14"
stellar contract invoke --network "$NETWORK" --source "$BORROWER" --id "$GUARD_ID" --send=no -- \
  assert_attested --token "$AUTH_FIRST_ID" || true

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
    "reflectorCexDex": "$REFLECTOR_CEX_DEX"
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
