// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {AIPToken} from "../src/core/AIPToken.sol";

contract DaoExercise is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address acct1 = vm.envAddress("DAO_SEED_ACCOUNT_1");
        address acct2 = vm.envAddress("DAO_SEED_ACCOUNT_2");
        address acct3 = vm.envAddress("DAO_SEED_ACCOUNT_3");
        AIPToken token = AIPToken(vm.envAddress("DAO_TOKEN_ADDRESS"));

        vm.startBroadcast(pk);
        token.transfer(acct1, 1_000_000e18);
        token.transfer(acct2, 1_000_000e18);
        token.transfer(acct3, 1_000_000e18);
        vm.stopBroadcast();

        console.log("Seeded 1M AIP each to 3 accounts");
    }
}
