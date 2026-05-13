// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console} from "forge-std/Test.sol";
import {MockToken} from "../src/MockToken.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract MockTokenTest is Test {
    MockToken public token;
    address public owner = makeAddr("owner");
    address public alice = makeAddr("alice");
    address public bob = makeAddr("bob");

    function setUp() public {
        vm.warp(1_000_000); // ensure block.timestamp is well above any faucet cooldown threshold
        vm.prank(owner);
        token = new MockToken(owner);
    }

    // ── Basic metadata ─────────────────────────────────────────────────────────

    function test_name() public view {
        assertEq(token.name(), "Mock Token");
    }

    function test_symbol() public view {
        assertEq(token.symbol(), "MOCK");
    }

    function test_decimals() public view {
        assertEq(token.decimals(), 18);
    }

    // ── Initial state ──────────────────────────────────────────────────────────

    function test_initialSupply() public view {
        assertEq(token.totalSupply(), 1_000_000 * 10 ** 18);
    }

    function test_initialOwnerBalance() public view {
        assertEq(token.balanceOf(owner), 1_000_000 * 10 ** 18);
    }

    function test_owner() public view {
        assertEq(token.owner(), owner);
    }

    // ── Mint (owner only) ──────────────────────────────────────────────────────

    function test_mint_byOwner() public {
        vm.prank(owner);
        token.mint(alice, 500 * 10 ** 18);
        assertEq(token.balanceOf(alice), 500 * 10 ** 18);
    }

    function test_mint_revertsForNonOwner() public {
        vm.prank(alice);
        vm.expectRevert();
        token.mint(alice, 500 * 10 ** 18);
    }

    // ── Transfer ───────────────────────────────────────────────────────────────

    function test_transfer() public {
        vm.prank(owner);
        token.transfer(alice, 100 * 10 ** 18);
        assertEq(token.balanceOf(alice), 100 * 10 ** 18);
    }

    function test_transfer_emitsEvent() public {
        vm.prank(owner);
        vm.expectEmit(true, true, false, true);
        emit IERC20.Transfer(owner, alice, 100 * 10 ** 18);
        token.transfer(alice, 100 * 10 ** 18);
    }

    // ── Approve / transferFrom ─────────────────────────────────────────────────

    function test_approve_and_transferFrom() public {
        vm.prank(owner);
        token.approve(alice, 200 * 10 ** 18);
        assertEq(token.allowance(owner, alice), 200 * 10 ** 18);

        vm.prank(alice);
        token.transferFrom(owner, bob, 150 * 10 ** 18);
        assertEq(token.balanceOf(bob), 150 * 10 ** 18);
        assertEq(token.allowance(owner, alice), 50 * 10 ** 18);
    }

    // ── Faucet ─────────────────────────────────────────────────────────────────

    function test_faucet() public {
        vm.prank(alice);
        token.faucet();
        assertEq(token.balanceOf(alice), token.FAUCET_AMOUNT());
    }

    function test_faucet_revertsOnCooldown() public {
        vm.prank(alice);
        token.faucet();
        vm.prank(alice);
        vm.expectRevert();
        token.faucet();
    }

    function test_faucet_worksAfterCooldown() public {
        vm.prank(alice);
        token.faucet();
        vm.warp(block.timestamp + token.FAUCET_COOLDOWN() + 1);
        vm.prank(alice);
        token.faucet();
        assertEq(token.balanceOf(alice), token.FAUCET_AMOUNT() * 2);
    }

    function test_faucet_differntUsersIndependent() public {
        vm.prank(alice);
        token.faucet();
        vm.prank(bob);
        token.faucet(); // bob has separate cooldown
        assertEq(token.balanceOf(bob), token.FAUCET_AMOUNT());
    }

    // ── Fuzz ───────────────────────────────────────────────────────────────────

    function testFuzz_mint(address to, uint96 amount) public {
        vm.assume(to != address(0));
        vm.prank(owner);
        token.mint(to, amount);
        assertGe(token.balanceOf(to), amount);
    }

    function testFuzz_transfer(uint96 amount) public {
        vm.assume(amount <= 1_000_000 * 10 ** 18);
        vm.prank(owner);
        token.transfer(alice, amount);
        assertEq(token.balanceOf(alice), amount);
    }
}
