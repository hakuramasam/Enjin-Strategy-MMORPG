import type { NftFixture, TokenCatalogue } from "../types.js";

export interface TokenMetadata {
  name: string;
  description: string;
  external_url: string;
  keywords: string[];
  fallback_image: string;
  media: { uri: string; alt: string; type: string }[];
  attributes: Record<
    string,
    { display_name: string; value: unknown; type: "string" | "integer" | "number" | "boolean" }
  >;
  meta: { version: string; language: string };
}

const DISPLAY_NAMES: Record<string, string> = {
  damage: "Damage",
  attack_speed: "Attack Speed",
  element: "Element",
  required_level: "Required Level",
  special_ability: "Special Ability",
  defence: "Defence",
  resistance: "Resistance",
  set_bonus: "Set Bonus",
  class: "Class",
  faction: "Faction",
  level: "Level",
  abilities: "Abilities",
  origin: "Origin",
  appearance: "Appearance",
  cosmetic_slot: "Cosmetic Slot",
  collection: "Collection",
  species: "Species",
  evolution_stage: "Evolution Stage",
  region: "Region",
  coordinates: "Coordinates",
  plot_size: "Plot Size",
  building_permissions: "Building Permissions",
  event: "Event",
  season: "Season",
  edition: "Edition",
  achievement: "Achievement",
  material_type: "Material Type",
  grade: "Grade",
  crafting_uses: "Crafting Uses",
};

function typeOf(value: unknown): TokenMetadata["attributes"][string]["type"] {
  if (typeof value === "integer" as never) return "integer";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  if (typeof value === "boolean") return "boolean";
  return "string";
}

/** Category-specific attribute groups from the specification. */
const GROUPS: Record<string, string[]> = {
  weapon: ["damage", "attack_speed", "element", "required_level", "special_ability", "rarity"],
  armour: ["defence", "resistance", "required_level", "set_bonus", "rarity"],
  character: ["class", "faction", "level", "abilities", "origin"],
  skin: ["appearance", "cosmetic_slot", "collection", "rarity"],
  pet: ["species", "abilities", "evolution_stage", "rarity"],
  land: ["region", "coordinates", "plot_size", "building_permissions"],
  collectible: ["event", "season", "edition", "achievement"],
  resource: ["material_type", "grade", "crafting_uses", "rarity"],
};

export class MetadataValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MetadataValidationError";
  }
}

export function buildTokenMetadata(
  fixture: NftFixture,
  options: { siteBaseUrl: string; metadataBaseUrl: string },
): TokenMetadata {
  const slug = fixture.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const attributes: TokenMetadata["attributes"] = {};

  attributes.rarity = {
    display_name: "Rarity",
    value: fixture.rarity.charAt(0).toUpperCase() + fixture.rarity.slice(1),
    type: "string",
  };

  const group = GROUPS[fixture.category] ?? [];
  for (const [key, value] of Object.entries(fixture.metadata.attributes)) {
    attributes[key] = {
      display_name: DISPLAY_NAMES[key] ?? key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      value,
      type: typeOf(value),
    };
  }
  void group;

  return {
    name: fixture.name,
    description: fixture.description,
    external_url: `${options.siteBaseUrl}/items/${slug}`,
    keywords: [fixture.category, ...slug.split("-"), fixture.rarity],
    fallback_image: `${options.siteBaseUrl}/images/${slug}-fallback.png`,
    media: [
      {
        uri: `${options.siteBaseUrl}/images/${slug}.png`,
        alt: `${fixture.name} artwork`,
        type: "image/png",
      },
    ],
    attributes,
    meta: { version: "1.0", language: "en" },
  };
}

export function currencyMetadata(catalogue: TokenCatalogue, siteBaseUrl: string): TokenMetadata {
  const c = catalogue.currency;
  return {
    name: c.name,
    description: c.description,
    external_url: `${siteBaseUrl}/items/${c.symbol.toLowerCase()}`,
    keywords: ["currency", c.symbol.toLowerCase(), "emberveil"],
    fallback_image: `${siteBaseUrl}/images/${c.symbol.toLowerCase()}-fallback.png`,
    media: [
      {
        uri: `${siteBaseUrl}/images/${c.symbol.toLowerCase()}.png`,
        alt: `${c.name} artwork`,
        type: "image/png",
      },
    ],
    attributes: {
      symbol: { display_name: "Symbol", value: c.symbol, type: "string" },
      type: { display_name: "Type", value: "currency", type: "string" },
    },
    meta: { version: "1.0", language: "en" },
  };
}

/** Validate required fields before publishing: name + meta.version, media shape, attribute values. */
export function validateMetadata(metadata: TokenMetadata, tokenId: number | string): void {
  const problems: string[] = [];
  if (!metadata.name) problems.push("name is required");
  if (!metadata.meta?.version) problems.push("meta.version is required");
  for (const [i, m] of (metadata.media ?? []).entries()) {
    if (!m.uri) problems.push(`media[${i}].uri is required`);
    if (!m.type) problems.push(`media[${i}].type is required`);
  }
  for (const [key, attr] of Object.entries(metadata.attributes ?? {})) {
    if (!("value" in attr)) problems.push(`attributes.${key} must contain a value`);
  }
  if (problems.length) {
    throw new MetadataValidationError(`Metadata for token ${tokenId} failed validation: ${problems.join("; ")}`);
  }
}
