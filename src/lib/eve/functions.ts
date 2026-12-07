import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { EVE_CALLBACK_URL } from "./constants";
import type { EveSettings, HangarPayload } from "./types";

export const getEveSettings = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<EveSettings> => {
    const { getSettings } = await import("./sso.server");
    const row = await getSettings(context.userId);
    return {
      clientId: row.client_id,
      hasSecret: Boolean(row.client_secret),
      callbackUrl: EVE_CALLBACK_URL,
    };
  });

export const saveEveSettings = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { clientId: string; clientSecret?: string | null }) => data)
  .handler(async ({ context, data }) => {
    const { saveSettings } = await import("./sso.server");
    await saveSettings(context.userId, data.clientId, data.clientSecret);
    return { ok: true as const };
  });

export const startEveLogin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { origin: string }) => data)
  .handler(async ({ context, data }) => {
    const { createAuthorizeUrl } = await import("./sso.server");
    const url = await createAuthorizeUrl(context.userId, data.origin);
    const redirectUri = new URL(url).searchParams.get("redirect_uri") ?? "";
    return { url, redirectUri };
  });

export const getHangar = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<HangarPayload> => {
    const { loadHangar } = await import("./sync.server");
    return loadHangar(context.userId);
  });

export const syncEveCharacter = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { characterId: number }) => data)
  .handler(async ({ context, data }) => {
    const { syncCharacter, markSyncError } = await import("./sync.server");
    try {
      return await syncCharacter(context.userId, data.characterId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sync failed";
      await markSyncError(context.userId, data.characterId, message);
      throw err;
    }
  });

export const syncAllCharacters = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { listCharacterIds, syncCharacter, markSyncError } = await import("./sync.server");
    const ids = await listCharacterIds(context.userId);
    const results: Array<{ characterId: number; ok: boolean; error?: string; items?: number }> = [];
    for (const characterId of ids) {
      try {
        const r = await syncCharacter(context.userId, characterId);
        results.push({ characterId, ok: true, items: r.items });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Sync failed";
        await markSyncError(context.userId, characterId, message);
        results.push({ characterId, ok: false, error: message });
      }
    }
    return { results };
  });

export const unlinkCharacter = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { characterId: number }) => data)
  .handler(async ({ context, data }) => {
    const { removeCharacter } = await import("./sync.server");
    await removeCharacter(context.userId, data.characterId);
    return { ok: true as const };
  });

export const reorderEveCharacters = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { characterIds: number[] }) => data)
  .handler(async ({ context, data }) => {
    const { reorderCharacters } = await import("./sync.server");
    await reorderCharacters(context.userId, data.characterIds);
    return { ok: true as const };
  });

export const searchJitaTypes = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { query: string }) => data)
  .handler(async ({ context, data }) => {
    const { searchMarketTypes } = await import("./market.server");
    return searchMarketTypes(context.userId, data.query);
  });

export const getJitaTypeMarket = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { typeId: number }) => data)
  .handler(async ({ context, data }) => {
    const { loadTypeMarket } = await import("./market.server");
    return loadTypeMarket(context.userId, data.typeId);
  });

export const getJitaWatchlist = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { loadWatchlist } = await import("./market.server");
    return loadWatchlist(context.userId);
  });

export const addJitaWatch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { typeId: number; name?: string }) => data)
  .handler(async ({ context, data }) => {
    const { addWatch } = await import("./market.server");
    return addWatch(context.userId, data.typeId, data.name);
  });

export const removeJitaWatch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { typeId: number }) => data)
  .handler(async ({ context, data }) => {
    const { removeWatch } = await import("./market.server");
    return removeWatch(context.userId, data.typeId);
  });

export const openJitaMarketWindow = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { characterId: number; typeId: number }) => data)
  .handler(async ({ context, data }) => {
    const { openJitaMarketWindow: open } = await import("./market.server");
    return open(context.userId, data.characterId, data.typeId);
  });

export const getIndustryCookbook = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { typeId: number; quantity?: number }) => data)
  .handler(async ({ data }) => {
    const { loadCookbook } = await import("./industry.server");
    return loadCookbook(data.typeId, data.quantity && data.quantity > 0 ? data.quantity : 1);
  });
