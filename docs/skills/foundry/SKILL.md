---
name: foundry
description: >
  Writing, testing, deploying Solidity contracts with Foundry. forge, cast, anvil.
  Covers OpenZeppelin patterns, test cheatcodes, fuzz testing, deploy scripts,
  common security patterns, and gotchas.
docs:
  - https://book.getfoundry.sh
  - https://docs.soliditylang.org/en/v0.8.24/
  - https://docs.openzeppelin.com/contracts/5.x/
---

# Foundry + Solidity — Best Practices

## Reference docs
- Foundry book: https://book.getfoundry.sh
- Solidity 0.8.x: https://docs.soliditylang.org/en/v0.8.24/
- Forge cheatcodes: https://book.getfoundry.sh/cheatcodes/
- cast reference: https://book.getfoundry.sh/reference/cast/
- OpenZeppelin v5: https://docs.openzeppelin.com/contracts/5.x/
- OZ API reference: https://docs.openzeppelin.com/contracts/5.x/api/token/erc20
- Useful patterns: https://github.com/dragonfly-xyz/useful-solidity-patterns

When unsure about any API — check the docs above. Do not guess.

---

## Contract structure

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract MockToken is ERC20, Ownable {
    uint256 public constant FAUCET_AMOUNT = 1_000 * 10 ** 18;
    uint256 public constant FAUCET_COOLDOWN = 1 hours;

    mapping(address => uint256) public lastFaucetTime;

    error FaucetCooldown(uint256 availableAt);

    constructor(address initialOwner)
        ERC20("Mock Token", "MOCK")
        Ownable(initialOwner)
    {
        _mint(initialOwner, 1_000_000 * 10 ** 18);
    }

    /// @notice Owner-only mint for seeding accounts.
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /// @notice Self-serve faucet — 1 000 MOCK per address per hour.
    function faucet() external {
        uint256 available = lastFaucetTime[msg.sender] + FAUCET_COOLDOWN;
        if (block.timestamp < available) revert FaucetCooldown(available);
        lastFaucetTime[msg.sender] = block.timestamp;
        _mint(msg.sender, FAUCET_AMOUNT);
    }
}
```

---

## OpenZeppelin patterns

### ERC20
```solidity
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
// Gives: name(), symbol(), decimals() (18), totalSupply(), balanceOf(), transfer(),
//        transferFrom(), approve(), allowance(), _mint(), _burn()

// Useful extensions:
import {ERC20Burnable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import {ERC20Permit}   from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {ERC20Votes}    from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
```

### Access control
```solidity
// Simple: single owner
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
constructor(address initialOwner) Ownable(initialOwner) {}
function adminThing() external onlyOwner { ... }

// Roles: multiple named roles
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
constructor() { _grantRole(DEFAULT_ADMIN_ROLE, msg.sender); }
function mint(...) external onlyRole(MINTER_ROLE) { ... }
```

### ReentrancyGuard
```solidity
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
contract Vault is ReentrancyGuard {
    function withdraw(uint256 amount) external nonReentrant {
        // safe — blocks re-entrance
    }
}
```

### SafeERC20 (when calling external tokens)
```solidity
import {SafeERC20, IERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
contract Staking {
    using SafeERC20 for IERC20;
    function stake(IERC20 token, uint256 amount) external {
        token.safeTransferFrom(msg.sender, address(this), amount); // reverts cleanly
    }
}
```

### Installing OpenZeppelin
```bash
cd packages/contracts
forge install OpenZeppelin/openzeppelin-contracts
# adds to lib/ and remappings.txt
```

---

## Security patterns

### Checks-Effects-Interactions (CEI) — always
```solidity
function withdraw(uint256 amount) external {
    // 1. Checks
    if (balances[msg.sender] < amount) revert InsufficientBalance(amount, balances[msg.sender]);
    // 2. Effects
    balances[msg.sender] -= amount;
    // 3. Interactions — last, after all state changes
    (bool ok,) = msg.sender.call{value: amount}("");
    if (!ok) revert TransferFailed();
}
```

### Custom errors (always, never revert strings)
```solidity
// Bad — wastes gas, no structured data
require(msg.sender == owner, "Not owner");

// Good
error NotOwner();
error InsufficientBalance(uint256 required, uint256 available);
if (msg.sender != owner) revert NotOwner();
```

### Events — emit for every state change
```solidity
event Transfer(address indexed from, address indexed to, uint256 value);
// Index addresses, IDs — not strings or bytes (expensive)
// ERC20 Transfer/Approval are emitted automatically by OZ
```

### NatSpec all public/external functions
```solidity
/// @notice Mints tokens to an address. Owner only.
/// @param to   Recipient address.
/// @param amount Amount in wei (18 decimals).
function mint(address to, uint256 amount) external onlyOwner { ... }
```

---

## Test patterns

### Setup
```solidity
// test/MockToken.t.sol
import {Test, console} from "forge-std/Test.sol";
import {MockToken} from "../src/MockToken.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract MockTokenTest is Test {
    MockToken token;
    address owner;
    address alice;
    address bob;

    function setUp() public {
        // CRITICAL: warp past zero if your contract checks block.timestamp
        // e.g. cooldown logic will underflow/revert at timestamp 1
        vm.warp(1_000_000);

        owner = makeAddr("owner");
        alice = makeAddr("alice");
        bob   = makeAddr("bob");

        vm.prank(owner);
        token = new MockToken(owner);
    }
}
```

### Event assertions — use IERC20.Transfer, not MyToken.Transfer
```solidity
// WRONG — ERC20 Transfer is defined on IERC20, not the child contract
emit MockToken.Transfer(owner, alice, 100e18);

// CORRECT
vm.expectEmit(true, true, false, true);
emit IERC20.Transfer(owner, alice, 100e18);
token.transfer(alice, 100e18);
```

### Revert assertions
```solidity
// Custom error
vm.expectRevert(abi.encodeWithSelector(MockToken.FaucetCooldown.selector, expectedTs));
token.faucet();

// Custom error with no args
vm.expectRevert(MockToken.NotOwner.selector);

// OZ Ownable error
vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
vm.prank(alice);
token.mint(bob, 1e18);
```

### Time-based tests
```solidity
function test_faucet_respectsCooldown() public {
    vm.prank(alice);
    token.faucet(); // succeeds

    // Still in cooldown
    vm.expectRevert(
        abi.encodeWithSelector(MockToken.FaucetCooldown.selector, block.timestamp + 1 hours)
    );
    vm.prank(alice);
    token.faucet();

    // Advance past cooldown
    vm.warp(block.timestamp + 1 hours);
    vm.prank(alice);
    token.faucet(); // succeeds again
}
```

### Fuzz tests
```solidity
function testFuzz_transfer_conservesSupply(address to, uint256 amount) public {
    // Bound inputs to valid ranges
    amount = bound(amount, 0, token.balanceOf(owner));
    vm.assume(to != address(0));

    uint256 supplyBefore = token.totalSupply();
    vm.prank(owner);
    token.transfer(to, amount);
    assertEq(token.totalSupply(), supplyBefore);
}
```

### Key cheatcodes
```
vm.prank(addr)               — next call from addr
vm.startPrank(addr)          — all calls from addr until stopPrank()
vm.expectRevert(...)         — next call must revert
vm.expectEmit(c1,c2,c3,data) — next call must emit this event
vm.warp(timestamp)           — set block.timestamp
vm.roll(blockNumber)         — set block.number
vm.deal(addr, eth)           — set ETH balance
vm.mockCall(addr, data, ret) — stub a call
makeAddr("name")             — deterministic labeled address
bound(x, min, max)           — clamp fuzz input (fuzz tests only)
vm.assume(condition)         — discard fuzz input if false (use sparingly)
```

### Running tests
```bash
forge test                  # all tests
forge test -vvv             # show traces + logs
forge test --match-test test_faucet  # filter by name
forge test --match-contract MockToken
forge coverage              # coverage report
```

---

## Deploy scripts

```solidity
// script/Deploy.s.sol
import {Script, console} from "forge-std/Script.sol";
import {MockToken} from "../src/MockToken.sol";

// Hardcode test addresses as constants — never rely on env vars for seeding
address constant ANVIL_ACCOUNT_0 = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;
address constant ANVIL_ACCOUNT_1 = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8;

contract DeployScript is Script {
    function run() external {
        address deployer = vm.addr(vm.envUint("PRIVATE_KEY"));
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));

        MockToken token = new MockToken(deployer);
        token.mint(ANVIL_ACCOUNT_0, 10_000 * 10 ** 18);
        token.mint(ANVIL_ACCOUNT_1, 10_000 * 10 ** 18);

        vm.stopBroadcast();
        console.log("MockToken deployed to:", address(token));
    }
}
```

```bash
# Dry run (no broadcast)
forge script script/Deploy.s.sol:DeployScript --rpc-url $RPC_URL

# Live broadcast
forge script script/Deploy.s.sol:DeployScript \
  --rpc-url $RPC_URL --private-key $PRIVATE_KEY --broadcast
```

---

## cast cheat sheet

```bash
# Read
cast call $TOKEN "name()(string)" --rpc-url $RPC
cast call $TOKEN "balanceOf(address)(uint256)" $ADDR --rpc-url $RPC

# Write
cast send $TOKEN "transfer(address,uint256)" $TO 1000000000000000000 \
  --private-key $PK --rpc-url $RPC

# Decode
cast 4byte-decode 0xd0e30db0            # decode function selector
cast decode-error "FaucetCooldown(uint256)" 0x...  # decode custom error

# Events
cast logs --address $TOKEN \
  "Transfer(address indexed,address indexed,uint256)" \
  --from-block 0 --rpc-url $RPC

# Units
cast to-unit 1ether wei                 # → 1000000000000000000
cast from-wei 1000000000000000000 ether # → 1.000000000000000000

# Anvil shortcuts
cast rpc anvil_setBalance $ADDR 0xDE0B6B3A7640000 --rpc-url $RPC
cast rpc evm_increaseTime 3600 --rpc-url $RPC  # advance 1 hour
cast rpc evm_mine --rpc-url $RPC
```

---

## foundry.toml

```toml
[profile.default]
src = "src"
out = "out"
libs = ["lib"]
solc = "0.8.24"
optimizer = true
optimizer_runs = 200
fuzz = { runs = 256 }
invariant = { runs = 64 }

[rpc_endpoints]
local   = "http://127.0.0.1:8545"
sepolia = "${SEPOLIA_RPC_URL}"

[etherscan]
sepolia = { key = "${ETHERSCAN_API_KEY}" }
```

---

## ABI sync workflow

After any `.sol` change, always run in order:

```bash
forge build                                          # compile
forge test -vvv                                      # must pass
node scripts/sync-abis.js                           # copy ABI to shared
pnpm --filter '@web3-fullstack-starter/shared' build # rebuild shared
```

`sync-abis.js` reads from `out/<Contract>.sol/<Contract>.json` and writes to
`packages/shared/src/abis/`. Never edit those JSON files manually.

---

## Common mistakes

- **`vm.warp` in setUp** — if your contract uses `block.timestamp` for cooldowns or expiry, Foundry starts at timestamp `1`. Tests will fail with underflow or unexpected reverts. Always `vm.warp(1_000_000)` in setUp.
- **`emit MyToken.Transfer` instead of `emit IERC20.Transfer`** — ERC20 Transfer/Approval are declared on the interface, not the child. Use `IERC20.Transfer`.
- **OZ v5 Ownable requires `initialOwner` argument** — `new Ownable()` doesn't compile. Always pass `Ownable(msg.sender)` or `Ownable(initialOwner)`.
- **`vm.expectRevert` with OZ errors** — use `abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, addr)`, not a string.
- **Not using `bound()` in fuzz tests** — unguarded fuzz inputs generate many discarded runs via `vm.assume`. Use `bound(x, min, max)` instead.
- **Interactions before effects** — always CEI. ETH transfers and external calls go last.
- **Hardcoding Anvil private keys in deploy scripts** — use `vm.envUint("PRIVATE_KEY")` for the broadcaster. Seed addresses (ANVIL_ACCOUNT_0/1) are fine as constants because they're well-known test keys.
