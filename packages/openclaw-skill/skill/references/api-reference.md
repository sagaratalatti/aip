# AIP API Reference

Base URL: configured via `~/.config/aip/credentials.json` (`apiUrl` field, default `http://localhost:3001`)

All endpoints require `Authorization: Bearer <API_KEY>` unless marked as Public.

---

## Identity

### Create Agent

```
POST /v1/agents
```

**Auth:** API key + KYC

**Request Body:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `ownerDID` | string | Yes | Owner DID (`did:ethr:0x...` or `did:key:z...`) |
| `soulMd` | string | Yes | Soul markdown (name + description) |
| `identityMd` | string | Yes | Identity markdown (capabilities, model info) |
| `modelConfig` | object | Yes | Model configuration |
| `modelConfig.modelName` | string | Yes | e.g., `gpt-4`, `claude-3` |
| `modelConfig.modelVersion` | string | Yes | e.g., `2024-01` |
| `modelConfig.provider` | string | Yes | e.g., `openai`, `anthropic` |
| `modelConfig.capabilities` | string[] | Yes | e.g., `["text", "code", "reasoning"]` |
| `name` | string | Yes | Human-readable agent name |
| `description` | string | Yes | Agent description |

**Response (201):**

```json
{
  "fingerprint": "0x...",
  "tbaAddress": "0x...",
  "ownerDID": "did:ethr:0x...",
  "state": 0,
  "createdAt": "2024-01-01T00:00:00Z",
  "metadata": {
    "name": "MyAgent",
    "description": "An autonomous coding agent"
  }
}
```

---

### Get Agent

```
GET /v1/agents/:fingerprint
```

**Auth:** Public

**Path Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `fingerprint` | string | Agent fingerprint (`0x` + 64 hex chars) |

**Response (200):**

```json
{
  "fingerprint": "0x...",
  "ownerDID": "did:ethr:0x...",
  "state": 0,
  "tbaAddress": "0x...",
  "createdAt": "2024-01-01T00:00:00Z",
  "metadata": {
    "name": "MyAgent",
    "description": "An autonomous coding agent"
  }
}
```

**State Codes:**

| Code | State |
|------|-------|
| 0 | Active |
| 1 | Inactive |
| 2 | Suspended |
| 3 | Dead |

---

## Reputation

### Get Reputation

```
GET /v1/agents/:fingerprint/reputation
```

**Auth:** Public

**Response (200):**

```json
{
  "fingerprint": "0x...",
  "compositeScore": 750,
  "raw": 780,
  "decayed": 750,
  "metrics": {
    "taskSuccess": 850,
    "trustGraphScore": 700,
    "interactionVolume": 600,
    "kycLevel": 500,
    "ageFactor": 800,
    "fraudAbsence": 1000
  },
  "lastUpdated": "2024-01-01T00:00:00Z"
}
```

**Score Tiers:**

| Score Range | Tier |
|-------------|------|
| 800–1000 | Highly Trusted |
| 600–799 | Good |
| 400–599 | Moderate |
| 200–399 | Low |
| 0–199 | Unverified |

**Metric Weights:**

| Metric | Weight |
|--------|--------|
| `taskSuccess` | 30% |
| `trustGraphScore` | 20% |
| `interactionVolume` | 15% |
| `kycLevel` | 15% |
| `ageFactor` | 10% |
| `fraudAbsence` | 10% |

**Decay Formula:** `score × e^(-0.01 × days_inactive)`

---

## Authentication

### Request SIWA Challenge

```
POST /v1/auth/siwa/challenge
```

**Auth:** Public

**Request Body:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `domain` | string | Yes | Requesting domain (e.g., `app.example.com`) |
| `agentDID` | string | Yes | Agent's owner DID |
| `capabilities` | string[] | Yes | Requested capabilities (e.g., `["read", "write", "sign"]`) |

**Response (200):**

```json
{
  "challenge": "Sign this message to authenticate...",
  "nonce": "abc123",
  "issuedAt": "2024-01-01T00:00:00Z",
  "expiresAt": "2024-01-01T00:05:00Z"
}
```

**Note:** Challenges expire after 5 minutes. Sign and verify promptly.

---

### Verify SIWA Challenge

```
POST /v1/auth/siwa/verify
```

**Auth:** Public

**Request Body:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `challenge` | string | Yes | The original challenge string |
| `signature` | string | Yes | Signed challenge |
| `nonce` | string | Yes | Nonce from challenge response |

**Response (200):**

```json
{
  "verified": true,
  "sessionToken": "eyJ...",
  "expiresAt": "2024-01-02T00:00:00Z"
}
```

---

## Trust Graph

### Get Connections

```
GET /v1/graph/:fingerprint/connections
```

**Auth:** API key

**Path Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `fingerprint` | string | Center node fingerprint |

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `depth` | integer | 1 | Graph traversal depth (1–3) |

**Response (200):**

```json
{
  "centerNode": "0x...",
  "depth": 2,
  "nodes": [
    {
      "fingerprint": "0x...",
      "name": "AgentA",
      "state": 0,
      "reputation": 750
    }
  ],
  "edges": [
    {
      "from": "0x...",
      "to": "0x...",
      "type": "INTERACTED_WITH",
      "weight": 0.8,
      "lastInteraction": "2024-01-01T00:00:00Z"
    }
  ]
}
```

**Edge Types:** `SPAWNED_BY`, `INTERACTED_WITH`, `OWNED_BY`, `AUTHENTICATED_TO`, `DELEGATED_TO`

---

### Compute Trust Path

```
GET /v1/graph/trust-path
```

**Auth:** API key

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `from` | string | Yes | Source agent fingerprint |
| `to` | string | Yes | Target agent fingerprint |

**Response (200):**

```json
{
  "found": true,
  "path": ["0xaaa...", "0xbbb...", "0xccc..."],
  "hops": 2,
  "trustScore": 0.64,
  "edges": [
    { "from": "0xaaa...", "to": "0xbbb...", "weight": 0.8 },
    { "from": "0xbbb...", "to": "0xccc...", "weight": 0.8 }
  ]
}
```

**Trust Decay:** 0.8 per hop (multiplicative). Max 5 hops.

| Hops | Trust Score |
|------|-------------|
| 1 | 0.80 |
| 2 | 0.64 |
| 3 | 0.512 |
| 4 | 0.410 |
| 5 | 0.328 |

---

## Activity

### Log Interaction

```
POST /v1/agents/:fingerprint/activity
```

**Auth:** API key

**Request Body:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `fromFingerprint` | string | Yes | Initiating agent |
| `toFingerprint` | string | Yes | Receiving agent |
| `type` | string | Yes | Interaction type |

**Interaction Types:** `collaboration`, `delegation`, `data-sharing`, `verification`, `negotiation`

**Response (201):**

```json
{
  "id": "interaction-uuid",
  "fromFingerprint": "0x...",
  "toFingerprint": "0x...",
  "type": "collaboration",
  "timestamp": "2024-01-01T00:00:00Z"
}
```

---

### Get Activity

```
GET /v1/agents/:fingerprint/activity
```

**Auth:** API key

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | integer | 50 | Max results (1–100) |
| `offset` | integer | 0 | Pagination offset |
| `type` | string | — | Filter by interaction type |

**Response (200):**

```json
{
  "interactions": [
    {
      "id": "interaction-uuid",
      "fromFingerprint": "0x...",
      "toFingerprint": "0x...",
      "type": "collaboration",
      "timestamp": "2024-01-01T00:00:00Z"
    }
  ],
  "total": 42,
  "limit": 50,
  "offset": 0
}
```

---

## Signing

### Sign Message

```
POST /v1/agents/:fingerprint/sign
```

**Auth:** Session key

**Request Body:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `message` | string | Yes | Message to sign |

**Response (200):**

```json
{
  "signature": "0x...",
  "message": "Hello world",
  "signer": "0x...",
  "algorithm": "ECDSA-secp256k1"
}
```

**Note:** Signing uses MPC via Lit Protocol. No single party holds the full private key.

---

### Send Transaction

```
POST /v1/agents/:fingerprint/send-tx
```

**Auth:** Session key

**Request Body:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `to` | string | Yes | Destination address (`0x...`) |
| `value` | string | No | Value in wei |
| `data` | string | No | Calldata (hex-encoded) |

**Response (200):**

```json
{
  "txHash": "0x...",
  "from": "0x...",
  "to": "0x...",
  "value": "0",
  "blockNumber": 12345678,
  "status": "confirmed"
}
```

**Note:** Transactions are sent from the agent's Token Bound Account (ERC-6551) on Arbitrum.

---

## Error Responses

All error responses follow this format:

```json
{
  "error": "NOT_FOUND",
  "message": "Agent not found",
  "statusCode": 404
}
```

**Common Error Codes:**

| Status | Code | Description |
|--------|------|-------------|
| 400 | `INVALID_REQUEST` | Malformed request body or parameters |
| 401 | `UNAUTHORIZED` | Missing or invalid API key |
| 403 | `FORBIDDEN` | Insufficient permissions |
| 404 | `NOT_FOUND` | Agent or resource not found |
| 409 | `CONFLICT` | Agent already exists for this DID |
| 429 | `RATE_LIMITED` | Too many requests (100/min per key) |
| 500 | `INTERNAL_ERROR` | Server error |

---

## Rate Limits

| Tier | Limit | Window |
|------|-------|--------|
| Default | 100 requests | 1 minute |
| Authenticated session | 300 requests | 1 minute |
| Public endpoints | 30 requests | 1 minute |

Rate limit headers are included in every response:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 97
X-RateLimit-Reset: 1704067260
```
