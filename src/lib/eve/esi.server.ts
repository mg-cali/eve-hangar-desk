import {
  ESI_ALLOWED_HOST,
  ESI_BASE,
  ESI_COMPATIBILITY_DATE,
  ESI_USER_AGENT,
} from "./constants.ts";
import { classifyLocationId, fitsUniverseNamesId, isNpcStationId, isSolarSystemId, parseId } from "./ids.ts";
import type { LocationInfo, TypeInfo } from "./types.ts";

export class EsiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type EsiOptions = {
  token?: string;
  method?: string;
  body?: unknown;
  page?: number;
};

export type EsiAsset = {
  item_id: number;
  type_id: number;
  quantity: number;
  location_id: number;
  location_type: string;
  location_flag: string;
  is_singleton: boolean;
  is_blueprint_copy?: boolean;
};

export type EsiName = { id: number; name: string; category: string };

export function assertAllowedEveUrl(url: URL, host: string): void {
  if (url.protocol !== "https:" || url.hostname !== host) {
    throw new EsiError(`Refusing request to ${url.hostname || "an unknown host"}`, 400);
  }
}

async function esiFetch<T>(path: string, opts: EsiOptions = {}): Promise<{ data: T; pages: number }> {
  const url = new URL(path.startsWith("http") ? path : `${ESI_BASE}${path}`);
  assertAllowedEveUrl(url, ESI_ALLOWED_HOST);
  if (opts.page && opts.page > 1) url.searchParams.set("page", String(opts.page));

  const headers: Record<string, string> = {
    "User-Agent": ESI_USER_AGENT,
    "X-Compatibility-Date": ESI_COMPATIBILITY_DATE,
    Accept: "application/json",
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      lastErr = new EsiError(`ESI ${res.status}`, res.status);
      await sleep(400 * (attempt + 1));
      continue;
    }
    if (res.status === 420 || res.status === 429) {
      const wait = Number(res.headers.get("retry-after") ?? "2");
      await sleep((Number.isFinite(wait) ? wait : 2) * 1000);
      continue;
    }
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new EsiError(`ESI ${res.status} ${path}: ${text.slice(0, 240)}`, res.status);
    }
    const pages = Number(res.headers.get("x-pages") ?? "1") || 1;
    if (res.status === 204) return { data: [] as T, pages };
    const data = (await res.json()) as T;
    return { data, pages };
  }
  throw lastErr ?? new EsiError("ESI unavailable", 503);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function esiGet<T>(path: string, token?: string, page?: number) {
  return esiFetch<T>(path, { token, page });
}

export async function esiPost<T>(path: string, body: unknown, token?: string) {
  return esiFetch<T>(path, { token, method: "POST", body });
}

export async function fetchAllAssets(characterId: number, token: string): Promise<EsiAsset[]> {
  const first = await esiFetch<EsiAsset[]>(`/characters/${characterId}/assets/`, { token, page: 1 });
  const all = [...first.data];
  for (let page = 2; page <= first.pages; page += 1) {
    const next = await esiFetch<EsiAsset[]>(`/characters/${characterId}/assets/`, { token, page });
    all.push(...next.data);
  }
  return all;
}

export async function resolveNames(ids: number[]): Promise<EsiName[]> {
  const unique = [...new Set(ids.filter(fitsUniverseNamesId))];
  const out: EsiName[] = [];
  for (let i = 0; i < unique.length; i += 1000) {
    const chunk = unique.slice(i, i + 1000);
    out.push(...(await resolveNamesChunk(chunk)));
  }
  return out;
}

/** POST /universe/names/. On 400/404, split the chunk and skip IDs that still fail. */
async function resolveNamesChunk(ids: number[]): Promise<EsiName[]> {
  if (!ids.length) return [];
  try {
    const { data } = await esiFetch<EsiName[]>(`/universe/names/`, { method: "POST", body: ids });
    return data;
  } catch (err) {
    if (err instanceof EsiError && (err.status === 400 || err.status === 404)) {
      if (ids.length === 1) return [];
      const mid = Math.ceil(ids.length / 2);
      const left = await resolveNamesChunk(ids.slice(0, mid));
      const right = await resolveNamesChunk(ids.slice(mid));
      return [...left, ...right];
    }
    throw err;
  }
}

export async function fetchMarketPrices(): Promise<Map<number, { average: number | null; adjusted: number | null }>> {
  const { data } = await esiFetch<Array<{ type_id: number; average_price?: number; adjusted_price?: number }>>(
    "/markets/prices/",
  );
  const map = new Map<number, { average: number | null; adjusted: number | null }>();
  for (const row of data) {
    map.set(row.type_id, {
      average: row.average_price ?? null,
      adjusted: row.adjusted_price ?? null,
    });
  }
  return map;
}

export async function fetchType(typeId: number): Promise<{
  typeId: number;
  name: string;
  groupId: number;
  volume: number | null;
  packagedVolume: number | null;
} | null> {
  try {
    const { data } = await esiFetch<{
      name: string;
      group_id: number;
      volume?: number;
      packaged_volume?: number;
    }>(`/universe/types/${typeId}/`);
    return {
      typeId,
      name: data.name,
      groupId: data.group_id,
      volume: data.volume ?? null,
      packagedVolume: data.packaged_volume ?? null,
    };
  } catch (err) {
    if (err instanceof EsiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
}

export async function fetchGroup(groupId: number): Promise<{ name: string; categoryId: number } | null> {
  try {
    const { data } = await esiFetch<{ name: string; category_id: number }>(`/universe/groups/${groupId}/`);
    return { name: data.name, categoryId: data.category_id };
  } catch (err) {
    if (err instanceof EsiError && err.status === 404) return null;
    throw err;
  }
}

export async function fetchCategory(categoryId: number): Promise<string | null> {
  try {
    const { data } = await esiFetch<{ name: string }>(`/universe/categories/${categoryId}/`);
    return data.name;
  } catch (err) {
    if (err instanceof EsiError && err.status === 404) return null;
    throw err;
  }
}

export async function fetchStation(stationId: number): Promise<LocationInfo | null> {
  try {
    const { data } = await esiFetch<{ name: string; system_id: number }>(`/universe/stations/${stationId}/`);
    const sys = await fetchSystem(data.system_id);
    return {
      locationId: String(stationId),
      name: data.name,
      kind: "station",
      systemId: data.system_id,
      systemName: sys?.name ?? null,
      regionId: sys?.regionId ?? null,
      regionName: sys?.regionName ?? null,
      security: sys?.security ?? null,
    };
  } catch (err) {
    if (err instanceof EsiError && (err.status === 400 || err.status === 404)) return null;
    throw err;
  }
}

export async function fetchSystem(systemId: number): Promise<{
  name: string;
  security: number | null;
  constellationId: number;
  regionId: number | null;
  regionName: string | null;
} | null> {
  try {
    const { data } = await esiFetch<{
      name: string;
      security_status?: number;
      constellation_id: number;
    }>(`/universe/systems/${systemId}/`);
    let regionId: number | null = null;
    let regionName: string | null = null;
    try {
      const constellation = await esiFetch<{ region_id: number }>(`/universe/constellations/${data.constellation_id}/`);
      regionId = constellation.data.region_id;
      const region = await esiFetch<{ name: string }>(`/universe/regions/${regionId}/`);
      regionName = region.data.name;
    } catch {
      // Region walk is best-effort.
    }
    return {
      name: data.name,
      security: data.security_status ?? null,
      constellationId: data.constellation_id,
      regionId,
      regionName,
    };
  } catch (err) {
    if (err instanceof EsiError && (err.status === 400 || err.status === 404)) return null;
    throw err;
  }
}

export async function fetchStructure(structureId: number, token: string): Promise<LocationInfo | null> {
  try {
    const { data } = await esiFetch<{ name: string; solar_system_id: number }>(
      `/universe/structures/${structureId}/`,
      { token },
    );
    let sys: Awaited<ReturnType<typeof fetchSystem>> = null;
    try {
      sys = await fetchSystem(data.solar_system_id);
    } catch {
      sys = null;
    }
    return {
      locationId: String(structureId),
      name: data.name,
      kind: "structure",
      systemId: data.solar_system_id,
      systemName: sys?.name ?? null,
      regionId: sys?.regionId ?? null,
      regionName: sys?.regionName ?? null,
      security: sys?.security ?? null,
    };
  } catch (err) {
    if (err instanceof EsiError && (err.status === 400 || err.status === 403 || err.status === 404)) return null;
    throw err;
  }
}

export async function fetchCharacterPublic(characterId: number): Promise<{
  name: string;
  corporationId: number | null;
} | null> {
  try {
    const { data } = await esiFetch<{ name: string; corporation_id?: number }>(`/characters/${characterId}/`);
    return { name: data.name, corporationId: data.corporation_id ?? null };
  } catch (err) {
    if (err instanceof EsiError && err.status === 404) return null;
    return null;
  }
}

export async function fetchCorporation(corpId: number): Promise<{ name: string; allianceId: number | null } | null> {
  try {
    const { data } = await esiFetch<{ name: string; alliance_id?: number }>(`/corporations/${corpId}/`);
    return { name: data.name, allianceId: data.alliance_id ?? null };
  } catch {
    return null;
  }
}

export async function mapConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i]!);
    }
  }
  const n = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}

export function locationFromName(
  id: number,
  name: EsiName | undefined,
  locationType?: string,
): LocationInfo {
  const kind = classifyLocationId(id, locationType);
  const fallback =
    kind === "asset_safety"
      ? "Asset Safety"
      : kind === "structure"
        ? `Structure ${id}`
        : kind === "station"
          ? `Station ${id}`
          : kind === "system"
            ? `System ${id}`
            : `Location ${id}`;
  return {
    locationId: String(id),
    name: name?.name ?? fallback,
    kind,
    systemId: isSolarSystemId(id) ? id : null,
    systemName: isSolarSystemId(id) ? (name?.name ?? null) : null,
    regionId: null,
    regionName: name?.category === "region" ? name.name : null,
    security: null,
  };
}

export function typeFromName(id: number, name: EsiName | undefined): TypeInfo {
  return {
    typeId: id,
    name: name?.name ?? `Type ${id}`,
    groupId: null,
    groupName: null,
    categoryId: null,
    categoryName: null,
    volume: null,
    packagedVolume: null,
    price: null,
  };
}

export { isNpcStationId, parseId };

export type EsiSoftResult<T> = { data: T | null; status: number };

async function esiSoft<T>(path: string, token: string): Promise<EsiSoftResult<T>> {
  try {
    const { data } = await esiFetch<T>(path, { token });
    return { data, status: 200 };
  } catch (err) {
    if (err instanceof EsiError && (err.status === 400 || err.status === 403 || err.status === 404)) {
      return { data: null, status: err.status };
    }
    throw err;
  }
}

export type EsiLocation = {
  solar_system_id: number;
  station_id?: number;
  structure_id?: number;
};

export type EsiShip = {
  ship_item_id: number;
  ship_name: string;
  ship_type_id: number;
};

export type EsiSkills = {
  total_sp: number;
  unallocated_sp?: number;
  skills?: Array<{
    skill_id: number;
    trained_skill_level: number;
    active_skill_level?: number;
  }>;
};

export type EsiQueueItem = {
  finish_date?: string;
  finished_level: number;
  queue_position: number;
  skill_id: number;
  start_date?: string;
};

export type EsiOnline = {
  online: boolean;
  last_login?: string;
};

export type CharacterCommandSnapshot = {
  walletIsk: number | null;
  walletOk: boolean;
  totalSp: number | null;
  unallocatedSp: number | null;
  skillsOk: boolean;
  queueOk: boolean;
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
  locationLive: boolean;
  shipLive: boolean;
  forbidden: boolean;
};

export function pickTraining(queue: EsiQueueItem[] | null | undefined, now = Date.now()): EsiQueueItem | null {
  if (!queue?.length) return null;
  const upcoming = queue
    .filter((q) => q.finish_date && new Date(q.finish_date).getTime() > now)
    .sort((a, b) => a.queue_position - b.queue_position);
  if (upcoming[0]) return upcoming[0];
  return [...queue].sort((a, b) => a.queue_position - b.queue_position)[0] ?? null;
}

export async function fetchCharacterCommand(characterId: number, token: string): Promise<CharacterCommandSnapshot> {
  const [wallet, loc, ship, skills, queue, online] = await Promise.all([
    esiSoft<number>(`/characters/${characterId}/wallet/`, token),
    esiSoft<EsiLocation>(`/characters/${characterId}/location/`, token),
    esiSoft<EsiShip>(`/characters/${characterId}/ship/`, token),
    esiSoft<EsiSkills>(`/characters/${characterId}/skills/`, token),
    esiSoft<EsiQueueItem[]>(`/characters/${characterId}/skillqueue/`, token),
    esiSoft<EsiOnline>(`/characters/${characterId}/online/`, token),
  ]);

  const forbidden = [wallet, loc, ship, skills, queue, online].some((r) => r.status === 403);
  const training = pickTraining(queue.data);
  let trainingSkillName: string | null = null;
  if (training) {
    const t = await fetchType(training.skill_id);
    trainingSkillName = t?.name ?? `Skill ${training.skill_id}`;
  }

  let locationSystemName: string | null = null;
  let locationName: string | null = null;
  let locationSecurity: number | null = null;
  if (loc.data) {
    const sys = await fetchSystem(loc.data.solar_system_id);
    locationSystemName = sys?.name ?? null;
    locationSecurity = sys?.security ?? null;
    if (loc.data.station_id) {
      const st = await fetchStation(loc.data.station_id);
      locationName = st?.name ?? locationSystemName;
      locationSecurity = st?.security ?? locationSecurity;
    } else if (loc.data.structure_id) {
      const st = await fetchStructure(loc.data.structure_id, token);
      locationName = st?.name ?? locationSystemName;
      locationSecurity = st?.security ?? locationSecurity;
    } else {
      locationName = locationSystemName ? `In space · ${locationSystemName}` : "In space";
    }
  }

  let shipTypeName: string | null = null;
  if (ship.data) {
    const t = await fetchType(ship.data.ship_type_id);
    shipTypeName = t?.name ?? `Ship ${ship.data.ship_type_id}`;
  }

  const isOnline = online.data?.online ?? (loc.status === 200 ? true : loc.status === 404 ? false : null);

  return {
    walletIsk: wallet.data,
    walletOk: wallet.status === 200,
    totalSp: skills.data?.total_sp ?? null,
    unallocatedSp: skills.data?.unallocated_sp ?? null,
    skillsOk: skills.status === 200,
    queueOk: queue.status === 200,
    trainingSkillId: training?.skill_id ?? null,
    trainingSkillName,
    trainingToLevel: training?.finished_level ?? null,
    trainingEndAt: training?.finish_date ?? null,
    locationSystemId: loc.data?.solar_system_id ?? null,
    locationSystemName,
    locationName,
    locationSecurity,
    shipTypeId: ship.data?.ship_type_id ?? null,
    shipTypeName,
    shipName: ship.data?.ship_name ?? null,
    isOnline,
    lastLoginAt: online.data?.last_login ?? null,
    locationLive: loc.status === 200,
    shipLive: ship.status === 200,
    forbidden,
  };
}
