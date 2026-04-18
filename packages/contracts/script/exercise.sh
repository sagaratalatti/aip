#!/usr/bin/env bash
# End-to-end exercise: register 4 agents, endorse, commit ranks, revoke, bump metrics.
# Uses direct cast calls against anvil. Addresses are deterministic per anvil restart.
set -euo pipefail
export PATH="$HOME/.foundry/bin:$PATH"

RPC="http://127.0.0.1:8545"

# Contract addresses (deterministic from fresh anvil + Deploy.s.sol)
REG=0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9
RANK=0xA51c1fc2f0D1a1b8494Ed1FE312d7C3a78Ed91C0
REP=0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9

# Anvil default keys
PK0=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
PK1=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
PK2=0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a
PK3=0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6
PK4=0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a

A1=0x70997970C51812dc3A010C7d01b50e0d17dc79C8
A2=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
A3=0x90F79bf6EB2c4f870365E785982E1f101E93b906
A4=0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65

# Use createAgentFor and compute fingerprint locally via FingerprintLib formula:
#   keccak256(abi.encodePacked(soulHash, identityHash, modelConfig, ownerDID, salt))
# But easier: call the registry and parse the event. Even easier: use `cast call` on the
# identity contract right after to list agents by owner. Simplest of all: the function
# returns the fingerprint, and forge can decode returns. We'll use cast send + event parse.

compute_fp() {
  # $1=soulHash, $2=identityHash, $3=modelConfig, $4=ownerDID, $5=salt
  cast keccak "$(cast abi-encode 'f(bytes32,bytes32,bytes32,string,bytes32)' "$1" "$2" "$3" "$4" "$5")"
}

register_agent() {
  local name="$1" recipient="$2"
  local soul ident model did salt
  soul=$(cast keccak "soul-$name")
  ident=$(cast keccak "ident-$name")
  model=$(cast keccak "model-$name")
  salt=$(cast keccak "salt-$name")
  did="did:ethr:$(echo "$recipient" | tr 'A-Z' 'a-z')"

  cast send --rpc-url $RPC --private-key $PK0 \
    $REG "createAgentFor(address,bytes32,bytes32,bytes32,string,bytes32,string)" \
    "$recipient" "$soul" "$ident" "$model" "$did" "$salt" "ipfs://test/$name" \
    > /tmp/reg-$name.tx 2>&1 || { echo "FAIL register $name"; cat /tmp/reg-$name.tx; exit 1; }

  # Get owned agent fingerprint via getAgentsByOwner (last element)
  local fps
  fps=$(cast call --rpc-url $RPC $REG "getAgentsByOwner(address)(bytes32[])" "$recipient")
  # Take the last fingerprint (newly registered)
  echo "$fps" | tr -d '[],' | awk '{print $NF}'
}

echo "=== Phase 1: Register 4 agents ==="
FP1=$(register_agent alpha $A1); echo "  alpha: $FP1"
FP2=$(register_agent beta  $A2); echo "  beta:  $FP2"
FP3=$(register_agent gamma $A3); echo "  gamma: $FP3"
FP4=$(register_agent delta $A4); echo "  delta: $FP4"

echo ""
echo "=== Phase 2: Ring-topology endorsements ==="
for pair in "$PK1 $FP1 $FP2 alpha-beta" "$PK1 $FP1 $FP3 alpha-gamma" \
            "$PK2 $FP2 $FP3 beta-gamma"  "$PK2 $FP2 $FP4 beta-delta" \
            "$PK3 $FP3 $FP4 gamma-delta" "$PK3 $FP3 $FP1 gamma-alpha" \
            "$PK4 $FP4 $FP1 delta-alpha" "$PK4 $FP4 $FP2 delta-beta"; do
  set -- $pair
  cast send --rpc-url $RPC --private-key $1 $RANK "endorse(bytes32,bytes32)" "$2" "$3" > /dev/null
  echo "  $4 endorsed"
done

echo ""
echo "=== Incoming endorsement counts ==="
for pair in "alpha $FP1" "beta $FP2" "gamma $FP3" "delta $FP4"; do
  set -- $pair
  cnt=$(cast call --rpc-url $RPC $RANK "getIncomingEndorsementCount(bytes32)(uint256)" "$2")
  echo "  $1: $cnt"
done

echo ""
echo "=== Phase 3: Update reputation metrics (oracle) ==="
for pair in "$FP1 alpha 820" "$FP2 beta 840" "$FP3 gamma 860" "$FP4 delta 300"; do
  set -- $pair
  cast send --rpc-url $RPC --private-key $PK0 $REP \
    "updateScore(bytes32,uint256,uint256)" "$1" 0 "$3" > /dev/null
  # Also bump metric 1-4 for positive agents
  if [ "$2" != "delta" ]; then
    for m in 1 2 3 4; do
      cast send --rpc-url $RPC --private-key $PK0 $REP \
        "updateScore(bytes32,uint256,uint256)" "$1" $m "$(( 800 + m * 10 ))" > /dev/null
    done
  fi
  raw=$(cast call --rpc-url $RPC $REP "getScore(bytes32)(uint256)" "$1")
  echo "  $2 reputation: $raw"
done

echo ""
echo "=== Phase 4: Oracle commits AgentRank scores (epoch 1) ==="
cast send --rpc-url $RPC --private-key $PK0 $RANK \
  "batchUpdateRanks(bytes32[],uint256[],uint256)" \
  "[$FP1,$FP2,$FP3,$FP4]" "[920,850,780,450]" 1 > /dev/null
echo "  epoch=$(cast call --rpc-url $RPC $RANK 'getEpoch()(uint256)')"
for pair in "alpha $FP1" "beta $FP2" "gamma $FP3" "delta $FP4"; do
  set -- $pair
  r=$(cast call --rpc-url $RPC $RANK "getRank(bytes32)(uint256)" "$2")
  echo "  $1 rank: $r"
done

echo ""
echo "=== Phase 5: gamma revokes endorsement of delta ==="
cast send --rpc-url $RPC --private-key $PK3 $RANK "revokeEndorsement(bytes32,bytes32)" "$FP3" "$FP4" > /dev/null
for pair in "alpha $FP1" "beta $FP2" "gamma $FP3" "delta $FP4"; do
  set -- $pair
  cnt=$(cast call --rpc-url $RPC $RANK "getIncomingEndorsementCount(bytes32)(uint256)" "$2")
  echo "  $1 incoming: $cnt"
done

echo ""
echo "=== Phase 6: Oracle re-commits ranks (epoch 2) — delta drops ==="
cast send --rpc-url $RPC --private-key $PK0 $RANK \
  "batchUpdateRanks(bytes32[],uint256[],uint256)" \
  "[$FP1,$FP2,$FP3,$FP4]" "[940,870,800,380]" 2 > /dev/null
for pair in "alpha $FP1" "beta $FP2" "gamma $FP3" "delta $FP4"; do
  set -- $pair
  r=$(cast call --rpc-url $RPC $RANK "getRank(bytes32)(uint256)" "$2")
  echo "  $1 rank: $r"
done

echo ""
echo "=== Phase 7: alpha suspends delta (negative interaction) ==="
# Actually alpha can't suspend anyone without GUARDIAN_ROLE. Skip this, just show
# that delta's rank is significantly lower than others.

echo ""
echo "=== DONE ==="
echo "Final summary:"
echo "  alpha: rank=$(cast call --rpc-url $RPC $RANK 'getRank(bytes32)(uint256)' $FP1) rep=$(cast call --rpc-url $RPC $REP 'getScore(bytes32)(uint256)' $FP1)"
echo "  beta:  rank=$(cast call --rpc-url $RPC $RANK 'getRank(bytes32)(uint256)' $FP2) rep=$(cast call --rpc-url $RPC $REP 'getScore(bytes32)(uint256)' $FP2)"
echo "  gamma: rank=$(cast call --rpc-url $RPC $RANK 'getRank(bytes32)(uint256)' $FP3) rep=$(cast call --rpc-url $RPC $REP 'getScore(bytes32)(uint256)' $FP3)"
echo "  delta: rank=$(cast call --rpc-url $RPC $RANK 'getRank(bytes32)(uint256)' $FP4) rep=$(cast call --rpc-url $RPC $REP 'getScore(bytes32)(uint256)' $FP4)"
