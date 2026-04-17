// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

library Constants {
    uint8 constant STATE_ACTIVE = 0;
    uint8 constant STATE_INACTIVE = 1;
    uint8 constant STATE_SUSPENDED = 2;
    uint8 constant STATE_DEAD = 3;

    uint256 constant MAX_SCORE = 1000;
    uint256 constant MIN_SCORE = 0;
    uint256 constant DECAY_LAMBDA_SCALED = 10; // 0.01 * 1000
    uint256 constant DECAY_PRECISION = 1000;

    uint256 constant DISPUTE_REVIEW_PERIOD = 72 hours;
    uint256 constant APPEAL_WINDOW = 7 days;
    uint256 constant DEFAULT_INACTIVITY_THRESHOLD = 90 days;

    bytes32 constant REGISTRY_ROLE = keccak256("REGISTRY_ROLE");
    bytes32 constant KEEPER_ROLE = keccak256("KEEPER_ROLE");
    bytes32 constant ORACLE_ROLE = keccak256("ORACLE_ROLE");
    bytes32 constant GOVERNANCE_ROLE = keccak256("GOVERNANCE_ROLE");
    bytes32 constant GUARDIAN_ROLE = keccak256("GUARDIAN_ROLE");
    bytes32 constant COUNCIL_ROLE = keccak256("COUNCIL_ROLE");
    bytes32 constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");

    uint256 constant COUNCIL_SIZE = 7;
    uint256 constant COUNCIL_QUORUM = 4;
    uint256 constant COUNCIL_VOTE_WINDOW = 48 hours;
    uint256 constant COUNCIL_TERM_LENGTH = 180 days;
    uint256 constant EMERGENCY_RATIFY_WINDOW = 24 hours;
    uint256 constant COUNCIL_MAX_MISSED_DISPUTES = 3;
    uint256 constant DISPUTE_BOND = 100e18;
    uint256 constant MIN_COUNCIL_REPUTATION = 500;

    uint256 constant GOVERNOR_VOTING_DELAY = 7200;
    uint256 constant GOVERNOR_VOTING_PERIOD = 36000;
    uint256 constant GOVERNOR_PROPOSAL_THRESHOLD = 10_000e18;
    uint256 constant GOVERNOR_QUORUM_PERCENT = 4;
    uint256 constant TIMELOCK_MIN_DELAY = 48 hours;

    uint256 constant DEFAULT_MAX_AGENTS_PER_MACHINE = 10;

    uint256 constant DEFAULT_REGISTRATION_FEE = 10e6;  // 10 USDC (6 decimals)
    uint256 constant DEFAULT_STAKE_AMOUNT = 100e6;     // 100 USDC (6 decimals)
    uint256 constant STAKE_COOLDOWN = 7 days;
    uint256 constant VERIFICATION_EXPIRY = 180 days;

    uint16 constant EMAIL_WEIGHT = 50;
    uint16 constant GOOGLE_WEIGHT = 100;
    uint16 constant X_WEIGHT = 100;
    uint16 constant INSTAGRAM_WEIGHT = 100;
    uint16 constant COINBASE_WEIGHT = 250;
    uint16 constant STAKING_WEIGHT = 400;

    uint16 constant KYC_LEVEL_1_THRESHOLD = 150;
    uint16 constant KYC_LEVEL_2_THRESHOLD = 450;
    uint16 constant KYC_LEVEL_3_THRESHOLD = 800;

    uint256 constant DEFAULT_MAX_ENDORSEMENTS = 20;
    uint256 constant DAMPING_FACTOR_SCALED = 850;   // 0.85 * 1000
    uint256 constant DAMPING_PRECISION = 1000;
}
