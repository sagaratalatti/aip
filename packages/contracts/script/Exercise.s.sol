// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {IAgentRegistry} from "../src/interfaces/IAgentRegistry.sol";
import {IAgentRank} from "../src/interfaces/IAgentRank.sol";
import {IAgentReputation} from "../src/interfaces/IAgentReputation.sol";

/// @title Exercise
/// @notice End-to-end smoke test: register 4 agents, endorse, commit ranks, revoke, bump reputation metrics
contract Exercise is Script {
    // Anvil default private keys (well-known, safe for local only)
    uint256 constant PK0 = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;
    uint256 constant PK1 = 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d;
    uint256 constant PK2 = 0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a;
    uint256 constant PK3 = 0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6;
    uint256 constant PK4 = 0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a;

    function run() external {
        address registryAddr = vm.envAddress("AGENT_REGISTRY");
        address rankAddr = vm.envAddress("AGENT_RANK");
        address reputationAddr = vm.envAddress("AGENT_REPUTATION");

        IAgentRegistry registry = IAgentRegistry(registryAddr);
        IAgentRank rank = IAgentRank(rankAddr);
        IAgentReputation reputation = IAgentReputation(reputationAddr);

        bytes32[] memory fps = new bytes32[](4);
        uint256[4] memory keys = [PK1, PK2, PK3, PK4];
        string[4] memory names = ["alpha", "beta", "gamma", "delta"];

        // --- Phase 1: deployer (REGISTRAR_ROLE) mints 4 NFTs to distinct EOAs ---
        for (uint256 i = 0; i < 4; i++) {
            address owner = vm.addr(keys[i]);
            vm.startBroadcast(PK0);
            fps[i] = registry.createAgentFor(
                owner,
                keccak256(abi.encodePacked("soul-", names[i])),
                keccak256(abi.encodePacked("ident-", names[i])),
                keccak256(abi.encodePacked("model-", names[i])),
                _toDID(owner),
                keccak256(abi.encodePacked("salt-", names[i])),
                string.concat("ipfs://test/", names[i])
            );
            vm.stopBroadcast();
            console.log("Agent", names[i], "registered. FP:");
            console.logBytes32(fps[i]);
        }

        // --- Phase 2: endorse — each agent endorses the next 2 (ring topology) ---
        //   alpha -> beta, gamma
        //   beta  -> gamma, delta
        //   gamma -> delta, alpha
        //   delta -> alpha, beta
        for (uint256 i = 0; i < 4; i++) {
            vm.startBroadcast(keys[i]);
            rank.endorse(fps[i], fps[(i + 1) % 4]);
            rank.endorse(fps[i], fps[(i + 2) % 4]);
            vm.stopBroadcast();
        }
        console.log("");
        console.log("--- After endorsement round ---");
        for (uint256 i = 0; i < 4; i++) {
            console.log(names[i], "incoming endorsements:", rank.getIncomingEndorsementCount(fps[i]));
        }

        // --- Phase 3: reputation metric bumps (ORACLE_ROLE = deployer PK0) ---
        // Metrics 0..5 interpretation varies; for the smoke test we treat them as
        // five positive signals plus one negative penalty metric.
        vm.startBroadcast(PK0);
        for (uint256 i = 0; i < 4; i++) {
            for (uint256 m = 0; m < 5; m++) {
                reputation.updateScore(fps[i], m, 800 + i * 20 + m);
            }
        }
        // Penalty metric: agent[3] (delta) gets a higher penalty (worse rep)
        reputation.updateScore(fps[3], 5, 300);
        vm.stopBroadcast();

        console.log("");
        console.log("--- Raw reputation scores ---");
        for (uint256 i = 0; i < 4; i++) {
            console.log(names[i], "reputation:", reputation.getScore(fps[i]));
        }

        // --- Phase 4: oracle commits AgentRank scores ---
        uint256[] memory ranks = new uint256[](4);
        ranks[0] = 920; // alpha
        ranks[1] = 850; // beta
        ranks[2] = 780; // gamma
        ranks[3] = 450; // delta (decreased due to penalty)
        vm.startBroadcast(PK0);
        rank.batchUpdateRanks(fps, ranks, 1);
        vm.stopBroadcast();

        console.log("");
        console.log("--- AgentRank scores (epoch 1) ---");
        for (uint256 i = 0; i < 4; i++) {
            console.log(names[i], "rank:", rank.getRank(fps[i]));
        }

        // --- Phase 5: revoke endorsement (decrease reputation signal) ---
        // alpha revokes its endorsement of delta (fps[3] via (0+2)%4 was gamma; delta is fps[3])
        // Actually alpha endorsed beta(1) and gamma(2). To revoke a link to delta we need a different endorser.
        // gamma endorsed delta and alpha. Revoke gamma -> delta.
        vm.startBroadcast(keys[2]); // gamma's key
        rank.revokeEndorsement(fps[2], fps[3]);
        vm.stopBroadcast();

        console.log("");
        console.log("--- After gamma revokes endorsement of delta ---");
        for (uint256 i = 0; i < 4; i++) {
            console.log(names[i], "incoming endorsements:", rank.getIncomingEndorsementCount(fps[i]));
        }

        // --- Phase 6: oracle re-commits with lower delta rank ---
        ranks[0] = 940;
        ranks[1] = 870;
        ranks[2] = 800;
        ranks[3] = 380; // delta drops further
        vm.startBroadcast(PK0);
        rank.batchUpdateRanks(fps, ranks, 2);
        vm.stopBroadcast();

        console.log("");
        console.log("--- AgentRank scores (epoch 2) ---");
        for (uint256 i = 0; i < 4; i++) {
            console.log(names[i], "rank:", rank.getRank(fps[i]));
        }

        console.log("");
        console.log("=== Exercise complete ===");
        console.log("Registered 4 agents, exchanged 8 endorsements, revoked 1, committed 2 rank epochs.");
    }

    function _toDID(address addr) internal pure returns (string memory) {
        return string.concat("did:ethr:", _toHexString(addr));
    }

    function _toHexString(address a) internal pure returns (string memory) {
        bytes memory buf = new bytes(42);
        buf[0] = "0";
        buf[1] = "x";
        bytes20 ab = bytes20(a);
        bytes memory hexChars = "0123456789abcdef";
        for (uint256 i = 0; i < 20; i++) {
            buf[2 + i * 2] = hexChars[uint8(ab[i]) >> 4];
            buf[3 + i * 2] = hexChars[uint8(ab[i]) & 0xf];
        }
        return string(buf);
    }
}
