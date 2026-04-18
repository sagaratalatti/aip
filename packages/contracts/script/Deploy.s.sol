// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {AgentIdentity} from "../src/core/AgentIdentity.sol";
import {AgentActivity} from "../src/core/AgentActivity.sol";
import {AgentLifecycle} from "../src/core/AgentLifecycle.sol";
import {AgentReputation} from "../src/core/AgentReputation.sol";
import {AgentRegistry} from "../src/core/AgentRegistry.sol";
import {AgentRank} from "../src/core/AgentRank.sol";
import {Constants} from "../src/utils/Constants.sol";

/// @title Deploy
/// @notice Deployment script for the Agent Identity Protocol contracts
contract Deploy is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        // ERC-6551 registry and implementation addresses (set via env or use zero for testing)
        address erc6551Registry = vm.envOr("ERC6551_REGISTRY", address(0));
        address erc6551Implementation = vm.envOr("ERC6551_IMPLEMENTATION", address(0));

        console.log("Deployer:", deployer);
        console.log("ERC6551 Registry:", erc6551Registry);
        console.log("ERC6551 Implementation:", erc6551Implementation);

        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy AgentIdentity
        AgentIdentity agentIdentity = new AgentIdentity();
        console.log("AgentIdentity deployed at:", address(agentIdentity));

        // 2. Deploy AgentActivity
        AgentActivity agentActivity = new AgentActivity(address(agentIdentity));
        console.log("AgentActivity deployed at:", address(agentActivity));

        // 3. Deploy AgentLifecycle
        AgentLifecycle agentLifecycle = new AgentLifecycle(address(agentIdentity), address(agentActivity));
        console.log("AgentLifecycle deployed at:", address(agentLifecycle));

        // 4. Deploy AgentReputation
        AgentReputation agentReputation = new AgentReputation(address(agentIdentity));
        console.log("AgentReputation deployed at:", address(agentReputation));

        // 5. Deploy AgentRegistry
        AgentRegistry agentRegistry =
            new AgentRegistry(address(agentIdentity), address(agentActivity), erc6551Registry, erc6551Implementation);
        console.log("AgentRegistry deployed at:", address(agentRegistry));

        // 6. Grant REGISTRY_ROLE to AgentRegistry on AgentIdentity
        agentIdentity.grantRole(Constants.REGISTRY_ROLE, address(agentRegistry));
        console.log("Granted REGISTRY_ROLE to AgentRegistry on AgentIdentity");

        // 7. Grant REGISTRY_ROLE to AgentLifecycle on AgentIdentity (for setState)
        agentIdentity.grantRole(Constants.REGISTRY_ROLE, address(agentLifecycle));
        console.log("Granted REGISTRY_ROLE to AgentLifecycle on AgentIdentity");

        // 8. Grant REGISTRY_ROLE to AgentRegistry on AgentActivity
        agentActivity.grantRole(Constants.REGISTRY_ROLE, address(agentRegistry));
        console.log("Granted REGISTRY_ROLE to AgentRegistry on AgentActivity");

        // 9. Set AgentRegistry on AgentLifecycle
        agentLifecycle.setAgentRegistry(address(agentRegistry));
        console.log("Set AgentRegistry on AgentLifecycle");

        // 10. Grant KEEPER_ROLE to deployer on AgentLifecycle (for testing)
        agentLifecycle.grantRole(Constants.KEEPER_ROLE, deployer);
        console.log("Granted KEEPER_ROLE to deployer on AgentLifecycle");

        // 11. Grant ORACLE_ROLE to deployer on AgentReputation (for testing)
        agentReputation.grantRole(Constants.ORACLE_ROLE, deployer);
        console.log("Granted ORACLE_ROLE to deployer on AgentReputation");

        // 11b. Grant REGISTRAR_ROLE to deployer on AgentRegistry (for testing)
        agentRegistry.grantRole(Constants.REGISTRAR_ROLE, deployer);
        console.log("Granted REGISTRAR_ROLE to deployer on AgentRegistry");

        // 12. Deploy AgentRank
        AgentRank agentRank = new AgentRank(address(agentIdentity), address(agentRegistry));
        console.log("AgentRank deployed at:", address(agentRank));

        // 13. Grant ORACLE_ROLE to deployer on AgentRank (for testing)
        agentRank.grantRole(Constants.ORACLE_ROLE, deployer);
        console.log("Granted ORACLE_ROLE to deployer on AgentRank");

        vm.stopBroadcast();

        console.log("");
        console.log("=== Deployment Complete ===");
        console.log("AgentIdentity:   ", address(agentIdentity));
        console.log("AgentActivity:   ", address(agentActivity));
        console.log("AgentLifecycle:  ", address(agentLifecycle));
        console.log("AgentReputation: ", address(agentReputation));
        console.log("AgentRegistry:   ", address(agentRegistry));
        console.log("AgentRank:       ", address(agentRank));
    }
}
