import { getSql } from "@/lib/db";
import { planCharacterUnlink } from "./unlink-plan";
import {
  fetchAllAssets,
  fetchCategory,
  fetchCharacterCommand,
  fetchCharacterPublic,
  fetchCorporation,
  fetchGroup,
  fetchMarketPrices,
  fetchStation,
  fetchStructure,
  fetchSystem,
  fetchType,
  locationFromName,
  mapConcurrency,
  resolveNames,
  typeFromName,
  type EsiAsset,
  type EsiName,
} from "./esi.server";
import { classifyLocationId, fitsUniverseNamesId, isNpcStationId, isSolarSystemId, parseId } from "./ids";
import { getValidAccessToken } from "./sso.server";
import type { HangarPayload, LocationInfo, RosterCharacter, TypeInfo } from "./types";

export async function syncCharacter(userId: string, characterId: number): Promise<{ items: number }> {
  const sql = await getSql();
  const token = await getValidAccessToken(userId, characterId);
  const assets = await fetchAllAssets(characterId, token);
  await persistAssets(userId, characterId, assets);
  await enrichUniverse(assets, token);
  await refreshCharacterMeta(userId, characterId);
  await refreshCharacterCommand(userId, characterId, token);
  await sql`
    update eve_characters
    set last_sync_at = now(), sync_error = null, updated_at = now()
    where user_id = ${userId} and character_id = ${characterId}
  `;
  return { items: assets.length };
}

export async function markSyncError(userId: string, characterId: number, message: string) {
  const sql = await getSql();
  await sql`
    update eve_characters
    set sync_error = ${message.slice(0, 400)}, updated_at = now()
    where user_id = ${userId} and character_id = ${characterId}
  `;
}

async function persistAssets(userId: string, characterId: number, assets: EsiAsset[]) {
  const sql = await getSql();
  await sql`delete from eve_assets where user_id = ${userId} and character_id = ${characterId}`;
  const chunk = 80;
  for (let i = 0; i < assets.length; i += chunk) {
    const slice = assets.slice(i, i + chunk);
    const values: unknown[] = [];
    const placeholders = slice.map((a, idx) => {
      const o = idx * 10;
      values.push(
        userId,
        characterId,
        String(a.item_id),
        a.type_id,
        a.quantity,
        String(a.location_id),
        a.location_type,
        a.location_flag,
        a.is_singleton,
        a.is_blueprint_copy ?? null,
      );
      return `($${o + 1},$${o + 2},$${o + 3},$${o + 4},$${o + 5},$${o + 6},$${o + 7},$${o + 8},$${o + 9},$${o + 10})`;
    });
    await sql.query(
      `insert into eve_assets (
        user_id, character_id, item_id, type_id, quantity, location_id,
        location_type, location_flag, is_singleton, is_blueprint_copy
      ) values ${placeholders.join(",")}`,
      values,
    );
  }
}

async function refreshCharacterMeta(userId: string, characterId: number) {
  const info = await fetchCharacterPublic(characterId);
  if (!info) return;
  let corporationName: string | null = null;
  let allianceId: number | null = null;
  let allianceName: string | null = null;
  if (info.corporationId) {
    const corp = await fetchCorporation(info.corporationId);
    corporationName = corp?.name ?? null;
    allianceId = corp?.allianceId ?? null;
    if (allianceId) {
      const names = await resolveNames([allianceId]);
      allianceName = names[0]?.name ?? null;
    }
  }
  const sql = await getSql();
  await sql`
    update eve_characters
    set character_name = ${info.name},
        corporation_id = ${info.corporationId},
        corporation_name = ${corporationName},
        alliance_id = ${allianceId},
        alliance_name = ${allianceName},
        updated_at = now()
    where user_id = ${userId} and character_id = ${characterId}
  `;
}

async function enrichUniverse(assets: EsiAsset[], token: string) {
  const sql = await getSql();
  const typeIds = [...new Set(assets.map((a) => a.type_id))];
  const locationIds = [...new Set(assets.map((a) => a.location_id))];
  const itemIds = new Set(assets.map((a) => a.item_id));

  const rootLocations = locationIds.filter((id) => !itemIds.has(id));

  const existingTypes = await sql<{ type_id: number }>`
    select type_id from eve_types
  `;
  const haveTypes = new Set(existingTypes.map((r) => r.type_id));
  const missingTypes = typeIds.filter((id) => !haveTypes.has(id));

  const existingLocs = await sql<{ location_id: string }>`select location_id from eve_locations`;
  const haveLocs = new Set(existingLocs.map((r) => r.location_id));
  const missingLocs = rootLocations.filter((id) => !haveLocs.has(String(id)));

  const nameableLocs = missingLocs.filter((id) => {
    if (!fitsUniverseNamesId(id)) return false;
    const kind = classifyLocationId(id);
    return kind === "station" || kind === "system" || kind === "asset_safety";
  });
  const nameIds = [...new Set([...missingTypes.filter(fitsUniverseNamesId), ...nameableLocs])];
  let names: EsiName[] = [];
  try {
    names = nameIds.length ? await resolveNames(nameIds) : [];
  } catch {
    names = [];
  }
  const nameById = new Map(names.map((n) => [n.id, n]));

  for (const id of missingTypes) {
    const info = typeFromName(id, nameById.get(id));
    await sql`
      insert into eve_types (type_id, name, updated_at)
      values (${info.typeId}, ${info.name}, now())
      on conflict (type_id) do nothing
    `;
  }

  const thin = await sql<{ type_id: number; group_id: number | null }>`
    select type_id, group_id from eve_types where group_id is null
  `;
  const needMeta = thin.map((r) => r.type_id).filter((id) => typeIds.includes(id)).slice(0, 400);
  const groups = new Map<number, { name: string; categoryId: number }>();
  const categories = new Map<number, string>();

  await mapConcurrency(needMeta, 6, async (typeId) => {
    try {
      const t = await fetchType(typeId);
      if (!t) return;
      let group = groups.get(t.groupId);
      if (!group) {
        group = (await fetchGroup(t.groupId)) ?? undefined;
        if (group) groups.set(t.groupId, group);
      }
      let catName: string | null = group?.categoryId ? (categories.get(group.categoryId) ?? null) : null;
      if (group && !catName) {
        catName = await fetchCategory(group.categoryId);
        if (catName) categories.set(group.categoryId, catName);
      }
      await sql`
        update eve_types
        set name = ${t.name},
            group_id = ${t.groupId},
            group_name = ${group?.name ?? null},
            category_id = ${group?.categoryId ?? null},
            category_name = ${catName},
            volume = ${t.volume},
            packaged_volume = ${t.packagedVolume},
            updated_at = now()
        where type_id = ${typeId}
      `;
    } catch {
      // Type catalog is best-effort so a single 400 cannot skip location names.
    }
  });

  await mapConcurrency(missingLocs, 4, async (id) => {
    const loc = await resolveLocation(id, token, nameById);
    await sql`
      insert into eve_locations (
        location_id, name, kind, system_id, system_name, region_id, region_name, security_status, updated_at
      ) values (
        ${loc.locationId}, ${loc.name}, ${loc.kind}, ${loc.systemId}, ${loc.systemName},
        ${loc.regionId}, ${loc.regionName}, ${loc.security}, now()
      )
      on conflict (location_id) do update set
        name = excluded.name,
        kind = excluded.kind,
        system_id = excluded.system_id,
        system_name = excluded.system_name,
        region_id = excluded.region_id,
        region_name = excluded.region_name,
        security_status = excluded.security_status,
        updated_at = now()
    `;
  });

  try {
    const prices = await fetchMarketPrices();
    for (const typeId of typeIds) {
      const p = prices.get(typeId);
      if (!p) continue;
      await sql`
        insert into eve_prices (type_id, average_price, adjusted_price, updated_at)
        values (${typeId}, ${p.average}, ${p.adjusted}, now())
        on conflict (type_id) do update set
          average_price = excluded.average_price,
          adjusted_price = excluded.adjusted_price,
          updated_at = now()
      `;
    }
  } catch {
    // Prices are best-effort; hangar still works without them.
  }
}

async function resolveLocation(
  id: number,
  token: string,
  nameById: Map<number, EsiName>,
): Promise<LocationInfo> {
  const kind = classifyLocationId(id);
  let loc: LocationInfo | null = null;
  try {
    if (isNpcStationId(id)) loc = await fetchStation(id);
    else if (isSolarSystemId(id)) {
      const sys = await fetchSystem(id);
      if (sys) {
        loc = {
          locationId: String(id),
          name: sys.name,
          kind: "system",
          systemId: id,
          systemName: sys.name,
          regionId: sys.regionId,
          regionName: sys.regionName,
          security: sys.security,
        };
      }
    } else if (kind === "structure" || kind === "unknown") {
      loc = await fetchStructure(id, token);
    }
    if (!loc) loc = locationFromName(id, nameById.get(id));
    if (loc.kind === "station" && loc.systemId && !loc.regionName) {
      try {
        const sys = await fetchSystem(loc.systemId);
        if (sys) {
          loc.systemName = sys.name;
          loc.regionId = sys.regionId;
          loc.regionName = sys.regionName;
          loc.security = sys.security;
        }
      } catch {
        // Region walk is best-effort.
      }
    }
    return loc;
  } catch {
    return locationFromName(id, nameById.get(id));
  }
}

async function ensureCharacterSortColumn() {
  const sql = await getSql();
  await sql.query(
    "alter table eve_characters add column if not exists sort_order integer not null default 0",
  );
}

async function ensureCommandColumns() {
  const sql = await getSql();
  const alters = [
    "alter table eve_characters add column if not exists wallet_isk double precision",
    "alter table eve_characters add column if not exists total_sp bigint",
    "alter table eve_characters add column if not exists unallocated_sp bigint",
    "alter table eve_characters add column if not exists training_skill_id integer",
    "alter table eve_characters add column if not exists training_skill_name text",
    "alter table eve_characters add column if not exists training_to_level integer",
    "alter table eve_characters add column if not exists training_end_at timestamptz",
    "alter table eve_characters add column if not exists location_system_id bigint",
    "alter table eve_characters add column if not exists location_system_name text",
    "alter table eve_characters add column if not exists location_name text",
    "alter table eve_characters add column if not exists location_security double precision",
    "alter table eve_characters add column if not exists ship_type_id integer",
    "alter table eve_characters add column if not exists ship_type_name text",
    "alter table eve_characters add column if not exists ship_name text",
    "alter table eve_characters add column if not exists is_online boolean",
    "alter table eve_characters add column if not exists last_login_at timestamptz",
    "alter table eve_characters add column if not exists snapshot_at timestamptz",
  ];
  for (const q of alters) await sql.query(q);
}

async function refreshCharacterCommand(userId: string, characterId: number, token: string) {
  await ensureCommandColumns();
  const snap = await fetchCharacterCommand(characterId, token);
  const sql = await getSql();
  const rows = await sql<{
    wallet_isk: number | null;
    total_sp: number | null;
    unallocated_sp: number | null;
    training_skill_id: number | null;
    training_skill_name: string | null;
    training_to_level: number | null;
    training_end_at: string | null;
    location_system_id: number | null;
    location_system_name: string | null;
    location_name: string | null;
    location_security: number | null;
    ship_type_id: number | null;
    ship_type_name: string | null;
    ship_name: string | null;
    is_online: boolean | null;
    last_login_at: string | null;
  }>`
    select wallet_isk, total_sp, unallocated_sp, training_skill_id, training_skill_name, training_to_level,
           training_end_at, location_system_id, location_system_name, location_name, location_security,
           ship_type_id, ship_type_name, ship_name, is_online, last_login_at
    from eve_characters
    where user_id = ${userId} and character_id = ${characterId}
  `;
  const cur = rows[0];
  if (!cur) return;

  const walletIsk = snap.walletOk ? snap.walletIsk : cur.wallet_isk;
  const totalSp = snap.skillsOk ? snap.totalSp : cur.total_sp;
  const unallocatedSp = snap.skillsOk ? snap.unallocatedSp : cur.unallocated_sp;
  const trainingSkillId = snap.queueOk ? snap.trainingSkillId : cur.training_skill_id;
  const trainingSkillName = snap.queueOk ? snap.trainingSkillName : cur.training_skill_name;
  const trainingToLevel = snap.queueOk ? snap.trainingToLevel : cur.training_to_level;
  const trainingEndAt = snap.queueOk ? snap.trainingEndAt : cur.training_end_at;
  const locationSystemId = snap.locationLive ? snap.locationSystemId : cur.location_system_id;
  const locationSystemName = snap.locationLive ? snap.locationSystemName : cur.location_system_name;
  const locationName = snap.locationLive ? snap.locationName : cur.location_name;
  const locationSecurity = snap.locationLive ? snap.locationSecurity : cur.location_security;
  const shipTypeId = snap.shipLive ? snap.shipTypeId : cur.ship_type_id;
  const shipTypeName = snap.shipLive ? snap.shipTypeName : cur.ship_type_name;
  const shipName = snap.shipLive ? snap.shipName : cur.ship_name;
  const isOnline = snap.isOnline ?? cur.is_online;
  const lastLoginAt = snap.lastLoginAt ?? cur.last_login_at;

  await sql`
    update eve_characters
    set wallet_isk = ${walletIsk},
        total_sp = ${totalSp},
        unallocated_sp = ${unallocatedSp},
        training_skill_id = ${trainingSkillId},
        training_skill_name = ${trainingSkillName},
        training_to_level = ${trainingToLevel},
        training_end_at = ${trainingEndAt},
        location_system_id = ${locationSystemId},
        location_system_name = ${locationSystemName},
        location_name = ${locationName},
        location_security = ${locationSecurity},
        ship_type_id = ${shipTypeId},
        ship_type_name = ${shipTypeName},
        ship_name = ${shipName},
        is_online = ${isOnline},
        last_login_at = ${lastLoginAt},
        snapshot_at = now(),
        updated_at = now()
    where user_id = ${userId} and character_id = ${characterId}
  `;
}

export async function loadHangar(userId: string): Promise<HangarPayload> {
  const sql = await getSql();
  await ensureCharacterSortColumn();
  await ensureCommandColumns();
  const characters = await sql<{
    character_id: number;
    character_name: string;
    corporation_id: number | null;
    corporation_name: string | null;
    alliance_id: number | null;
    alliance_name: string | null;
    last_sync_at: string | null;
    sync_error: string | null;
    scopes: string;
    wallet_isk: number | null;
    total_sp: number | null;
    unallocated_sp: number | null;
    training_skill_id: number | null;
    training_skill_name: string | null;
    training_to_level: number | null;
    training_end_at: string | null;
    location_system_id: number | null;
    location_system_name: string | null;
    location_name: string | null;
    location_security: number | null;
    ship_type_id: number | null;
    ship_type_name: string | null;
    ship_name: string | null;
    is_online: boolean | null;
    last_login_at: string | null;
    snapshot_at: string | null;
  }>`
    select character_id, character_name, corporation_id, corporation_name,
           alliance_id, alliance_name, last_sync_at, sync_error, scopes,
           wallet_isk, total_sp, unallocated_sp, training_skill_id, training_skill_name,
           training_to_level, training_end_at, location_system_id, location_system_name,
           location_name, location_security, ship_type_id, ship_type_name, ship_name,
           is_online, last_login_at, snapshot_at
    from eve_characters
    where user_id = ${userId}
    order by sort_order, character_name
  `;

  const assets = await sql<{
    character_id: number;
    item_id: string;
    type_id: number;
    quantity: number;
    location_id: string;
    location_type: string;
    location_flag: string;
    is_singleton: boolean;
    is_blueprint_copy: boolean | null;
  }>`
    select character_id, item_id, type_id, quantity, location_id, location_type,
           location_flag, is_singleton, is_blueprint_copy
    from eve_assets
    where user_id = ${userId}
  `;

  const typeIds = [...new Set(assets.map((a) => a.type_id))];
  const locIds = [...new Set(assets.map((a) => a.location_id))];

  const typesRows =
    typeIds.length === 0
      ? []
      : await sql.query<{
          type_id: number;
          name: string;
          group_id: number | null;
          group_name: string | null;
          category_id: number | null;
          category_name: string | null;
          volume: number | null;
          packaged_volume: number | null;
          average_price: number | null;
        }>(
          `select t.type_id, t.name, t.group_id, t.group_name, t.category_id, t.category_name,
                  t.volume, t.packaged_volume, p.average_price
           from eve_types t
           left join eve_prices p on p.type_id = t.type_id
           where t.type_id in (${typeIds.map((_, i) => `$${i + 1}`).join(",")})`,
          typeIds,
        );

  const locRows =
    locIds.length === 0
      ? []
      : await sql.query<{
          location_id: string;
          name: string;
          kind: LocationInfo["kind"];
          system_id: number | null;
          system_name: string | null;
          region_id: number | null;
          region_name: string | null;
          security_status: number | null;
        }>(
          `select location_id, name, kind, system_id, system_name, region_id, region_name, security_status
           from eve_locations
           where location_id in (${locIds.map((_, i) => `$${i + 1}`).join(",")})`,
          locIds,
        );

  const types: Record<string, TypeInfo> = {};
  for (const t of typesRows) {
    types[String(t.type_id)] = {
      typeId: t.type_id,
      name: t.name,
      groupId: t.group_id,
      groupName: t.group_name,
      categoryId: t.category_id,
      categoryName: t.category_name,
      volume: t.volume,
      packagedVolume: t.packaged_volume,
      price: t.average_price,
    };
  }

  const locations: Record<string, LocationInfo> = {};
  for (const l of locRows) {
    locations[l.location_id] = {
      locationId: l.location_id,
      name: l.name,
      kind: l.kind,
      systemId: l.system_id,
      systemName: l.system_name,
      regionId: l.region_id,
      regionName: l.region_name,
      security: l.security_status,
    };
  }

  const items = assets.map((a) => ({
    itemId: a.item_id,
    characterId: Number(a.character_id),
    typeId: a.type_id,
    quantity: Number(a.quantity),
    locationId: a.location_id,
    locationType: a.location_type,
    locationFlag: a.location_flag,
    isSingleton: a.is_singleton,
    isBlueprintCopy: a.is_blueprint_copy,
  }));

  const valueByChar = new Map<number, { count: number; value: number }>();
  for (const item of items) {
    const price = types[String(item.typeId)]?.price ?? 0;
    const cur = valueByChar.get(item.characterId) ?? { count: 0, value: 0 };
    cur.count += 1;
    cur.value += price * item.quantity;
    valueByChar.set(item.characterId, cur);
  }

  const roster: RosterCharacter[] = characters.map((c) => {
    const stats = valueByChar.get(Number(c.character_id)) ?? { count: 0, value: 0 };
    return {
      characterId: Number(c.character_id),
      name: c.character_name,
      corporationId: c.corporation_id == null ? null : Number(c.corporation_id),
      corporationName: c.corporation_name,
      allianceId: c.alliance_id == null ? null : Number(c.alliance_id),
      allianceName: c.alliance_name,
      lastSyncAt: c.last_sync_at,
      syncError: c.sync_error,
      itemCount: stats.count,
      estValue: stats.value,
      walletIsk: c.wallet_isk == null ? null : Number(c.wallet_isk),
      totalSp: c.total_sp == null ? null : Number(c.total_sp),
      unallocatedSp: c.unallocated_sp == null ? null : Number(c.unallocated_sp),
      trainingSkillId: c.training_skill_id == null ? null : Number(c.training_skill_id),
      trainingSkillName: c.training_skill_name,
      trainingToLevel: c.training_to_level == null ? null : Number(c.training_to_level),
      trainingEndAt: c.training_end_at,
      locationSystemId: c.location_system_id == null ? null : Number(c.location_system_id),
      locationSystemName: c.location_system_name,
      locationName: c.location_name,
      locationSecurity: c.location_security == null ? null : Number(c.location_security),
      shipTypeId: c.ship_type_id == null ? null : Number(c.ship_type_id),
      shipTypeName: c.ship_type_name,
      shipName: c.ship_name,
      isOnline: c.is_online,
      lastLoginAt: c.last_login_at,
      scopes: c.scopes ?? "",
      snapshotAt: c.snapshot_at,
    };
  });

  const latest = characters
    .map((c) => c.last_sync_at)
    .filter(Boolean)
    .sort()
    .at(-1) ?? null;

  return {
    source: "live",
    characters: roster,
    types,
    locations,
    items,
    syncedAt: latest,
  };
}

export async function listCharacterIds(userId: string): Promise<number[]> {
  const sql = await getSql();
  await ensureCharacterSortColumn();
  const rows = await sql<{ character_id: number }>`
    select character_id from eve_characters
    where user_id = ${userId}
    order by sort_order, character_name
  `;
  return rows.map((r) => Number(r.character_id));
}

export async function reorderCharacters(userId: string, characterIds: number[]) {
  await ensureCharacterSortColumn();
  const owned = await listCharacterIds(userId);
  const ownedSet = new Set(owned);
  const ids = characterIds.filter((id) => ownedSet.has(id));
  for (const id of owned) {
    if (!ids.includes(id)) ids.push(id);
  }
  const sql = await getSql();
  for (let i = 0; i < ids.length; i += 1) {
    await sql`
      update eve_characters
      set sort_order = ${i}, updated_at = now()
      where user_id = ${userId} and character_id = ${ids[i]}
    `;
  }
}

export async function removeCharacter(userId: string, characterId: number) {
  const sql = await getSql();
  const rows = await sql<{ refresh_token: string }>`
    select refresh_token from eve_characters
    where user_id = ${userId} and character_id = ${characterId}
  `;
  const stored = rows[0]?.refresh_token;
  let hadToken = false;
  let revokeError: unknown = null;
  if (stored) {
    try {
      const { openSecret } = await import("./token-box");
      const { getSettings, revokeRefreshToken } = await import("./sso.server");
      const refresh = openSecret(stored);
      if (refresh) {
        hadToken = true;
        await revokeRefreshToken(refresh, await getSettings(userId));
      }
    } catch (err) {
      revokeError = err;
      hadToken = true;
    }
  }
  planCharacterUnlink({ hadToken, revokeError });
  await sql`delete from eve_assets where user_id = ${userId} and character_id = ${characterId}`;
  await sql`delete from eve_characters where user_id = ${userId} and character_id = ${characterId}`;
}

export { parseId };
