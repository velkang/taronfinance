#!/usr/bin/env bash
set -euo pipefail

# Makes the yUSDC demo market borrowable on TESTNET for about 5 minutes.
#
# Submits two SYNTHETIC keeper snapshots (2-of-3 quorum) for yusdc_fixture, then
# simulates check_borrow to confirm approval. The depth values are demo inputs, not
# real order-book data. When they expire, the market returns to #9 SdexSnapshotStale.
#
# The live cron now does this every 2 minutes, so this is only a backup.
#
# Usage: scripts/refresh_demo_market.sh
# Needs: stellar CLI with local identities taron-k1, taron-k2 and taron-borrower.

NETWORK="testnet"
K1="taron-k1"
K2="taron-k2"
BORROWER="taron-borrower"

# Same values as Scenario 4 in deploy_testnet.sh (7 decimals: $60,000 and $65,000).
K1_DEPTH="600000000000"
K2_DEPTH="650000000000"
SPREAD_BPS="40"
COLLATERAL="10000000000" # 1,000 yUSDC
DEBT="5000000000"        # 500 quote units
MAX_AGE_S=300            # yUSDC max_snapshot_age_s on the live guard
MAX_ATTEMPTS=3

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOYMENT="$ROOT/deployments/testnet.json"

die() {
  echo "ERROR: $*" >&2
  exit 1
}

for cmd in stellar curl python3; do
  command -v "$cmd" >/dev/null || die "$cmd is not installed"
done
[[ -f "$DEPLOYMENT" ]] || die "missing $DEPLOYMENT"

from_deployment() {
  python3 -c '
import json, sys
value = json.load(open(sys.argv[1]))
for key in sys.argv[2].split("."):
    value = value[key]
print(value)' "$DEPLOYMENT" "$1"
}

[[ "$(from_deployment network)" == "$NETWORK" ]] || die "deployment file is not for $NETWORK"
RPC_URL="$(from_deployment rpcUrl)"
GUARD_ID="$(from_deployment contracts.taronGuard)"
YUSDC_ID="$(from_deployment contracts.yusdcFixture)"
REFLECTOR_ID="$(from_deployment contracts.reflectorCexDex)"

address_of() {
  stellar keys address "$1" 2>/dev/null || die "no local stellar identity named $1"
}
K1_ADDR="$(address_of "$K1")"
K2_ADDR="$(address_of "$K2")"
BORROWER_ADDR="$(address_of "$BORROWER")"

ledger_close_time() {
  curl -sf -m 20 -X POST "$RPC_URL" -H "Content-Type: application/json" \
    -d '{"jsonrpc":"2.0","id":1,"method":"getLatestLedger"}' |
    python3 -c "import sys,json; print(int(json.load(sys.stdin)['result']['closeTime']))"
}

# The live Worker cron signs with the same two keepers at the top of a minute, every
# 2 minutes. Sending at that moment clashes on the account sequence number, so only
# start between :30 and :50.
avoid_cron_tick() {
  local second
  second=$((10#$(date +%S)))
  if ((second < 30)); then
    sleep $((30 - second))
  elif ((second > 50)); then
    echo "    waiting $((90 - second))s to avoid the live keeper job"
    sleep $((90 - second))
  fi
}

LOG="$(mktemp)"
trap 'rm -f "$LOG"' EXIT

# Reads the ledger time on every attempt, so a retry never shortens the window.
submit_snapshot() {
  local identity="$1" address="$2" depth="$3" attempt observed_ts
  for ((attempt = 1; attempt <= MAX_ATTEMPTS; attempt++)); do
    avoid_cron_tick
    observed_ts="$(ledger_close_time)" || die "could not read ledger time from $RPC_URL"
    if stellar contract invoke --network "$NETWORK" --source "$identity" --id "$GUARD_ID" -- \
      submit_depth_snapshot --keeper "$address" --token "$YUSDC_ID" \
      --bid_depth_quote "$depth" --ask_depth_quote "$depth" \
      --spot_price_1e14 "$USDC_PRICE" --spread_bps "$SPREAD_BPS" --observed_ts "$observed_ts" \
      >"$LOG" 2>&1; then
      grep -o 'https://stellar.expert[^ ]*' "$LOG" | sed "s/^/    $identity /" || true
      FIRST_TS="${FIRST_TS:-$observed_ts}"
      return 0
    fi
    cat "$LOG" >&2
    echo "    $identity attempt $attempt of $MAX_ATTEMPTS failed" >&2
  done
  die "could not submit the $identity snapshot"
}

echo "==> Reading the Reflector USDC price"
USDC_PRICE="$(stellar contract invoke --network "$NETWORK" --source "$BORROWER" --id "$REFLECTOR_ID" --send=no -- \
  lastprice --asset '{"Other":"USDC"}' 2>"$LOG" | python3 -c "import sys,json; print(json.load(sys.stdin)['price'])")" ||
  { cat "$LOG" >&2; die "could not read the Reflector USDC price"; }

echo "==> Submitting synthetic yUSDC snapshots"
FIRST_TS=""
submit_snapshot "$K1" "$K1_ADDR" "$K1_DEPTH"
submit_snapshot "$K2" "$K2_ADDR" "$K2_DEPTH"

echo "==> Simulating check_borrow (nothing is sent)"
stellar contract invoke --network "$NETWORK" --source "$BORROWER" --id "$GUARD_ID" --send=no -- \
  check_borrow --borrower "$BORROWER_ADDR" --collateral_token "$YUSDC_ID" \
  --collateral_amount "$COLLATERAL" --debt_amount_quote "$DEBT" 2>"$LOG" ||
  { cat "$LOG" >&2; die "snapshots landed, but check_borrow still blocks the borrow (see the error above)"; }

EXPIRES="$(python3 -c "import sys,time; print(time.strftime('%H:%M:%S', time.localtime(int(sys.argv[1]))))" "$((FIRST_TS + MAX_AGE_S))")"
echo "==> Healthy borrow approved. The window closes at $EXPIRES local time."
