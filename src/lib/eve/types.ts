export type LocationKind =
  | "station"
  | "structure"
  | "system"
  | "asset_safety"
  | "item"
  | "unknown";

export type EveSettings = {
  clientId: string;
  hasSecret: boolean;
  callbackUrl: string;
};

export type RosterCharacter = {
  characterId: number;
  name: string;
  corporationId: number | null;
  corporationName: string | null;
  allianceId: number | null;
  allianceName: string | null;
  lastSyncAt: string | null;
  syncError: string | null;
  itemCount: number;
  estValue: number;
  walletIsk: number | null;
  totalSp: number | null;
  unallocatedSp: number | null;
  trainingSkillId: number | null;
  trainingSkillName: string | null;
  trainingToLevel: number | null;
  trainingEndAt: string | null;
  locationSystemId: number | null;
  locationSystemName: string | null;
  locationName: string | null;
  locationSecurity: number | null;
  shipTypeId: number | null;
  shipTypeName: string | null;
  shipName: string | null;
  isOnline: boolean | null;
  lastLoginAt: string | null;
  scopes: string;
  snapshotAt: string | null;
  isSample?: boolean;
};

export type TypeInfo = {
  typeId: number;
  name: string;
  groupId: number | null;
  groupName: string | null;
  categoryId: number | null;
  categoryName: string | null;
  volume: number | null;
  packagedVolume: number | null;
  price: number | null;
};

export type LocationInfo = {
  locationId: string;
  name: string;
  kind: LocationKind;
  systemId: number | null;
  systemName: string | null;
  regionId: number | null;
  regionName: string | null;
  security: number | null;
};

export type AssetItem = {
  itemId: string;
  characterId: number;
  typeId: number;
  quantity: number;
  locationId: string;
  locationType: string;
  locationFlag: string;
  isSingleton: boolean;
  isBlueprintCopy: boolean | null;
};

export type HangarPayload = {
  source: "live" | "sample";
  characters: RosterCharacter[];
  types: Record<string, TypeInfo>;
  locations: Record<string, LocationInfo>;
  items: AssetItem[];
  syncedAt: string | null;
};

export type HangarView = "locations" | "types" | "table";
