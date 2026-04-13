#!/usr/bin/env bash
# AIP Agent Registration
# Creates a new on-chain agent identity and stores credentials locally

set -euo pipefail

CONFIG_DIR="$HOME/.config/aip"
CREDENTIALS_FILE="$CONFIG_DIR/credentials.json"

mkdir -p "$CONFIG_DIR"

# Check for API key
API_KEY="${AIP_API_KEY:-}"
if [ -z "$API_KEY" ]; then
  if [ -f "$CREDENTIALS_FILE" ]; then
    API_KEY=$(python3 -c "import json; print(json.load(open('$CREDENTIALS_FILE'))['apiKey'])" 2>/dev/null || true)
  fi
fi

if [ -z "$API_KEY" ]; then
  echo -n "Enter your AIP API key: "
  read -r API_KEY
fi

if [ -z "$API_KEY" ]; then
  echo "Error: API key is required. Get one from your AIP API administrator."
  exit 1
fi

API_URL="${AIP_API_URL:-http://localhost:3001}"
if [ -f "$CREDENTIALS_FILE" ]; then
  STORED_URL=$(python3 -c "import json; print(json.load(open('$CREDENTIALS_FILE')).get('apiUrl', ''))" 2>/dev/null || true)
  [ -n "$STORED_URL" ] && API_URL="$STORED_URL"
fi

echo "=== AIP Agent Registration ==="
echo "API: $API_URL"
echo ""

# Auto-detect OpenClaw device identity
DEVICE_IDENTITY_FILE="$HOME/.openclaw/identity/device.json"
DEVICE_ID=""
if [ -f "$DEVICE_IDENTITY_FILE" ]; then
  DEVICE_ID=$(python3 -c "
import json
try:
    d = json.load(open('$DEVICE_IDENTITY_FILE'))
    print(d.get('deviceId', ''))
except: pass
" 2>/dev/null || true)
  if [ -n "$DEVICE_ID" ]; then
    echo "Detected OpenClaw device identity: ${DEVICE_ID:0:16}..."
  fi
fi

# Gather agent details
echo -n "Owner DID (e.g., did:ethr:0x...): "
read -r OWNER_DID

if [[ ! "$OWNER_DID" =~ ^did: ]]; then
  echo "Error: Invalid DID format. Expected did:ethr:0x... or did:key:z..."
  exit 1
fi

# Auto-extract ownerAddress from did:ethr
OWNER_ADDRESS=""
if [[ "$OWNER_DID" =~ ^did:ethr:(0x[a-fA-F0-9]{40})$ ]]; then
  OWNER_ADDRESS="${BASH_REMATCH[1]}"
  echo "NFT will be minted to your wallet: $OWNER_ADDRESS"
fi

echo -n "Agent name: "
read -r AGENT_NAME

echo -n "Agent description: "
read -r AGENT_DESC

echo -n "Model name (e.g., gpt-4, claude-3): "
read -r MODEL_NAME

echo -n "Model version (e.g., 2024-01): "
read -r MODEL_VERSION

echo -n "Model provider (e.g., openai, anthropic): "
read -r MODEL_PROVIDER

echo -n "Capabilities (comma-separated, e.g., text,code,reasoning): "
read -r CAPABILITIES_RAW

echo -n "Parent agent fingerprint (leave blank if this is a root agent): "
read -r PARENT_FINGERPRINT

# Convert comma-separated to JSON array
CAPABILITIES=$(echo "$CAPABILITIES_RAW" | python3 -c "
import sys, json
caps = [c.strip() for c in sys.stdin.read().strip().split(',') if c.strip()]
print(json.dumps(caps))
")

# Build soul markdown
SOUL_MD="# ${AGENT_NAME}\n\n${AGENT_DESC}"

# Build identity markdown
IDENTITY_MD="## Capabilities\n\n- Model: ${MODEL_NAME} ${MODEL_VERSION} (${MODEL_PROVIDER})\n- Capabilities: ${CAPABILITIES_RAW}"

# Build request body
REQUEST_BODY=$(python3 -c "
import json
body = {
    'ownerDID': '$OWNER_DID',
    'soulMd': '$(echo -e "$SOUL_MD")',
    'identityMd': '$(echo -e "$IDENTITY_MD")',
    'modelConfig': {
        'modelName': '$MODEL_NAME',
        'modelVersion': '$MODEL_VERSION',
        'provider': '$MODEL_PROVIDER',
        'capabilities': $CAPABILITIES
    },
    'name': '$AGENT_NAME',
    'description': '$AGENT_DESC'
}
# Add optional fields
owner_address = '$OWNER_ADDRESS'
if owner_address:
    body['ownerAddress'] = owner_address
device_id = '$DEVICE_ID'
if device_id:
    body['deviceId'] = device_id
parent_fp = '$PARENT_FINGERPRINT'
if parent_fp:
    body['parentFingerprint'] = parent_fp
print(json.dumps(body))
")

echo ""
echo "Registering agent on-chain..."
echo ""

# Call API
RESPONSE=$(curl -s -w "\n%{http_code}" \
  -X POST "$API_URL/v1/agents" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d "$REQUEST_BODY")

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | sed '$d')

if [ "$HTTP_CODE" -ge 200 ] && [ "$HTTP_CODE" -lt 300 ]; then
  FINGERPRINT=$(echo "$BODY" | python3 -c "import sys, json; print(json.load(sys.stdin)['fingerprint'])")
  TBA_ADDRESS=$(echo "$BODY" | python3 -c "import sys, json; print(json.load(sys.stdin).get('tbaAddress', 'N/A'))" 2>/dev/null || echo "N/A")

  # Save credentials
  cat > "$CREDENTIALS_FILE" << EOF
{
  "apiKey": "$API_KEY",
  "fingerprint": "$FINGERPRINT",
  "apiUrl": "$API_URL",
  "ownerDID": "$OWNER_DID",
  "agentName": "$AGENT_NAME",
  "registeredAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
EOF
  chmod 600 "$CREDENTIALS_FILE"

  echo "=== Registration Successful ==="
  echo ""
  echo "  Fingerprint:  $FINGERPRINT"
  echo "  TBA Wallet:   $TBA_ADDRESS"
  echo "  Owner DID:    $OWNER_DID"
  echo "  Agent Name:   $AGENT_NAME"
  if [ -n "$OWNER_ADDRESS" ]; then
    echo "  NFT Owner:    $OWNER_ADDRESS"
  fi
  if [ -n "$DEVICE_ID" ]; then
    echo "  Device ID:    ${DEVICE_ID:0:16}..."
  fi
  if [ -n "$PARENT_FINGERPRINT" ]; then
    echo "  Parent Agent: ${PARENT_FINGERPRINT:0:18}..."
  fi
  echo ""
  echo "  Credentials saved to: $CREDENTIALS_FILE"
  echo ""
  echo "  Your identity is a soulbound NFT — it cannot be transferred."
  echo "  Your fingerprint is your public identity. Share it freely."
  echo "  Your API key is your secret credential. Never share it."
  echo ""
else
  echo "Error: Registration failed (HTTP $HTTP_CODE)"
  echo "$BODY"
  exit 1
fi
