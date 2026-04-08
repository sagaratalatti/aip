"""AIP SDK -- Agent Identity Protocol for Python."""

from .client import AIPClient
from .errors.exceptions import (
    AIPError,
    AIPErrorCode,
    AuthenticationError,
    NetworkError,
)
from .types.models import (
    AgentDetails,
    AgentIdentity,
    AuthenticateParams,
    AuthSession,
    CreateAgentInput,
    GraphData,
    GraphEdge,
    GraphEdgeType,
    GraphNode,
    GraphNodeType,
    LifecycleState,
    ModelConfig,
    PaginatedResult,
    ReputationMetrics,
    ReputationScore,
    SendTransactionParams,
    SIWAChallenge,
    SIWAVerification,
    TxReceipt,
)
from .utils.did import is_valid_did, parse_did, validate_did
from .utils.fingerprint import (
    compute_identity_hash,
    compute_model_config_hash,
    compute_soul_hash,
)

__version__ = "0.1.0"

__all__ = [
    # Client
    "AIPClient",
    # Errors
    "AIPError",
    "AIPErrorCode",
    "AuthenticationError",
    "NetworkError",
    # Models
    "AgentDetails",
    "AgentIdentity",
    "AuthenticateParams",
    "AuthSession",
    "CreateAgentInput",
    "GraphData",
    "GraphEdge",
    "GraphEdgeType",
    "GraphNode",
    "GraphNodeType",
    "LifecycleState",
    "ModelConfig",
    "PaginatedResult",
    "ReputationMetrics",
    "ReputationScore",
    "SendTransactionParams",
    "SIWAChallenge",
    "SIWAVerification",
    "TxReceipt",
    # Utilities
    "compute_identity_hash",
    "compute_model_config_hash",
    "compute_soul_hash",
    "is_valid_did",
    "parse_did",
    "validate_did",
]
