// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title MockToken
/// @notice Standard ERC20 for local development and MVP testing.
///         Includes an owner-only mint and a public faucet with cooldown.
contract MockToken is ERC20, Ownable {
    uint256 public constant FAUCET_AMOUNT = 1_000 * 10 ** 18; // 1 000 MOCK per drip
    uint256 public constant FAUCET_COOLDOWN = 1 hours;

    mapping(address => uint256) public lastFaucetTime;

    error FaucetCooldown(uint256 availableAt);

    constructor(address initialOwner) ERC20("Mock Token", "MOCK") Ownable(initialOwner) {
        _mint(initialOwner, 1_000_000 * 10 ** 18); // 1M MOCK to deployer
    }

    /// @notice Mint tokens to any address. Owner only.
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /// @notice Public faucet — drips 1 000 MOCK per address per hour.
    function faucet() external {
        uint256 available = lastFaucetTime[msg.sender] + FAUCET_COOLDOWN;
        if (block.timestamp < available) revert FaucetCooldown(available);
        lastFaucetTime[msg.sender] = block.timestamp;
        _mint(msg.sender, FAUCET_AMOUNT);
    }
}
