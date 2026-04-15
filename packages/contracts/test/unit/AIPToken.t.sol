// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AIPToken} from "../../src/core/AIPToken.sol";

contract AIPTokenTest is Test {
    AIPToken public token;

    address public treasury = makeAddr("treasury");
    address public alice = makeAddr("alice");
    address public bob = makeAddr("bob");

    function setUp() public {
        token = new AIPToken(treasury);
    }

    // ──────────────────────────────────────────────
    // Constructor Tests
    // ──────────────────────────────────────────────

    function test_constructor_mintsFullSupplyToHolder() public view {
        assertEq(token.totalSupply(), token.MAX_SUPPLY());
        assertEq(token.balanceOf(treasury), token.MAX_SUPPLY());
    }

    function test_constructor_setsNameAndSymbol() public view {
        assertEq(token.name(), "AIP Token");
        assertEq(token.symbol(), "AIP");
    }

    function test_constructor_maxSupplyIs100Million() public view {
        assertEq(token.MAX_SUPPLY(), 100_000_000e18);
    }

    // ──────────────────────────────────────────────
    // Transfer Tests
    // ──────────────────────────────────────────────

    function test_transfer_works() public {
        vm.prank(treasury);
        token.transfer(alice, 1000e18);
        assertEq(token.balanceOf(alice), 1000e18);
    }

    // ──────────────────────────────────────────────
    // Delegation Tests
    // ──────────────────────────────────────────────

    function test_delegate_activatesVotingPower() public {
        vm.prank(treasury);
        token.transfer(alice, 1000e18);

        assertEq(token.getVotes(alice), 0);

        vm.prank(alice);
        token.delegate(alice);

        assertEq(token.getVotes(alice), 1000e18);
    }

    function test_delegate_toAnotherAddress() public {
        vm.prank(treasury);
        token.transfer(alice, 1000e18);

        vm.prank(alice);
        token.delegate(bob);

        assertEq(token.getVotes(alice), 0);
        assertEq(token.getVotes(bob), 1000e18);
    }

    function test_delegate_checkpointsWork() public {
        // Start at a known block
        vm.roll(10);

        vm.prank(treasury);
        token.transfer(alice, 1000e18);

        vm.prank(alice);
        token.delegate(alice);

        // Snapshot votes at block 10 — delegate checkpoint created here
        // Advance to block 11 and add more tokens
        vm.roll(11);
        vm.prank(treasury);
        token.transfer(alice, 500e18);

        // Advance past the transfer so past lookup at block 10 is strictly in the past
        vm.roll(12);

        // blockBefore is 10; at block 12 we can look back to block 10
        assertEq(token.getPastVotes(alice, 10), 1000e18);
        assertEq(token.getVotes(alice), 1500e18);
    }

    // ──────────────────────────────────────────────
    // No Mint After Deploy Tests
    // ──────────────────────────────────────────────

    function test_noMintFunction() public view {
        // AIPToken has no public mint — total supply is fixed at construction
        assertEq(token.totalSupply(), token.MAX_SUPPLY());
    }

    // ──────────────────────────────────────────────
    // Permit Tests
    // ──────────────────────────────────────────────

    function test_permit_allowsGaslessDelegation() public {
        uint256 aliceKey = 0xa11ce;
        address aliceAddr = vm.addr(aliceKey);

        vm.prank(treasury);
        token.transfer(aliceAddr, 1000e18);

        uint256 nonce = token.nonces(aliceAddr);
        uint256 deadline = block.timestamp + 1 hours;
        uint256 amount = 1000e18;

        bytes32 permitHash = keccak256(
            abi.encodePacked(
                "\x19\x01",
                token.DOMAIN_SEPARATOR(),
                keccak256(
                    abi.encode(
                        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"),
                        aliceAddr,
                        bob,
                        amount,
                        nonce,
                        deadline
                    )
                )
            )
        );

        (uint8 v, bytes32 r, bytes32 s) = vm.sign(aliceKey, permitHash);
        token.permit(aliceAddr, bob, amount, deadline, v, r, s);

        assertEq(token.allowance(aliceAddr, bob), amount);
    }
}
