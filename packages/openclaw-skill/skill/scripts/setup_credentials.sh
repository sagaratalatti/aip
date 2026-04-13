#!/usr/bin/env bash
# AIP Credential Setup
# Stores AIP API key and optional fingerprint to ~/.config/aip/credentials.json
# Can auto-detect OpenClaw gateway token from ~/.openclaw/openclaw.json

set -euo pipefail

CONFIG_DIR="$HOME/.config/aip"
CREDENTIALS_FILE="$CONFIG_DIR/credentials.json"
OPENCLAW_CONFIG="$HOME/.openclaw/openclaw.json"

mkdir -p "$CONFIG_DIR"

# Try to detect OpenClaw gateway token
OPENCLAW_TOKEN=""
if [ -f "$OPENCLAW_CONFIG" ]; then
  OPENCLAW_TOKEN=$(python3 -c "
import json
try:
    d = json.load(open('$OPENCLAW_CONFIG'))
    print(d.get('gateway', {}).get('auth', {}).get('token', ''))
except: pass
" 2>/dev/null || true)
fi

# Gather credentials
if [ -n "${AIP_API_KEY:-}" ]; then
  API_KEY="$AIP_API_KEY"
  echo "Using AIP_API_KEY from environment."
elif [ -n "$OPENCLAW_TOKEN" ]; then
  echo "Detected OpenClaw gateway token from ~/.openclaw/openclaw.json"
  echo -n "Use OpenClaw gateway token as AIP API key? [Y/n]: "
  read -r USE_OPENCLAW
  if [ "${USE_OPENCLAW:-Y}" = "n" ] || [ "${USE_OPENCLAW:-Y}" = "N" ]; then
    echo -n "Enter your AIP API key: "
    read -r API_KEY
  else
    API_KEY="$OPENCLAW_TOKEN"
    echo "Using OpenClaw gateway token."
  fi
else
  echo -n "Enter your AIP API key: "
  read -r API_KEY
fi

if [ -z "$API_KEY" ]; then
  echo "Error: API key is required."
  exit 1
fi

echo -n "Enter your agent fingerprint (optional, press Enter to skip): "
read -r FINGERPRINT

AIP_API_URL="${AIP_API_URL:-http://localhost:3001}"
echo -n "Enter AIP API URL [$AIP_API_URL]: "
read -r INPUT_URL
API_URL="${INPUT_URL:-$AIP_API_URL}"

# Determine token source
if [ "$API_KEY" = "$OPENCLAW_TOKEN" ] && [ -n "$OPENCLAW_TOKEN" ]; then
  TOKEN_SOURCE="openclaw-gateway"
else
  TOKEN_SOURCE="manual"
fi

# Build JSON
python3 -c "
import json
creds = {
    'apiKey': '$API_KEY',
    'apiUrl': '$API_URL',
    'tokenSource': '$TOKEN_SOURCE',
    'createdAt': '$(date -u +%Y-%m-%dT%H:%M:%SZ)'
}
if '$FINGERPRINT':
    creds['fingerprint'] = '$FINGERPRINT'
if '$TOKEN_SOURCE' == 'openclaw-gateway':
    creds['openclawConfig'] = '$OPENCLAW_CONFIG'
print(json.dumps(creds, indent=2))
" > "$CREDENTIALS_FILE"

# Restrict permissions
chmod 600 "$CREDENTIALS_FILE"

echo ""
echo "Credentials saved to $CREDENTIALS_FILE (mode 600)"
echo "API URL: $API_URL"
[ -n "$FINGERPRINT" ] && echo "Fingerprint: $FINGERPRINT"
echo ""
echo "Done. Your agent is configured."
