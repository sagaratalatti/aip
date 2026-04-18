#!/usr/bin/env bash
# scripts/dao-exercise.sh — end-to-end DAO demo on anvil
set -euo pipefail
export PATH="$HOME/.foundry/bin:$PATH"

RPC="http://127.0.0.1:8545"
PK0=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
A1=0x70997970C51812dc3A010C7d01b50e0d17dc79C8
A2=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
A3=0x90F79bf6EB2c4f870365E785982E1f101E93b906

: "${DAO_GOVERNOR_ADDRESS:?must be set}"
: "${DAO_TOKEN_ADDRESS:?must be set}"
: "${FEE_COLLECTOR_ADDRESS:?must be set}"

echo "=== Seeding tokens ==="
cd packages/contracts
PRIVATE_KEY=$PK0 DAO_SEED_ACCOUNT_1=$A1 DAO_SEED_ACCOUNT_2=$A2 DAO_SEED_ACCOUNT_3=$A3 \
  forge script script/DaoExercise.s.sol --rpc-url "$RPC" --broadcast
cd ../..

echo "=== Self-delegating from 3 accounts ==="
for pk in \
  0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d \
  0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a \
  0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6; do
  cast send --rpc-url "$RPC" --private-key "$pk" "$DAO_TOKEN_ADDRESS" "delegate(address)" "$(cast wallet address "$pk")" > /dev/null
done

echo "=== Creating a set_param proposal (registrationFee = 1000) ==="
CALLDATA=$(cast calldata "setRegistrationFee(uint256)" 1000)
# requires jq (preinstalled on macOS, apt install jq on Debian)
TX=$(cast send --json --rpc-url "$RPC" --private-key 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d \
  "$DAO_GOVERNOR_ADDRESS" "propose(address[],uint256[],bytes[],string)" \
  "[$FEE_COLLECTOR_ADDRESS]" "[0]" "[$CALLDATA]" "Set registration fee to 1000 wei" | jq -r .transactionHash)
echo "Proposal tx: $TX"

echo "=== Mining 2 blocks to cross votingDelay ==="
cast rpc anvil_mine 2 > /dev/null

echo "=== DONE. Inspect on http://127.0.0.1:3003/proposals ==="
