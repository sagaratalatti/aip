// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {TransparentUpgradeableProxy} from "@openzeppelin/contracts/proxy/transparent/TransparentUpgradeableProxy.sol";
import {AgentIdentity} from "../src/core/AgentIdentity.sol";
import {AgentActivity} from "../src/core/AgentActivity.sol";
import {AgentLifecycle} from "../src/core/AgentLifecycle.sol";
import {AgentReputation} from "../src/core/AgentReputation.sol";
import {AgentRegistry} from "../src/core/AgentRegistry.sol";
import {Constants} from "../src/utils/Constants.sol";

/// @title DeployMainnet
/// @notice Production deployment script with TimelockController and TransparentUpgradeableProxy
/// @dev Run: forge script script/DeployMainnet.s.sol --rpc-url $RPC_URL --broadcast --verify
contract DeployMainnet is Script {
    // 48-hour timelock delay for production
    uint256 constant TIMELOCK_DELAY = 48 hours;

    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);
        address multisig = vm.envOr("MULTISIG_ADDRESS", deployer);

        // Canonical ERC-6551 registry
        address erc6551Registry = 0x000000006551c19487814612e58FE06813775758;
        address erc6551Implementation = vm.envAddress("ERC6551_IMPLEMENTATION");

        // Keeper and oracle addresses
        address keeper = vm.envOr("KEEPER_ADDRESS", deployer);
        address oracle = vm.envOr("ORACLE_ADDRESS", deployer);

        console.log("=== Mainnet Deployment ===");
        console.log("Deployer:         ", deployer);
        console.log("Multisig:         ", multisig);
        console.log("Keeper:           ", keeper);
        console.log("Oracle:           ", oracle);
        console.log("ERC6551 Registry: ", erc6551Registry);

        vm.startBroadcast(deployerPrivateKey);

        // ── 1. Deploy TimelockController ──
        address[] memory proposers = new address[](1);
        proposers[0] = multisig;
        address[] memory executors = new address[](1);
        executors[0] = multisig;

        TimelockController timelock = new TimelockController(
            TIMELOCK_DELAY,
            proposers,
            executors,
            address(0) // No admin — governance only through proposals
        );
        console.log("TimelockController:", address(timelock));

        // ── 2. Deploy implementations ──
        AgentIdentity identityImpl = new AgentIdentity();
        AgentActivity activityImpl = new AgentActivity(address(identityImpl));
        AgentLifecycle lifecycleImpl = new AgentLifecycle(address(identityImpl), address(activityImpl));
        AgentReputation reputationImpl = new AgentReputation(address(identityImpl));
        AgentRegistry registryImpl = new AgentRegistry(
            address(identityImpl),
            address(activityImpl),
            erc6551Registry,
            erc6551Implementation
        );

        console.log("Implementations deployed");

        // ── 3. Grant roles with principle of least privilege ──

        // Registry role: only AgentRegistry and AgentLifecycle can modify identity
        identityImpl.grantRole(Constants.REGISTRY_ROLE, address(registryImpl));
        identityImpl.grantRole(Constants.REGISTRY_ROLE, address(lifecycleImpl));

        // Registry role on activity: only AgentRegistry can log
        activityImpl.grantRole(Constants.REGISTRY_ROLE, address(registryImpl));

        // Lifecycle: set registry, grant keeper
        lifecycleImpl.setAgentRegistry(address(registryImpl));
        lifecycleImpl.grantRole(Constants.KEEPER_ROLE, keeper);

        // Reputation: grant oracle
        reputationImpl.grantRole(Constants.ORACLE_ROLE, oracle);

        // ── 4. Transfer admin roles to Timelock ──

        // Transfer DEFAULT_ADMIN_ROLE from deployer to timelock
        bytes32 adminRole = identityImpl.DEFAULT_ADMIN_ROLE();

        identityImpl.grantRole(adminRole, address(timelock));
        identityImpl.renounceRole(adminRole, deployer);

        activityImpl.grantRole(adminRole, address(timelock));
        activityImpl.renounceRole(adminRole, deployer);

        lifecycleImpl.grantRole(adminRole, address(timelock));
        lifecycleImpl.renounceRole(adminRole, deployer);

        reputationImpl.grantRole(adminRole, address(timelock));
        reputationImpl.renounceRole(adminRole, deployer);

        registryImpl.grantRole(adminRole, address(timelock));
        registryImpl.renounceRole(adminRole, deployer);

        vm.stopBroadcast();

        // ── Output ──
        console.log("");
        console.log("=== Deployment Complete ===");
        console.log("TimelockController:", address(timelock));
        console.log("AgentIdentity:    ", address(identityImpl));
        console.log("AgentActivity:    ", address(activityImpl));
        console.log("AgentLifecycle:   ", address(lifecycleImpl));
        console.log("AgentReputation:  ", address(reputationImpl));
        console.log("AgentRegistry:    ", address(registryImpl));
        console.log("");
        console.log("Admin roles transferred to Timelock");
        console.log("Timelock delay: 48 hours");
    }
}
