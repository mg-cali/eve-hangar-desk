import { getSql } from "@/lib/db";
import { FORGE_REGION_ID, JITA_STATION_ID } from "./constants";
import {
  EsiError,
  esiGet,
  esiPost,
  fetchType,
  mapConcurrency,
  resolveNames,
} from "./esi.server";
import {
  summarizeBook,
  toQuote,
  type HistoryDay,
  type MarketOrder,
  type MarketQuote,
  type TypeMarket,
  type WatchItem,
} from "./market-model";
import { getValidAccessToken } from "./sso.server";

export type EsiMarketOrder = {
  order_id: number;
  type_id: number;
  location_id: number;
  is_buy_order: boolean;
  price: number;
  volume_remain: number;
};

type BookCache = { fetchedAt: number; orders: MarketOrder[] };
type HistoryCache = { fetchedAt: number; days: HistoryDay[] };

const BOOK_TTL_MS = 3 * 60 * 1000;
const HISTORY_TTL_MS = 12 * 60 * 60 * 1000;

const bookMem = new Map<number, BookCache>();
const historyMem = new Map<number, HistoryCache>();

export async function searchMarketTypes(userId: string, query: string): Promise<Array<{ typeId: number; name: string }>> {
  const q = query.trim();
  if (q.length < 2) return [];
  await ensureWatchTable();
  const sql = await getSql();
  const local = await sql<{ type_id: number; name: string }>`
    select type_id, name from eve_types
    where name ilike ${"%" + q.replaceAll("%", "").replaceAll("_", "") + "%"}
    order by name
    limit 20
  `;
  const found = new Map<number, string>();
  for (const row of local) found.set(Number(row.type_id), row.name);

  const characterId = await firstCharacterId(userId);
  if (characterId) {
    try {
      const token = await getValidAccessToken(userId, characterId);
      const { data } = await esiGet<{ inventory_type?: number[] }>(
        `/characters/${characterId}/search/?categories=inventory_type&search=${encodeURIComponent(q)}&strict=false`,
        token,
      );
      const ids = (data.inventory_type ?? []).slice(0, 25);
      const missing = ids.filter((id) => !found.has(id));
      if (missing.length) {
        const names = await resolveNames(missing);
        for (const n of names) found.set(n.id, n.name);
      }
    } catch {
      // Local hangar names still work if search is denied.
    }
  }

  if (found.size === 0) {
    try {
      const { data } = await esiPost<{ inventory_types?: Array<{ id: number; name: string }> }>(
        "/universe/ids/",
        [q],
      );
      for (const n of data.inventory_types ?? []) found.set(n.id, n.name);
    } catch {
      // Exact-name fallback is best-effort.
    }
  }

  return [...found.entries()]
    .map(([typeId, name]) => ({ typeId, name }))
    .sort((a, b) => {
      const aExact = a.name.toLowerCase() === q.toLowerCase() ? 0 : 1;
      const bExact = b.name.toLowerCase() === q.toLowerCase() ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aStart = a.name.toLowerCase().startsWith(q.toLowerCase()) ? 0 : 1;
      const bStart = b.name.toLowerCase().startsWith(q.toLowerCase()) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 20);
}

export async function loadTypeMarket(userId: string, typeId: number): Promise<TypeMarket> {
  await ensureWatchTable();
  const [orders, history, meta, watched] = await Promise.all([
    loadJitaOrders(typeId),
    loadHistory(typeId),
    fetchType(typeId),
    isWatched(userId, typeId),
  ]);
  const names = meta?.name ? null : await resolveNames([typeId]);
  const name = meta?.name ?? names?.[0]?.name ?? `Type ${typeId}`;
  const book = summarizeBook(orders);
  return {
    typeId,
    name,
    volume: meta?.packagedVolume ?? meta?.volume ?? null,
    bestBuy: book.bestBuy,
    bestSell: book.bestSell,
    spread: book.spread,
    buyVolume: book.buyVolume,
    sellVolume: book.sellVolume,
    buy: book.buy.slice(0, 40),
    sell: book.sell.slice(0, 40),
    history: history.slice(-90),
    watched,
  };
}

export async function loadWatchlist(userId: string): Promise<WatchItem[]> {
  await ensureWatchTable();
  const sql = await getSql();
  const rows = await sql<{ type_id: number; name: string }>`
    select type_id, name from eve_market_watch
    where user_id = ${userId}
    order by created_at
  `;
  const quotes = await mapConcurrency(rows, 6, async (row) => {
    const orders = await loadJitaOrders(Number(row.type_id));
    const quote = toQuote(Number(row.type_id), row.name, orders);
    return { ...quote, watched: true as const };
  });
  return quotes;
}

export async function addWatch(userId: string, typeId: number, name?: string | null): Promise<{ ok: true }> {
  await ensureWatchTable();
  const resolved = name?.trim() || (await fetchType(typeId))?.name || (await resolveNames([typeId]))[0]?.name || `Type ${typeId}`;
  const sql = await getSql();
  await sql`
    insert into eve_market_watch (user_id, type_id, name)
    values (${userId}, ${typeId}, ${resolved})
    on conflict (user_id, type_id) do update set name = excluded.name
  `;
  return { ok: true };
}

export async function removeWatch(userId: string, typeId: number): Promise<{ ok: true }> {
  await ensureWatchTable();
  const sql = await getSql();
  await sql`delete from eve_market_watch where user_id = ${userId} and type_id = ${typeId}`;
  return { ok: true };
}

export async function openJitaMarketWindow(userId: string, characterId: number, typeId: number) {
  const token = await getValidAccessToken(userId, characterId);
  try {
    await esiPost("/ui/openwindow/marketdetails/", { type_id: typeId }, token);
    return { ok: true as const };
  } catch (err) {
    const message =
      err instanceof EsiError && (err.status === 403 || err.status === 404)
        ? "Character must be logged in to open the market window"
        : err instanceof Error
          ? err.message
          : "Could not open market window";
    throw new Error(message);
  }
}

export async function getJitaQuotes(typeIds: number[]): Promise<Map<number, { bestBuy: number | null; bestSell: number | null }>> {
  const unique = [...new Set(typeIds.filter((id) => Number.isFinite(id)))];
  const out = new Map<number, { bestBuy: number | null; bestSell: number | null }>();
  await mapConcurrency(unique, 10, async (typeId) => {
    try {
      const orders = await loadJitaOrders(typeId);
      const book = summarizeBook(orders);
      out.set(typeId, { bestBuy: book.bestBuy, bestSell: book.bestSell });
    } catch {
      out.set(typeId, { bestBuy: null, bestSell: null });
    }
  });
  return out;
}

async function loadJitaOrders(typeId: number): Promise<MarketOrder[]> {
  const hit = bookMem.get(typeId);
  if (hit && Date.now() - hit.fetchedAt < BOOK_TTL_MS) return hit.orders;
  const first = await esiGet<EsiMarketOrder[]>(
    `/markets/${FORGE_REGION_ID}/orders/?type_id=${typeId}&order_type=all`,
    undefined,
    1,
  );
  const raw = [...first.data];
  for (let page = 2; page <= first.pages; page += 1) {
    const next = await esiGet<EsiMarketOrder[]>(
      `/markets/${FORGE_REGION_ID}/orders/?type_id=${typeId}&order_type=all`,
      undefined,
      page,
    );
    raw.push(...next.data);
  }
  const orders: MarketOrder[] = raw
    .filter((o) => o.location_id === JITA_STATION_ID)
    .map((o) => ({
      orderId: o.order_id,
      price: o.price,
      volume: o.volume_remain,
      isBuy: o.is_buy_order,
    }));
  bookMem.set(typeId, { fetchedAt: Date.now(), orders });
  return orders;
}

async function loadHistory(typeId: number): Promise<HistoryDay[]> {
  const hit = historyMem.get(typeId);
  if (hit && Date.now() - hit.fetchedAt < HISTORY_TTL_MS) return hit.days;
  try {
    const { data } = await esiGet<Array<{ date: string; average: number; highest: number; lowest: number; volume: number }>>(
      `/markets/${FORGE_REGION_ID}/history/?type_id=${typeId}`,
    );
    const days: HistoryDay[] = data.map((d) => ({
      date: d.date,
      average: d.average,
      highest: d.highest,
      lowest: d.lowest,
      volume: d.volume,
    }));
    historyMem.set(typeId, { fetchedAt: Date.now(), days });
    return days;
  } catch {
    historyMem.set(typeId, { fetchedAt: Date.now(), days: [] });
    return [];
  }
}

async function isWatched(userId: string, typeId: number): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql<{ n: number }>`
    select 1 as n from eve_market_watch where user_id = ${userId} and type_id = ${typeId} limit 1
  `;
  return Boolean(rows[0]);
}

async function firstCharacterId(userId: string): Promise<number | null> {
  const sql = await getSql();
  const rows = await sql<{ character_id: number }>`
    select character_id from eve_characters where user_id = ${userId} order by character_name limit 1
  `;
  return rows[0] ? Number(rows[0].character_id) : null;
}

async function ensureWatchTable() {
  const sql = await getSql();
  await sql.query(`
    create table if not exists eve_market_watch (
      user_id text not null,
      type_id integer not null,
      name text not null,
      created_at timestamptz not null default now(),
      primary key (user_id, type_id)
    )
  `);
}

export type { MarketQuote };
