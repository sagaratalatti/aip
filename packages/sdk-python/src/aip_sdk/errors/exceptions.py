"""AIP SDK error types."""

from enum import Enum


class AIPErrorCode(str, Enum):
    AGENT_NOT_FOUND = "AGENT_NOT_FOUND"
    AGENT_ALREADY_EXISTS = "AGENT_ALREADY_EXISTS"
    INVALID_FINGERPRINT = "INVALID_FINGERPRINT"
    INVALID_DID = "INVALID_DID"
    INVALID_METADATA = "INVALID_METADATA"
    AGENT_SUSPENDED = "AGENT_SUSPENDED"
    AGENT_DEAD = "AGENT_DEAD"
    AGENT_INACTIVE = "AGENT_INACTIVE"

    UNAUTHORIZED = "UNAUTHORIZED"
    NONCE_EXPIRED = "NONCE_EXPIRED"
    NONCE_ALREADY_USED = "NONCE_ALREADY_USED"
    SIGNATURE_INVALID = "SIGNATURE_INVALID"
    SESSION_EXPIRED = "SESSION_EXPIRED"
    CHALLENGE_EXPIRED = "CHALLENGE_EXPIRED"

    MPC_SIGNING_FAILED = "MPC_SIGNING_FAILED"
    SESSION_KEY_EXPIRED = "SESSION_KEY_EXPIRED"
    INSUFFICIENT_THRESHOLD = "INSUFFICIENT_THRESHOLD"

    INVALID_METRIC = "INVALID_METRIC"
    SCORE_OUT_OF_RANGE = "SCORE_OUT_OF_RANGE"
    ORACLE_UNAUTHORIZED = "ORACLE_UNAUTHORIZED"

    GRAPH_DEPTH_EXCEEDED = "GRAPH_DEPTH_EXCEEDED"
    NODE_NOT_FOUND = "NODE_NOT_FOUND"

    RATE_LIMITED = "RATE_LIMITED"
    INTERNAL_ERROR = "INTERNAL_ERROR"
    CHAIN_ERROR = "CHAIN_ERROR"
    IPFS_ERROR = "IPFS_ERROR"

    KYC_REQUIRED = "KYC_REQUIRED"
    KYC_LEVEL_INSUFFICIENT = "KYC_LEVEL_INSUFFICIENT"
    AGENT_LIMIT_REACHED = "AGENT_LIMIT_REACHED"


class AIPError(Exception):
    """Base error for all AIP SDK operations."""

    def __init__(
        self,
        code: AIPErrorCode,
        message: str,
        details: dict | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.details = details


class NetworkError(AIPError):
    """Raised when a network / HTTP request fails."""

    def __init__(self, message: str, cause: Exception | None = None):
        super().__init__(AIPErrorCode.CHAIN_ERROR, message)
        self.__cause__ = cause


class AuthenticationError(AIPError):
    """Raised when authentication fails."""

    def __init__(self, message: str):
        super().__init__(AIPErrorCode.UNAUTHORIZED, message)
