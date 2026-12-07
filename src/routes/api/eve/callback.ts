import { createFileRoute } from "@tanstack/react-router";
import { eveCallbackErrorPage, eveCallbackSuccessPage } from "@/lib/eve/callback-page";
import { SECURITY_HEADERS } from "../../../../scripts/security-headers.mjs";

const HTML_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  ...SECURITY_HEADERS,
};

export const Route = createFileRoute("/api/eve/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { exchangeCallback } = await import("@/lib/eve/sso.server");
        const { syncCharacter, markSyncError } = await import("@/lib/eve/sync.server");
        const url = new URL(request.url);
        const result = await exchangeCallback(url);

        if ("error" in result) {
          const page = eveCallbackErrorPage(result.error);
          return new Response(page, { headers: HTML_HEADERS });
        }

        try {
          await syncCharacter(result.userId, result.character.characterId);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Sync failed";
          await markSyncError(result.userId, result.character.characterId, message);
        }

        const page = eveCallbackSuccessPage(result.character.characterId);
        return new Response(page, { headers: HTML_HEADERS });
      },
    },
  },
});
