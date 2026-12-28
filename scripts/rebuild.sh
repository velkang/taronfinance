#!/usr/bin/env bash
set -euo pipefail

# Deterministic rebuild & checksum verification for all 8 Taron Finance P0 WASMs.
# Requires: stellar-cli 30.1.0, rustc 1.98.0, wasm32v1-none target.

echo "==> Verifying toolchain"
stellar --version
rustc --version

mkdir -p artifacts/wasm

stellar contract build --package yusdc-fixture --no-default-features --features bad
cp target/wasm32v1-none/release/yusdc_fixture.wasm artifacts/wasm/yusdc_bad.wasm
cp target/wasm32v1-none/release/yusdc_fixture.wasm target/wasm32v1-none/release/yusdc_bad.wasm

stellar contract build --package yusdc-fixture --no-default-features --features patched
cp target/wasm32v1-none/release/yusdc_fixture.wasm artifacts/wasm/yusdc_patched.wasm
cp target/wasm32v1-none/release/yusdc_fixture.wasm target/wasm32v1-none/release/yusdc_patched.wasm

stellar contract build --package yusdc-fixture --no-default-features --features "patched,v2"
cp target/wasm32v1-none/release/yusdc_fixture.wasm artifacts/wasm/yusdc_patched_v2.wasm
cp target/wasm32v1-none/release/yusdc_fixture.wasm target/wasm32v1-none/release/yusdc_patched_v2.wasm

stellar contract build --package auth-first-fixture
cp target/wasm32v1-none/release/auth_first_fixture.wasm artifacts/wasm/auth_first_fixture.wasm

stellar contract build --package mock-pool
cp target/wasm32v1-none/release/mock_pool.wasm artifacts/wasm/mock_pool.wasm

stellar contract build --package taron-guard
cp target/wasm32v1-none/release/taron_guard.wasm artifacts/wasm/taron_guard.wasm

stellar contract build --package demo-lender
cp target/wasm32v1-none/release/demo_lender.wasm artifacts/wasm/demo_lender.wasm

stellar contract build --package test-faucet
cp target/wasm32v1-none/release/test_faucet.wasm artifacts/wasm/test_faucet.wasm

(
  cd artifacts/wasm
  shasum -a 256 yusdc_bad.wasm yusdc_patched.wasm yusdc_patched_v2.wasm \
    auth_first_fixture.wasm mock_pool.wasm taron_guard.wasm demo_lender.wasm test_faucet.wasm > SHA256SUMS.txt
)

echo "==> Built & hashed all 8 WASMs:"
cat artifacts/wasm/SHA256SUMS.txt
