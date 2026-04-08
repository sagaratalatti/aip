"""Pydantic models matching the shared TypeScript types."""

from __future__ import annotations

from enum import IntEnum, Enum
from typing import Any, Optional

from pydantic import BaseModel, Field


# ── Lifecycle ──


class LifecycleState(IntEnum):
    ACTIVE = 0
    INACTIVE = 1
    SUSPENDED = 2
    DEAD = 3


# ── Agent ──


class ModelConfig(BaseModel):
    model_name: str = Field(alias="modelName")
    model_version: str = Field(alias="modelVersion")
    provider: str
    capabilities: list[str]
    parameters: Optional[dict[str, Any]] = None

    model_config = {"populate_by_name": True}


class CreateAgentInput(BaseModel):
    soul_md: str = Field(alias="soulMd")
    identity_md: str = Field(alias="identityMd")
    model_config_data: ModelConfig = Field(alias="modelConfig")
    owner_did: str = Field(alias="ownerDID")
    name: Optional[str] = None
    description: Optional[str] = None

    model_config = {"populate_by_name": True}


class AgentIdentity(BaseModel):
    fingerprint: str
    owner_did: str = Field(alias="ownerDID")
    tba_address: str = Field(alias="tbaAddress")
    token_id: str = Field(alias="tokenId")
    metadata_uri: str = Field(alias="metadataURI")
    created_at: int = Field(alias="createdAt")
    state: int
    soul_hash: str = Field(alias="soulHash")
    identity_hash: str = Field(alias="identityHash")
    model_config_hash: str = Field(alias="modelConfig")

    model_config = {"populate_by_name": True}


class AgentDetails(AgentIdentity):
    metadata: Optional[dict[str, Any]] = None
    reputation: Optional[ReputationScore] = None


# ── Reputation ──


class ReputationMetrics(BaseModel):
    task_success: int = Field(alias="taskSuccess")
    interaction_volume: int = Field(alias="interactionVolume")
    trust_graph_score: int = Field(alias="trustGraphScore")
    age_factor: int = Field(alias="ageFactor")
    kyc_level: int = Field(alias="kycLevel")
    fraud_absence: int = Field(alias="fraudAbsence")

    model_config = {"populate_by_name": True}


class ReputationScore(BaseModel):
    raw: int
    decayed: int
    last_updated: int = Field(alias="lastUpdated")
    metrics: ReputationMetrics

    model_config = {"populate_by_name": True}


# ── Auth (SIWA) ──


class SIWAChallenge(BaseModel):
    domain: str
    agent_did: str = Field(alias="agentDID")
    uri: str
    version: str
    chain_id: int = Field(alias="chainId")
    nonce: str
    issued_at: str = Field(alias="issuedAt")
    expiration_time: str = Field(alias="expirationTime")
    capabilities: list[str]
    reputation_score: int = Field(alias="reputationScore")

    model_config = {"populate_by_name": True}


class SIWAVerification(BaseModel):
    valid: bool
    agent_did: str = Field(alias="agentDID")
    fingerprint: str
    capabilities: list[str]
    reputation_score: int = Field(alias="reputationScore")
    state: int

    model_config = {"populate_by_name": True}


class AuthSession(BaseModel):
    session_id: str = Field(alias="sessionId")
    agent_did: str = Field(alias="agentDID")
    capabilities: list[str]
    expires_at: str = Field(alias="expiresAt")

    model_config = {"populate_by_name": True}


class AuthenticateParams(BaseModel):
    domain: str
    agent_did: str = Field(alias="agentDID")
    capabilities: list[str]

    model_config = {"populate_by_name": True}


# ── Graph ──


class GraphNodeType(str, Enum):
    AGENT = "agent"
    HUMAN = "human"
    SERVICE = "service"


class GraphEdgeType(str, Enum):
    SPAWNED_BY = "SPAWNED_BY"
    INTERACTED_WITH = "INTERACTED_WITH"
    OWNED_BY = "OWNED_BY"
    AUTHENTICATED_TO = "AUTHENTICATED_TO"
    DELEGATED_TO = "DELEGATED_TO"


class GraphNode(BaseModel):
    id: str
    type: GraphNodeType
    fingerprint: Optional[str] = None
    did: Optional[str] = None
    reputation_score: Optional[int] = Field(None, alias="reputationScore")

    model_config = {"populate_by_name": True}


class GraphEdge(BaseModel):
    id: str
    from_node: str = Field(alias="from")
    to_node: str = Field(alias="to")
    type: GraphEdgeType
    weight: float
    timestamp: int
    metadata: Optional[dict[str, Any]] = None

    model_config = {"populate_by_name": True}


class GraphData(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]
    depth: int
    center_node: str = Field(alias="centerNode")

    model_config = {"populate_by_name": True}


# ── Transactions ──


class TxReceipt(BaseModel):
    hash: str
    block_number: int = Field(alias="blockNumber")
    status: str
    gas_used: int = Field(alias="gasUsed")

    model_config = {"populate_by_name": True}


class PaginatedResult(BaseModel):
    items: list[dict[str, Any]]
    total: int
    offset: int
    limit: int
    has_more: bool = Field(alias="hasMore")

    model_config = {"populate_by_name": True}


# ── Signing ──


class SendTransactionParams(BaseModel):
    fingerprint: str
    to: str
    value: Optional[str] = "0"
    data: Optional[str] = "0x"

    model_config = {"populate_by_name": True}


# Resolve forward references
AgentDetails.model_rebuild()
