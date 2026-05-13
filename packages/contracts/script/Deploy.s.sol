// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {MockToken} from "../src/MockToken.sol";

/// @notice Deploys MockToken and seeds two Anvil test accounts with tokens.
///         Run with: forge script script/Deploy.s.sol:DeployScript --rpc-url ... --broadcast
contract DeployScript is Script {
    // Anvil deterministic accounts (never use on mainnet)
    address constant ANVIL_ACCOUNT_0 = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;
    address constant ANVIL_ACCOUNT_1 = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8;
    uint256 constant SEED_AMOUNT = 10_000 * 10 ** 18; // 10 000 MOCK each

    function run() external returns (MockToken token) {
        address deployer = vm.addr(vm.envUint("PRIVATE_KEY"));
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));

        token = new MockToken(deployer);

        // Seed test accounts so they can start interacting immediately
        token.mint(ANVIL_ACCOUNT_0, SEED_AMOUNT);
        token.mint(ANVIL_ACCOUNT_1, SEED_AMOUNT);

        vm.stopBroadcast();

        console.log("MockToken deployed to:", address(token));
        console.log("Seeded account 0 (%s): 10 000 MOCK", ANVIL_ACCOUNT_0);
        console.log("Seeded account 1 (%s): 10 000 MOCK", ANVIL_ACCOUNT_1);
    }
}
