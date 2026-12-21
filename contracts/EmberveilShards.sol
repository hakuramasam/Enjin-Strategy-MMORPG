// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title Emberglass Shards (EMBR) — the primary currency of Emberveil: Shattered Realms.
/// @notice Fixed initial supply of 1,000,000 whole shards (0 decimals) minted to the
///         game treasury at deployment. Additional minting is owner-controlled and
///         hard-capped at MAX_SUPPLY; reward rates remain backend configuration
///         (see docs/economy.md). The contract is chain-agnostic: the identical
///         bytecode deploys to any EVM chain, including Robinhood Chain.
contract EmberveilShards is ERC20, Ownable {
    uint256 public constant INITIAL_SUPPLY = 1_000_000;
    uint256 public constant MAX_SUPPLY = 10_000_000;

    constructor(address treasury) ERC20("Emberglass Shards", "EMBR") Ownable(treasury) {
        _mint(treasury, INITIAL_SUPPLY);
    }

    function decimals() public pure override returns (uint8) {
        return 0;
    }

    /// @notice Controlled issuance beyond the initial supply. Requires an
    ///         authorized backend approval workflow; never callable by players.
    function mint(address to, uint256 amount) external onlyOwner {
        require(totalSupply() + amount <= MAX_SUPPLY, "EMBR: max supply");
        _mint(to, amount);
    }
}
