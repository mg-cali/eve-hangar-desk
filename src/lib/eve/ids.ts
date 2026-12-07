/** EVE ID ranges used to classify asset locations. */

/** ESI POST /universe/names/ only accepts int32 IDs. Player structures do not fit. */
export const ESI_UNIVERSE_NAMES_MAX_ID = 2_147_483_647;

export function fitsUniverseNamesId(id: number): boolean {
  return Number.isSafeInteger(id) && id > 0 && id <= ESI_UNIVERSE_NAMES_MAX_ID;
}

export function isSolarSystemId(id: number): boolean {
  return id >= 30_000_000 && id < 33_000_000;
}

export function isConstellationId(id: number): boolean {
  return id >= 20_000_000 && id < 23_000_000;
}

export function isRegionId(id: number): boolean {
  return id >= 10_000_000 && id < 13_000_000;
}

export function isNpcStationId(id: number): boolean {
  return id >= 60_000_000 && id < 64_000_000;
}

export function isAssetSafety(id: number): boolean {
  return id === 2004;
}

/** Player structures (citadels, engineering complexes, etc.) sit in the 64-bit range. */
export function isLikelyStructureId(id: number): boolean {
  return id > 70_000_000 && !isNpcStationId(id) && !isSolarSystemId(id);
}

export type LocationKind =
  | "station"
  | "structure"
  | "system"
  | "asset_safety"
  | "item"
  | "unknown";

export function classifyLocationId(id: number, locationType?: string): LocationKind {
  if (isAssetSafety(id)) return "asset_safety";
  if (isNpcStationId(id) || locationType === "station") return "station";
  if (isSolarSystemId(id) || locationType === "solar_system") return "system";
  if (locationType === "item") return "item";
  if (isLikelyStructureId(id)) return "structure";
  return "unknown";
}

export function parseId(value: string | number): number {
  if (typeof value === "number") return value;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
