import { parseId } from "./ids.ts";
import type { AssetItem, HangarPayload, LocationInfo, TypeInfo } from "./types.ts";

export type HangarFilters = {
  query: string;
  /** `null` = every capsuleer. `[]` = none. Otherwise that subset. */
  characterIds: number[] | null;
  regionName: string | null;
  categoryName: string | null;
  groupName: string | null;
  locationId: string | null;
  minValue: number;
};

export const EMPTY_FILTERS: HangarFilters = {
  query: "",
  characterIds: null,
  regionName: null,
  categoryName: null,
  groupName: null,
  locationId: null,
  minValue: 0,
};

export type EnrichedItem = AssetItem & {
  type: TypeInfo | undefined;
  parent: AssetItem | undefined;
  station: LocationInfo | undefined;
  unitPrice: number;
  totalValue: number;
  volume: number;
  characterName: string;
};

export type StationGroup = {
  location: LocationInfo;
  items: EnrichedItem[];
  itemCount: number;
  stackCount: number;
  totalValue: number;
  totalVolume: number;
  characters: number[];
};

export type SystemGroup = {
  systemId: number | null;
  systemName: string;
  security: number | null;
  regionName: string;
  stations: StationGroup[];
  totalValue: number;
  itemCount: number;
};

export type RegionGroup = {
  regionName: string;
  systems: SystemGroup[];
  totalValue: number;
  itemCount: number;
};

export type TypeStack = {
  type: TypeInfo;
  quantity: number;
  totalValue: number;
  totalVolume: number;
  locations: number;
  characters: number[];
  items: EnrichedItem[];
};

export type GroupBucket = {
  groupName: string;
  types: TypeStack[];
  totalValue: number;
  quantity: number;
};

export type CategoryBucket = {
  categoryName: string;
  groups: GroupBucket[];
  totalValue: number;
  quantity: number;
};

export function enrichHangar(payload: HangarPayload): EnrichedItem[] {
  const byItem = new Map(payload.items.map((i) => [i.itemId, i]));
  const charName = new Map(payload.characters.map((c) => [c.characterId, c.name]));

  return payload.items.map((item) => {
    const type = payload.types[String(item.typeId)];
    const station = resolveStation(item, byItem, payload);
    const unitPrice = type?.price ?? 0;
    const pack = item.isSingleton ? (type?.volume ?? 0) : (type?.packagedVolume ?? type?.volume ?? 0);
    return {
      ...item,
      type,
      parent: item.locationType === "item" ? byItem.get(item.locationId) : undefined,
      station,
      unitPrice,
      totalValue: unitPrice * item.quantity,
      volume: pack * item.quantity,
      characterName: charName.get(item.characterId) ?? `Character ${item.characterId}`,
    };
  });
}

export function resolveStation(
  item: AssetItem,
  byItem: Map<string, AssetItem>,
  payload: HangarPayload,
): LocationInfo | undefined {
  let loc = item.locationId;
  const seen = new Set<string>();
  while (byItem.has(loc) && !seen.has(loc)) {
    seen.add(loc);
    loc = byItem.get(loc)!.locationId;
  }
  return payload.locations[loc] ?? unknownLocation(loc);
}

function unknownLocation(id: string): LocationInfo {
  const n = parseId(id);
  if (n === 2004) {
    return {
      locationId: id,
      name: "Asset Safety",
      kind: "asset_safety",
      systemId: null,
      systemName: null,
      regionId: null,
      regionName: "Asset Safety",
      security: null,
    };
  }
  return {
    locationId: id,
    name: `Unknown location ${id}`,
    kind: "unknown",
    systemId: null,
    systemName: null,
    regionId: null,
    regionName: "Unresolved",
    security: null,
  };
}

export function applyFilters(items: EnrichedItem[], filters: HangarFilters): EnrichedItem[] {
  const q = filters.query.trim().toLowerCase();
  return items.filter((item) => {
    if (filters.characterIds !== null && !filters.characterIds.includes(item.characterId)) return false;
    if (filters.regionName && item.station?.regionName !== filters.regionName) return false;
    if (filters.categoryName && item.type?.categoryName !== filters.categoryName) return false;
    if (filters.groupName && item.type?.groupName !== filters.groupName) return false;
    if (filters.locationId && item.station?.locationId !== filters.locationId) return false;
    if (filters.minValue > 0 && item.totalValue < filters.minValue) return false;
    if (!q) return true;
    const hay = [
      item.type?.name,
      item.type?.groupName,
      item.type?.categoryName,
      item.station?.name,
      item.station?.systemName,
      item.station?.regionName,
      item.characterName,
      item.locationFlag,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

export function groupByLocation(items: EnrichedItem[]): RegionGroup[] {
  const stations = new Map<string, EnrichedItem[]>();
  for (const item of items) {
    const key = item.station?.locationId ?? "unknown";
    const list = stations.get(key);
    if (list) list.push(item);
    else stations.set(key, [item]);
  }

  const stationGroups: StationGroup[] = [...stations.entries()].map(([, list]) => {
    const loc = list[0]?.station ?? unknownLocation("unknown");
    const chars = [...new Set(list.map((i) => i.characterId))];
    return {
      location: loc,
      items: list.sort((a, b) => b.totalValue - a.totalValue),
      itemCount: list.reduce((s, i) => s + i.quantity, 0),
      stackCount: list.length,
      totalValue: list.reduce((s, i) => s + i.totalValue, 0),
      totalVolume: list.reduce((s, i) => s + i.volume, 0),
      characters: chars,
    };
  });

  const systems = new Map<string, StationGroup[]>();
  for (const st of stationGroups) {
    const key = `${st.location.regionName ?? "Unknown"}::${st.location.systemName ?? st.location.name}`;
    const list = systems.get(key);
    if (list) list.push(st);
    else systems.set(key, [st]);
  }

  const systemGroups: SystemGroup[] = [...systems.entries()].map(([, sts]) => {
    const loc = sts[0]!.location;
    sts.sort((a, b) => b.totalValue - a.totalValue);
    return {
      systemId: loc.systemId,
      systemName: loc.systemName ?? loc.name,
      security: loc.security,
      regionName: loc.regionName ?? "Unknown",
      stations: sts,
      totalValue: sts.reduce((s, x) => s + x.totalValue, 0),
      itemCount: sts.reduce((s, x) => s + x.stackCount, 0),
    };
  });

  const regions = new Map<string, SystemGroup[]>();
  for (const sys of systemGroups) {
    const list = regions.get(sys.regionName);
    if (list) list.push(sys);
    else regions.set(sys.regionName, [sys]);
  }

  return [...regions.entries()]
    .map(([regionName, syss]) => {
      syss.sort((a, b) => b.totalValue - a.totalValue);
      return {
        regionName,
        systems: syss,
        totalValue: syss.reduce((s, x) => s + x.totalValue, 0),
        itemCount: syss.reduce((s, x) => s + x.itemCount, 0),
      };
    })
    .sort((a, b) => b.totalValue - a.totalValue);
}

export function groupByType(items: EnrichedItem[]): CategoryBucket[] {
  const stacks = new Map<number, EnrichedItem[]>();
  for (const item of items) {
    const list = stacks.get(item.typeId);
    if (list) list.push(item);
    else stacks.set(item.typeId, [item]);
  }

  const typeStacks: TypeStack[] = [...stacks.values()].map((list) => {
    const type = list[0]!.type ?? {
      typeId: list[0]!.typeId,
      name: `Type ${list[0]!.typeId}`,
      groupId: null,
      groupName: "Unknown",
      categoryId: null,
      categoryName: "Unknown",
      volume: null,
      packagedVolume: null,
      price: null,
    };
    return {
      type,
      quantity: list.reduce((s, i) => s + i.quantity, 0),
      totalValue: list.reduce((s, i) => s + i.totalValue, 0),
      totalVolume: list.reduce((s, i) => s + i.volume, 0),
      locations: new Set(list.map((i) => i.station?.locationId)).size,
      characters: [...new Set(list.map((i) => i.characterId))],
      items: list,
    };
  });

  const groups = new Map<string, TypeStack[]>();
  for (const st of typeStacks) {
    const key = st.type.groupName ?? "Unknown";
    const list = groups.get(key);
    if (list) list.push(st);
    else groups.set(key, [st]);
  }

  const groupBuckets: GroupBucket[] = [...groups.entries()].map(([groupName, types]) => {
    types.sort((a, b) => b.totalValue - a.totalValue);
    return {
      groupName,
      types,
      totalValue: types.reduce((s, t) => s + t.totalValue, 0),
      quantity: types.reduce((s, t) => s + t.quantity, 0),
    };
  });

  const cats = new Map<string, GroupBucket[]>();
  for (const g of groupBuckets) {
    const cat = g.types[0]?.type.categoryName ?? "Unknown";
    const list = cats.get(cat);
    if (list) list.push(g);
    else cats.set(cat, [g]);
  }

  return [...cats.entries()]
    .map(([categoryName, gs]) => {
      gs.sort((a, b) => b.totalValue - a.totalValue);
      return {
        categoryName,
        groups: gs,
        totalValue: gs.reduce((s, g) => s + g.totalValue, 0),
        quantity: gs.reduce((s, g) => s + g.quantity, 0),
      };
    })
    .sort((a, b) => b.totalValue - a.totalValue);
}

export function uniqueRegions(items: EnrichedItem[]): string[] {
  return [...new Set(items.map((i) => i.station?.regionName).filter(Boolean) as string[])].sort();
}

export function uniqueCategories(items: EnrichedItem[]): string[] {
  return [...new Set(items.map((i) => i.type?.categoryName).filter(Boolean) as string[])].sort();
}

export function totalValue(items: EnrichedItem[]): number {
  return items.reduce((s, i) => s + i.totalValue, 0);
}

export function totalVolume(items: EnrichedItem[]): number {
  return items.reduce((s, i) => s + i.volume, 0);
}

export function childrenOf(items: EnrichedItem[], parentId: string): EnrichedItem[] {
  return items.filter((i) => i.locationId === parentId && i.locationType === "item");
}

export function isContainer(item: EnrichedItem, all: EnrichedItem[]): boolean {
  return all.some((i) => i.locationId === item.itemId && i.locationType === "item");
}

export function applyCharacterOrder<T extends { characterId: number }>(
  characters: T[],
  order: number[] | null | undefined,
): T[] {
  if (!order?.length) return characters;
  const byId = new Map(characters.map((c) => [c.characterId, c]));
  const seen = new Set<number>();
  const out: T[] = [];
  for (const id of order) {
    const c = byId.get(id);
    if (!c || seen.has(id)) continue;
    out.push(c);
    seen.add(id);
  }
  for (const c of characters) {
    if (!seen.has(c.characterId)) out.push(c);
  }
  return out;
}

export function moveCharacterId(ids: number[], id: number, dir: -1 | 1): number[] {
  const from = ids.indexOf(id);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = ids.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

export function insertCharacterIdAt(ids: number[], fromId: number, toId: number): number[] {
  return insertCharacterIdRelative(ids, fromId, toId, "before");
}

export function insertCharacterIdRelative(
  ids: number[],
  fromId: number,
  toId: number,
  place: "before" | "after",
): number[] {
  if (fromId === toId) return ids;
  const from = ids.indexOf(fromId);
  const to = ids.indexOf(toId);
  if (from < 0 || to < 0) return ids;
  const next = ids.slice();
  const [item] = next.splice(from, 1);
  let insertAt = next.indexOf(toId);
  if (insertAt < 0) return ids;
  if (place === "after") insertAt += 1;
  next.splice(insertAt, 0, item!);
  return next;
}
