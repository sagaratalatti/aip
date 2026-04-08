// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ReputationMath
/// @notice Library for weighted reputation score computation and exponential decay
library ReputationMath {
    uint256 constant PRECISION = 1e18;
    uint256 constant MAX_SCORE = 1000;

    // Weights scaled to 1e18 (sum = 1e18)
    uint256 constant W_TASK_SUCCESS = 3e17; // 0.30
    uint256 constant W_INTERACTION = 15e16; // 0.15
    uint256 constant W_TRUST_GRAPH = 2e17; // 0.20
    uint256 constant W_AGE = 1e17; // 0.10
    uint256 constant W_KYC = 15e16; // 0.15
    uint256 constant W_FRAUD_ABSENCE = 1e17; // 0.10

    /// @notice Compute a weighted reputation score from individual metrics
    /// @param taskSuccess Task success rate metric (0-1000)
    /// @param interactionVolume Interaction volume metric (0-1000)
    /// @param trustGraphScore Trust graph metric (0-1000)
    /// @param ageFactor Age factor metric (0-1000)
    /// @param kycLevel KYC verification level metric (0-1000)
    /// @param fraudAbsence Fraud absence metric (0-1000)
    /// @return The computed weighted score, capped at MAX_SCORE
    function computeScore(
        uint256 taskSuccess,
        uint256 interactionVolume,
        uint256 trustGraphScore,
        uint256 ageFactor,
        uint256 kycLevel,
        uint256 fraudAbsence
    ) internal pure returns (uint256) {
        uint256 weighted = (
            taskSuccess * W_TASK_SUCCESS + interactionVolume * W_INTERACTION + trustGraphScore * W_TRUST_GRAPH
                + ageFactor * W_AGE + kycLevel * W_KYC + fraudAbsence * W_FRAUD_ABSENCE
        ) / PRECISION;
        return weighted > MAX_SCORE ? MAX_SCORE : weighted;
    }

    /// @notice Apply exponential decay: score * e^(-lambda * daysInactive)
    /// @dev Uses a piecewise linear interpolation lookup table for gas efficiency. Lambda = 0.01.
    /// @param score The current score to decay
    /// @param daysInactive Number of days the agent has been inactive
    /// @return The decayed score
    function applyDecay(uint256 score, uint256 daysInactive) internal pure returns (uint256) {
        if (daysInactive == 0) return score;

        // Precomputed decay factors (e^(-0.01*d) * 1e18)
        // day 0:   1.000000e18
        // day 30:  0.740818e18
        // day 60:  0.548812e18
        // day 90:  0.406570e18
        // day 120: 0.301194e18
        // day 180: 0.165299e18
        // day 365: 0.025752e18

        uint256 decayFactor;
        if (daysInactive <= 30) {
            // Linear interpolation between 1.0 and 0.740818
            decayFactor = 1e18 - (daysInactive * (1e18 - 740818e12)) / 30;
        } else if (daysInactive <= 60) {
            decayFactor = 740818e12 - ((daysInactive - 30) * (740818e12 - 548812e12)) / 30;
        } else if (daysInactive <= 90) {
            decayFactor = 548812e12 - ((daysInactive - 60) * (548812e12 - 406570e12)) / 30;
        } else if (daysInactive <= 120) {
            decayFactor = 406570e12 - ((daysInactive - 90) * (406570e12 - 301194e12)) / 30;
        } else if (daysInactive <= 180) {
            decayFactor = 301194e12 - ((daysInactive - 120) * (301194e12 - 165299e12)) / 60;
        } else if (daysInactive <= 365) {
            decayFactor = 165299e12 - ((daysInactive - 180) * (165299e12 - 25752e12)) / 185;
        } else {
            decayFactor = 25752e12; // Cap at 365 days
        }

        return (score * decayFactor) / 1e18;
    }
}
