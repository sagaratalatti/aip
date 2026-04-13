#!/usr/bin/env bash
# AIP Identity Check
# Verifies your on-chain agent identity and displays current status

set -euo pipefail

CONFIG_DIR="$HOME/.config/aip"
CREDENTIALS_FILE="$CONFIG_DIR/credentials.json"

if [ ! -f "$CREDENTIALS_FILE" ]; then
  echo "Error: No credentials found. Run register.sh or setup_credentials.sh first."
  exit 1
fi

API_KEY=$(python3 -c "import json; print(json.load(open('$CREDENTIALS_FILE'))['apiKey'])")
FINGERPRINT=$(python3 -c "import json; print(json.load(open('$CREDENTIALS_FILE')).get('fingerprint', ''))" 2>/dev/null || true)
API_URL=$(python3 -c "import json; print(json.load(open('$CREDENTIALS_FILE')).get('apiUrl', 'http://localhost:3001'))" 2>/dev/null || true)

if [ -z "$FINGERPRINT" ]; then
  echo "Error: No fingerprint stored. Run register.sh to create your identity first."
  exit 1
fi

echo "=== AIP Identity Check ==="
echo "API: $API_URL"
echo "Fingerprint: $FINGERPRINT"
echo ""

# Fetch identity
IDENTITY_RESPONSE=$(curl -s -w "\n%{http_code}" \
  -X GET "$API_URL/v1/agents/$FINGERPRINT" \
  -H "Authorization: Bearer $API_KEY")

HTTP_CODE=$(echo "$IDENTITY_RESPONSE" | tail -1)
BODY=$(echo "$IDENTITY_RESPONSE" | sed '$d')

if [ "$HTTP_CODE" -ge 200 ] && [ "$HTTP_CODE" -lt 300 ]; then
  echo "$BODY" | python3 -c "
import sys, json

data = json.load(sys.stdin)
states = {0: 'Active', 1: 'Inactive', 2: 'Suspended', 3: 'Dead'}

print('  Identity:     VERIFIED')
print(f'  Fingerprint:  {data.get(\"fingerprint\", \"N/A\")}')
print(f'  Owner DID:    {data.get(\"ownerDID\", \"N/A\")}')
print(f'  State:        {states.get(data.get(\"state\", -1), \"Unknown\")}')
print(f'  TBA Wallet:   {data.get(\"tbaAddress\", \"N/A\")}')
print(f'  Created:      {data.get(\"createdAt\", \"N/A\")}')

if 'metadata' in data and data['metadata']:
    meta = data['metadata']
    print(f'  Name:         {meta.get(\"name\", \"N/A\")}')
    print(f'  Description:  {meta.get(\"description\", \"N/A\")}')
"

  # Fetch hierarchy (graph connections)
  echo ""
  echo "  --- Hierarchy ---"
  GRAPH_RESPONSE=$(curl -s \
    -X GET "$API_URL/v1/graph/$FINGERPRINT/connections?depth=1" \
    -H "Authorization: Bearer $API_KEY")

  echo "$GRAPH_RESPONSE" | python3 -c "
import sys, json

try:
    data = json.load(sys.stdin)
    edges = data.get('edges', [])
    fp = '$FINGERPRINT'

    parent = None
    children = []
    owner = None

    for edge in edges:
        etype = edge.get('type', '')
        src = edge.get('from', '')
        tgt = edge.get('to', '')
        if etype == 'SPAWNED_BY' and src == fp:
            parent = tgt
        elif etype == 'SPAWNED_BY' and tgt == fp:
            children.append(src)
        elif etype == 'OWNED_BY' and src == fp:
            owner = tgt

    if parent:
        print(f'  Parent Agent: {parent[:18]}...')
    else:
        print(f'  Parent Agent: None (root agent)')

    if children:
        print(f'  Children:     {len(children)} sub-agent(s)')
        for c in children[:5]:
            print(f'    - {c[:18]}...')
    else:
        print(f'  Children:     None')

    if owner:
        print(f'  Owned By:     {owner}')
except:
    print('  Hierarchy:    Unable to fetch')
" 2>/dev/null || echo "  Hierarchy:    Unable to fetch"

  # Detect local OpenClaw device identity
  DEVICE_IDENTITY_FILE="$HOME/.openclaw/identity/device.json"
  if [ -f "$DEVICE_IDENTITY_FILE" ]; then
    LOCAL_DEVICE_ID=$(python3 -c "
import json
try:
    d = json.load(open('$DEVICE_IDENTITY_FILE'))
    print(d.get('deviceId', ''))
except: pass
" 2>/dev/null || true)
    if [ -n "$LOCAL_DEVICE_ID" ]; then
      echo ""
      echo "  --- Local Device ---"
      echo "  Device ID:    ${LOCAL_DEVICE_ID:0:16}..."
      echo "  Device DID:   did:device:${LOCAL_DEVICE_ID:0:16}..."
    fi
  fi

  # Fetch reputation
  echo ""
  REP_RESPONSE=$(curl -s \
    -X GET "$API_URL/v1/agents/$FINGERPRINT/reputation" \
    -H "Authorization: Bearer $API_KEY")

  echo "$REP_RESPONSE" | python3 -c "
import sys, json

try:
    data = json.load(sys.stdin)
    score = data.get('decayed', data.get('compositeScore', 0))
    raw = data.get('raw', score)

    if score >= 800: tier = 'Highly Trusted'
    elif score >= 600: tier = 'Good'
    elif score >= 400: tier = 'Moderate'
    elif score >= 200: tier = 'Low'
    else: tier = 'Unverified'

    print(f'  Reputation:   {score}/1000 ({tier})')
    if score < raw:
        print(f'  Decay Active: Yes (raw: {raw})')
    else:
        print(f'  Decay Active: No')

    metrics = data.get('metrics', {})
    if metrics:
        print('')
        print('  Metric Breakdown:')
        weights = {'taskSuccess': 0.30, 'trustGraphScore': 0.20, 'interactionVolume': 0.15, 'kycLevel': 0.15, 'ageFactor': 0.10, 'fraudAbsence': 0.10}
        for k, w in weights.items():
            v = metrics.get(k, 0)
            print(f'    {k:25s} {v:>6.0f}  ({w*100:.0f}%)')
except:
    print('  Reputation:   Unable to fetch')
" 2>/dev/null || echo "  Reputation:   Unable to fetch"

  echo ""
  echo "Identity verified successfully."
else
  echo "Error: Agent not found (HTTP $HTTP_CODE)"
  echo "$BODY"
  exit 1
fi
