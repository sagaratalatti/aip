#!/usr/bin/env bash
# AIP API Client
# Universal command-line interface for all AIP operations
#
# Usage:
#   api.sh <command> [args...]
#
# Commands:
#   whoami                              - Show your identity
#   register                            - Register a new agent (interactive)
#   identity <fingerprint>              - Look up an agent
#   reputation <fingerprint>            - Get reputation score
#   authenticate <fingerprint> <domain> - Issue SIWA challenge
#   graph <fingerprint> [depth]         - Get trust graph (depth 1-3)
#   trust-path <from-fp> <to-fp>        - Compute trust path
#   interact <from-fp> <to-fp> <type>   - Log an interaction
#   sign <fingerprint> <message>        - MPC-sign a message
#   send-tx <fp> <to> [value] [data]    - Sign and send a transaction
#   lifecycle <fingerprint>             - Get lifecycle state

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
CONFIG_DIR="$HOME/.config/aip"
CREDENTIALS_FILE="$CONFIG_DIR/credentials.json"
LOG_FILE="$CONFIG_DIR/requests.jsonl"

# ── Load credentials ──

load_credentials() {
  if [ -f "$CREDENTIALS_FILE" ]; then
    API_KEY=$(python3 -c "import json; print(json.load(open('$CREDENTIALS_FILE'))['apiKey'])")
    API_URL=$(python3 -c "import json; print(json.load(open('$CREDENTIALS_FILE')).get('apiUrl', 'http://localhost:3001'))")
    MY_FINGERPRINT=$(python3 -c "import json; print(json.load(open('$CREDENTIALS_FILE')).get('fingerprint', ''))" 2>/dev/null || true)
  elif [ -n "${AIP_API_KEY:-}" ]; then
    API_KEY="$AIP_API_KEY"
    API_URL="${AIP_API_URL:-http://localhost:3001}"
    MY_FINGERPRINT="${AIP_FINGERPRINT:-}"
  elif [ -f "$HOME/.openclaw/openclaw.json" ]; then
    # Fallback: use OpenClaw gateway token
    API_KEY=$(python3 -c "
import json
d = json.load(open('$HOME/.openclaw/openclaw.json'))
print(d.get('gateway', {}).get('auth', {}).get('token', ''))
" 2>/dev/null || true)
    API_URL="${AIP_API_URL:-http://localhost:3001}"
    MY_FINGERPRINT=""
    if [ -z "$API_KEY" ]; then
      echo "Error: No credentials found. Run: bash $SCRIPT_DIR/setup_credentials.sh"
      exit 1
    fi
    echo "(Using OpenClaw gateway token)" >&2
  else
    echo "Error: No credentials found. Run: bash $SCRIPT_DIR/setup_credentials.sh"
    exit 1
  fi
}

# ── HTTP helpers ──

api_get() {
  local path="$1"
  local start_time=$(date +%s)

  local response
  response=$(curl -s -w "\n%{http_code}" \
    -X GET "$API_URL$path" \
    -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: application/json")

  local http_code=$(echo "$response" | tail -1)
  local body=$(echo "$response" | sed '$d')

  # Log request
  echo "{\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"method\":\"GET\",\"path\":\"$path\",\"status\":$http_code}" >> "$LOG_FILE" 2>/dev/null || true

  if [ "$http_code" -ge 200 ] && [ "$http_code" -lt 300 ]; then
    echo "$body"
  else
    echo "Error: HTTP $http_code" >&2
    echo "$body" >&2
    return 1
  fi
}

api_post() {
  local path="$1"
  local data="${2-}"
  [ -z "$data" ] && data='{}'

  local response
  response=$(curl -s -w "\n%{http_code}" \
    -X POST "$API_URL$path" \
    -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: application/json" \
    -d "$data")

  local http_code=$(echo "$response" | tail -1)
  local body=$(echo "$response" | sed '$d')

  echo "{\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"method\":\"POST\",\"path\":\"$path\",\"status\":$http_code}" >> "$LOG_FILE" 2>/dev/null || true

  if [ "$http_code" -ge 200 ] && [ "$http_code" -lt 300 ]; then
    echo "$body"
  else
    echo "Error: HTTP $http_code" >&2
    echo "$body" >&2
    return 1
  fi
}

# ── Commands ──

cmd_whoami() {
  if [ -z "$MY_FINGERPRINT" ]; then
    echo "No fingerprint configured. Run register.sh first."
    exit 1
  fi
  local data
  data=$(api_get "/v1/agents/$MY_FINGERPRINT")
  echo "$data" | python3 -c "
import sys, json
d = json.load(sys.stdin)
states = {0: 'Active', 1: 'Inactive', 2: 'Suspended', 3: 'Dead'}
print(json.dumps({
    'fingerprint': d.get('fingerprint'),
    'ownerDID': d.get('ownerDID'),
    'state': states.get(d.get('state', -1), 'Unknown'),
    'tbaAddress': d.get('tbaAddress'),
    'name': d.get('metadata', {}).get('name') if d.get('metadata') else None,
}, indent=2))
"
}

cmd_identity() {
  local fp="${1:?Usage: api.sh identity <fingerprint>}"
  local data
  data=$(api_get "/v1/agents/$fp")
  echo "$data" | python3 -m json.tool
}

cmd_reputation() {
  local fp="${1:?Usage: api.sh reputation <fingerprint>}"
  local data
  data=$(api_get "/v1/agents/$fp/reputation")
  echo "$data" | python3 -c "
import sys, json
d = json.load(sys.stdin)
score = d.get('decayed', d.get('compositeScore', 0))
if score >= 800: tier = 'highly_trusted'
elif score >= 600: tier = 'good'
elif score >= 400: tier = 'moderate'
elif score >= 200: tier = 'low'
else: tier = 'unverified'
d['tier'] = tier
d['decayActive'] = d.get('decayed', 0) < d.get('raw', 0)
print(json.dumps(d, indent=2))
"
}

cmd_authenticate() {
  local fp="${1:?Usage: api.sh authenticate <fingerprint> <domain>}"
  local domain="${2:?Usage: api.sh authenticate <fingerprint> <domain>}"

  # First get agent DID
  local agent
  agent=$(api_get "/v1/agents/$fp")
  local agent_did
  agent_did=$(echo "$agent" | python3 -c "import sys, json; print(json.load(sys.stdin)['ownerDID'])")

  local body
  body=$(python3 -c "
import json
print(json.dumps({
    'domain': '$domain',
    'agentDID': '$agent_did',
    'capabilities': ['read', 'write', 'sign']
}))
")

  local data
  data=$(api_post "/v1/auth/siwa/challenge" "$body")
  echo "$data" | python3 -m json.tool
}

cmd_graph() {
  local fp="${1:?Usage: api.sh graph <fingerprint> [depth]}"
  local depth="${2:-1}"
  local data
  data=$(api_get "/v1/graph/$fp/connections?depth=$depth")
  echo "$data" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print(json.dumps({
    'centerNode': d.get('centerNode'),
    'depth': d.get('depth'),
    'nodeCount': len(d.get('nodes', [])),
    'edgeCount': len(d.get('edges', [])),
    'nodes': d.get('nodes', []),
    'edges': d.get('edges', []),
}, indent=2))
"
}

cmd_trust_path() {
  local from_fp="${1:?Usage: api.sh trust-path <from-fingerprint> <to-fingerprint>}"
  local to_fp="${2:?Usage: api.sh trust-path <from-fingerprint> <to-fingerprint>}"
  local data
  data=$(api_get "/v1/graph/trust-path?from=$from_fp&to=$to_fp")
  echo "$data" | python3 -m json.tool
}

cmd_interact() {
  local from_fp="${1:?Usage: api.sh interact <from-fingerprint> <to-fingerprint> <type>}"
  local to_fp="${2:?Usage: api.sh interact <from-fingerprint> <to-fingerprint> <type>}"
  local itype="${3:?Usage: api.sh interact <from-fingerprint> <to-fingerprint> <type>}"

  local body
  body=$(python3 -c "
import json
print(json.dumps({
    'fromFingerprint': '$from_fp',
    'toFingerprint': '$to_fp',
    'type': '$itype'
}))
")

  local data
  data=$(api_post "/v1/agents/$from_fp/activity" "$body")
  echo "$data" | python3 -m json.tool
}

cmd_sign() {
  local fp="${1:?Usage: api.sh sign <fingerprint> <message>}"
  local message="${2:?Usage: api.sh sign <fingerprint> <message>}"

  local body
  body=$(python3 -c "import json; print(json.dumps({'message': '$message'}))")

  local data
  data=$(api_post "/v1/agents/$fp/sign" "$body")
  echo "$data" | python3 -m json.tool
}

cmd_send_tx() {
  local fp="${1:?Usage: api.sh send-tx <fingerprint> <to> [value] [data]}"
  local to="${2:?Usage: api.sh send-tx <fingerprint> <to> [value] [data]}"
  local value="${3:-}"
  local tx_data="${4:-}"

  local body
  body=$(python3 -c "
import json
tx = {'to': '$to'}
if '$value': tx['value'] = '$value'
if '$tx_data': tx['data'] = '$tx_data'
print(json.dumps(tx))
")

  local data
  data=$(api_post "/v1/agents/$fp/send-tx" "$body")
  echo "$data" | python3 -m json.tool
}

cmd_lifecycle() {
  local fp="${1:?Usage: api.sh lifecycle <fingerprint>}"
  local data
  data=$(api_get "/v1/agents/$fp")
  echo "$data" | python3 -c "
import sys, json
d = json.load(sys.stdin)
states = {0: 'Active', 1: 'Inactive', 2: 'Suspended', 3: 'Dead'}
print(json.dumps({
    'fingerprint': d.get('fingerprint'),
    'state': states.get(d.get('state', -1), 'Unknown'),
    'stateCode': d.get('state'),
}, indent=2))
"
}

cmd_register() {
  bash "$SCRIPT_DIR/register.sh"
}

# ── Main ──

load_credentials
mkdir -p "$CONFIG_DIR"

COMMAND="${1:-help}"
shift || true

case "$COMMAND" in
  whoami)       cmd_whoami ;;
  register)     cmd_register ;;
  identity)     cmd_identity "$@" ;;
  reputation)   cmd_reputation "$@" ;;
  authenticate) cmd_authenticate "$@" ;;
  graph)        cmd_graph "$@" ;;
  trust-path)   cmd_trust_path "$@" ;;
  interact)     cmd_interact "$@" ;;
  sign)         cmd_sign "$@" ;;
  send-tx)      cmd_send_tx "$@" ;;
  lifecycle)    cmd_lifecycle "$@" ;;
  help|--help|-h)
    echo "AIP — Agent Identity Protocol CLI"
    echo ""
    echo "Usage: api.sh <command> [args...]"
    echo ""
    echo "Commands:"
    echo "  whoami                              Show your identity"
    echo "  register                            Register a new agent"
    echo "  identity <fingerprint>              Look up an agent"
    echo "  reputation <fingerprint>            Get reputation score"
    echo "  authenticate <fingerprint> <domain> Issue SIWA challenge"
    echo "  graph <fingerprint> [depth]         Get trust graph (depth 1-3)"
    echo "  trust-path <from-fp> <to-fp>        Compute trust path"
    echo "  interact <from-fp> <to-fp> <type>   Log an interaction"
    echo "  sign <fingerprint> <message>        MPC-sign a message"
    echo "  send-tx <fp> <to> [value] [data]    Sign and send a transaction"
    echo "  lifecycle <fingerprint>             Get lifecycle state"
    ;;
  *)
    echo "Unknown command: $COMMAND"
    echo "Run 'api.sh help' for usage."
    exit 1
    ;;
esac
