// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {AIPToken} from "../src/core/AIPToken.sol";
import {AIPGovernor} from "../src/governance/AIPGovernor.sol";
import {DisputeCouncil} from "../src/governance/DisputeCouncil.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {Constants} from "../src/utils/Constants.sol";

contract DeployGovernance is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        address agentReputation = vm.envAddress("AGENT_REPUTATION_ADDRESS");
        address agentLifecycle = vm.envAddress("AGENT_LIFECYCLE_ADDRESS");
        address machineRegistry = vm.envAddress("MACHINE_REGISTRY_ADDRESS");
        address treasuryAddress = vm.envOr("TREASURY_ADDRESS", deployer);

        console.log("Deployer:", deployer);
        console.log("AgentReputation:", agentReputation);
        console.log("AgentLifecycle:", agentLifecycle);
        console.log("MachineRegistry:", machineRegistry);

        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy AIPToken — full supply to deployer initially
        AIPToken token = new AIPToken(deployer);
        console.log("AIPToken deployed at:", address(token));

        // 2. Deploy TimelockController
        address[] memory emptyArray = new address[](0);
        TimelockController timelock = new TimelockController(
            Constants.TIMELOCK_MIN_DELAY,
            emptyArray,
            emptyArray,
            deployer
        );
        console.log("TimelockController deployed at:", address(timelock));

        // 3. Deploy AIPGovernor
        AIPGovernor governor = new AIPGovernor(token, timelock);
        console.log("AIPGovernor deployed at:", address(governor));

        // 4. Grant governor roles on timelock
        timelock.grantRole(timelock.PROPOSER_ROLE(), address(governor));
        timelock.grantRole(timelock.EXECUTOR_ROLE(), address(governor));
        timelock.grantRole(timelock.CANCELLER_ROLE(), address(governor));
        console.log("Granted PROPOSER, EXECUTOR, CANCELLER to Governor on Timelock");

        // 5. Deploy DisputeCouncil
        DisputeCouncil council = new DisputeCouncil(
            agentReputation,
            agentLifecycle,
            machineRegistry,
            address(token),
            treasuryAddress
        );
        console.log("DisputeCouncil deployed at:", address(council));

        // 6. Transfer DisputeCouncil admin to timelock
        council.grantRole(council.DEFAULT_ADMIN_ROLE(), address(timelock));
        council.renounceRole(council.DEFAULT_ADMIN_ROLE(), deployer);
        console.log("Transferred DisputeCouncil admin to Timelock");

        vm.stopBroadcast();

        console.log("\n=== Governance Deployment Complete ===");
        console.log("AIPToken:           ", address(token));
        console.log("TimelockController: ", address(timelock));
        console.log("AIPGovernor:        ", address(governor));
        console.log("DisputeCouncil:     ", address(council));
        console.log("\n=== Next Steps ===");
        console.log("1. Grant GOVERNANCE_ROLE to TimelockController on existing contracts");
        console.log("2. Grant GUARDIAN_ROLE to DisputeCouncil on AgentLifecycle and MachineRegistry");
        console.log("3. Renounce GOVERNANCE_ROLE and GUARDIAN_ROLE from deployer");
        console.log("4. Transfer DEFAULT_ADMIN_ROLE to TimelockController on all contracts");
        console.log("5. Distribute AIP tokens per allocation plan");
    }
}
