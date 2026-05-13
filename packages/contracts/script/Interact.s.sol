// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {MockToken} from "../src/MockToken.sol";

/// @notice Quick smoke test — call faucet and check balance.
///         Usage: forge script script/Interact.s.sol:InteractScript --rpc-url $RPC_URL --broadcast
contract InteractScript is Script {
    function run() external {
        MockToken token = MockToken(vm.envAddress("TOKEN_ADDRESS"));
        address caller = vm.addr(vm.envUint("PRIVATE_KEY"));

        console.log("MockToken at:", address(token));
        console.log("Balance before faucet:", token.balanceOf(caller));

        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        token.faucet();
        vm.stopBroadcast();

        console.log("Balance after faucet:", token.balanceOf(caller));
    }
}
