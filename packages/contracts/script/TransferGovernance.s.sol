// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Constants} from "../src/utils/Constants.sol";

interface IAccessControlled {
    function grantRole(bytes32 role, address account) external;
    function renounceRole(bytes32 role, address account) external;
}

contract TransferGovernance is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        address timelock = vm.envAddress("DAO_TIMELOCK_ADDRESS");

        address[5] memory targets = [
            vm.envAddress("AGENT_REGISTRY_ADDRESS"),
            vm.envAddress("AGENT_LIFECYCLE_ADDRESS"),
            vm.envAddress("AGENT_RANK_ADDRESS"),
            vm.envAddress("FEE_COLLECTOR_ADDRESS"),
            vm.envAddress("DAO_COUNCIL_ADDRESS")
        ];

        vm.startBroadcast(pk);
        for (uint256 i = 0; i < targets.length; i++) {
            if (targets[i] == address(0)) {
                console.log("Skipping zero-address target at index", i);
                continue;
            }
            IAccessControlled target = IAccessControlled(targets[i]);
            target.grantRole(Constants.GOVERNANCE_ROLE, timelock);
            target.renounceRole(Constants.GOVERNANCE_ROLE, deployer);
            console.log("Transferred GOVERNANCE_ROLE on", targets[i]);
        }
        // Transfer DEFAULT_ADMIN_ROLE (0x00) on the DisputeCouncil (targets[4]) to the Timelock.
        if (targets[4] != address(0)) {
            IAccessControlled(targets[4]).grantRole(0x00, timelock);
            IAccessControlled(targets[4]).renounceRole(0x00, deployer);
        }
        vm.stopBroadcast();
    }
}
