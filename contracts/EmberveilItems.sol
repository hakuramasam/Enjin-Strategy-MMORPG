// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @title Emberveil Items — ERC-1155 multi-token collection for Emberveil: Shattered Realms.
/// @notice One collection holds both unique items (weapons, armour, characters, skins,
///         pets, land, collectibles, rare resources — supply 1) and stackable crafting
///         materials (fungible supplies). Token IDs follow fixtures/token-catalogue.json:
///         id 1 is reserved semantics-wise for the EMBR currency (this ERC-20), items
///         start at 1001. Per-token supply caps are enforced on-chain; minting is
///         restricted to the backend MINTER_ROLE. Metadata lives off-chain at
///         {baseUri}{id}.json per the ERC-1155 metadata standard.
contract EmberveilItems is ERC1155, AccessControl {
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant URI_ADMIN_ROLE = keccak256("URI_ADMIN_ROLE");

    string public baseUri;
    mapping(uint256 => uint256) public maxSupply;
    mapping(uint256 => uint256) public totalMinted;

    event ItemConfigured(uint256 indexed tokenId, uint256 cap, string category);

    constructor(address admin, address backendMinter, string memory _baseUri)
        ERC1155(string(abi.encodePacked(_baseUri, "{id}.json")))
    {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(MINTER_ROLE, backendMinter);
        _grantRole(URI_ADMIN_ROLE, admin);
        baseUri = _baseUri;
    }

    /// @notice Declares a token id and its maximum total supply. Idempotent per id;
    ///         the cap can only be raised by the admin (supply growth is a design
    ///         decision, never an accident).
    function configureItem(uint256 tokenId, uint256 cap, string calldata category)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        require(cap > totalMinted[tokenId], "ITEMS: cap below minted");
        maxSupply[tokenId] = cap;
        emit ItemConfigured(tokenId, cap, category);
    }

    function mint(address to, uint256 tokenId, uint256 amount) external onlyRole(MINTER_ROLE) {
        uint256 cap = maxSupply[tokenId];
        uint256 next = totalMinted[tokenId] + amount;
        require(cap > 0 && next <= cap, "ITEMS: cap");
        totalMinted[tokenId] = next;
        _mint(to, tokenId, amount, "");
    }

    function mintBatch(address to, uint256[] calldata tokenIds, uint256[] calldata amounts)
        external
        onlyRole(MINTER_ROLE)
    {
        require(tokenIds.length == amounts.length, "ITEMS: length");
        for (uint256 i = 0; i < tokenIds.length; i++) {
            uint256 tokenId = tokenIds[i];
            uint256 next = totalMinted[tokenId] + amounts[i];
            require(maxSupply[tokenId] > 0 && next <= maxSupply[tokenId], "ITEMS: cap");
            totalMinted[tokenId] = next;
        }
        _mintBatch(to, tokenIds, amounts, "");
    }

    function setBaseUri(string calldata newBaseUri) external onlyRole(URI_ADMIN_ROLE) {
        baseUri = newBaseUri;
        _setURI(string(abi.encodePacked(newBaseUri, "{id}.json")));
    }

    function uri(uint256 tokenId) public view override returns (string memory) {
        return string(abi.encodePacked(baseUri, Strings.toString(tokenId), ".json"));
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC1155, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
