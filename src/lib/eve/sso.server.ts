import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getSql } from "@/lib/db";
import { resolveEveCredentials } from "./credentials.server";
import {
  EVE_CALLBACK_URL,
  EVE_SCOPES,
  EVE_SSO_ALLOWED_HOST,
  EVE_SSO_AUTHORIZE,
  EVE_SSO_JWKS,
  EVE_SSO_REVOKE,
  EVE_SSO_TOKEN,
} from "./constants";
import { openSecret, sealSecret } from "./token-box";

const JWKS = createRemoteJWKSet(new URL(EVE_SSO_JWKS));

export type EveSettingsRow = {
  client_id: string;
  client_secret: string | null;
};

export async function getSettings(userId: string): Promise<EveSettingsRow> {
  const sql = await getSql();
  const rows = await sql<EveSettingsRow>`
    select client_id, client_secret from eve_settings where user_id = ${userId}
  `;
  const row = rows[0];
  return resolveEveCredentials(
    row ? { ...row, client_secret: openSecret(row.client_secret) } : undefined,
  );
}

export async function saveSettings(
  userId: string,
  clientId: string,
  clientSecret: string | null | undefined,
) {
  const sql = await getSql();
  const id = clientId.trim() || resolveEveCredentials(undefined).client_id;
  const secret =
    clientSecret === undefined
      ? undefined
      : clientSecret === null
        ? null
        : clientSecret.trim() || null;
  const existing = await sql<{ client_secret: string | null }>`
    select client_secret from eve_settings where user_id = ${userId}
  `;
  const kept = secret === undefined ? openSecret(existing[0]?.client_secret ?? null) : secret;
  const nextSecret = kept ? sealSecret(kept) : null;
  await sql`
    insert into eve_settings (user_id, client_id, client_secret, updated_at)
    values (${userId}, ${id}, ${nextSecret}, now())
    on conflict (user_id) do update set
      client_id = excluded.client_id,
      client_secret = excluded.client_secret,
      updated_at = now()
  `;
}

export function callbackUrlFromOrigin(_origin?: string): string {
  return EVE_CALLBACK_URL;
}

export async function createAuthorizeUrl(userId: string, _origin: string): Promise<string> {
  const settings = await getSettings(userId);
  if (!settings.client_id) {
    throw new Error("Set EVE_CLIENT_ID in .env, or paste a client ID under Link EVE Online.");
  }
  const redirectUri = EVE_CALLBACK_URL;
  const state = randomBytes(24).toString("hex");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  const sql = await getSql();
  await sql`delete from eve_oauth_states where created_at < now() - interval '15 minutes'`;
  await sql`
    insert into eve_oauth_states (state, user_id, code_verifier, redirect_uri)
    values (${state}, ${userId}, ${verifier}, ${redirectUri})
  `;

  const params = new URLSearchParams({
    response_type: "code",
    redirect_uri: redirectUri,
    client_id: settings.client_id,
    scope: EVE_SCOPES.join(" "),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  return `${EVE_SSO_AUTHORIZE}?${params.toString()}`;
}

export type LinkedCharacter = {
  characterId: number;
  characterName: string;
  ownerHash: string | null;
  scopes: string;
};

export async function exchangeCallback(
  url: URL,
): Promise<{ userId: string; character: LinkedCharacter } | { error: string }> {
  const error = url.searchParams.get("error");
  if (error) {
    return { error: url.searchParams.get("error_description") || error };
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return { error: "Missing authorization code." };

  const sql = await getSql();
  const rows = await sql<{
    user_id: string;
    code_verifier: string;
    redirect_uri: string;
  }>`select user_id, code_verifier, redirect_uri from eve_oauth_states where state = ${state}`;
  const row = rows[0];
  if (!row) return { error: "Login session expired. Try adding the character again." };
  await sql`delete from eve_oauth_states where state = ${state}`;

  const settings = await getSettings(row.user_id);
  const token = await tokenRequest(
    {
      grant_type: "authorization_code",
      code,
      redirect_uri: row.redirect_uri,
      client_id: settings.client_id,
      code_verifier: row.code_verifier,
    },
    settings,
  );

  const claims = await verifyAccessToken(token.access_token, settings.client_id);
  const characterId = Number(
    String(claims.sub ?? "")
      .split(":")
      .pop(),
  );
  if (!Number.isFinite(characterId)) return { error: "Could not read character from EVE token." };

  const scopes = Array.isArray(claims.scp) ? claims.scp.join(" ") : String(claims.scp ?? "");
  const expiresAt = new Date(Date.now() + (token.expires_in ?? 1200) * 1000).toISOString();

  await sql.query(
    "alter table eve_characters add column if not exists sort_order integer not null default 0",
  );

  await sql`
    insert into eve_characters (
      user_id, character_id, character_name, owner_hash,
      access_token, refresh_token, token_expires_at, scopes, sort_order, updated_at
    ) values (
      ${row.user_id}, ${characterId}, ${String(claims.name ?? `Character ${characterId}`)},
      ${typeof claims.owner === "string" ? claims.owner : null},
      ${sealSecret(token.access_token)}, ${sealSecret(token.refresh_token)}, ${expiresAt}, ${scopes},
      (select coalesce(max(sort_order), -1) + 1 from eve_characters where user_id = ${row.user_id}),
      now()
    )
    on conflict (user_id, character_id) do update set
      character_name = excluded.character_name,
      owner_hash = excluded.owner_hash,
      access_token = excluded.access_token,
      refresh_token = excluded.refresh_token,
      token_expires_at = excluded.token_expires_at,
      scopes = excluded.scopes,
      sync_error = null,
      updated_at = now()
  `;

  return {
    userId: row.user_id,
    character: {
      characterId,
      characterName: String(claims.name ?? `Character ${characterId}`),
      ownerHash: typeof claims.owner === "string" ? claims.owner : null,
      scopes,
    },
  };
}

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
};

export function assertEveSsoUrl(url: string): void {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.hostname !== EVE_SSO_ALLOWED_HOST) {
    throw new Error(`Refusing EVE SSO request to ${parsed.hostname || "an unknown host"}`);
  }
}

/** Best-effort revoke. A network failure does not keep the local token. */
export async function revokeRefreshToken(
  refreshToken: string,
  settings: EveSettingsRow,
): Promise<void> {
  assertEveSsoUrl(EVE_SSO_REVOKE);
  const params = new URLSearchParams({
    token: refreshToken,
    token_type_hint: "refresh_token",
  });
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  if (settings.client_secret) {
    headers.Authorization = `Basic ${Buffer.from(`${settings.client_id}:${settings.client_secret}`).toString("base64")}`;
  } else if (settings.client_id) {
    params.set("client_id", settings.client_id);
  }
  const res = await fetch(EVE_SSO_REVOKE, { method: "POST", headers, body: params });
  if (!res.ok && res.status !== 400) {
    throw new Error(`EVE SSO revoke error (${res.status})`);
  }
}

async function tokenRequest(
  body: Record<string, string>,
  settings: EveSettingsRow,
): Promise<TokenResponse> {
  const params = new URLSearchParams(body);
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  if (settings.client_secret) {
    const basic = Buffer.from(`${settings.client_id}:${settings.client_secret}`).toString("base64");
    headers.Authorization = `Basic ${basic}`;
    params.delete("client_id");
  }

  assertEveSsoUrl(EVE_SSO_TOKEN);
  const res = await fetch(EVE_SSO_TOKEN, { method: "POST", headers, body: params });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`EVE SSO token error (${res.status}): ${text.slice(0, 280)}`);
  }
  return (await res.json()) as TokenResponse;
}

export async function verifyAccessToken(accessToken: string, clientId: string) {
  const { payload } = await jwtVerify(accessToken, JWKS, {
    issuer: ["https://login.eveonline.com", "https://www.eveonline.com"],
    audience: clientId,
  });
  return payload;
}

export async function getValidAccessToken(userId: string, characterId: number): Promise<string> {
  const sql = await getSql();
  const rows = await sql<{
    access_token: string;
    refresh_token: string;
    token_expires_at: string;
  }>`
    select access_token, refresh_token, token_expires_at
    from eve_characters
    where user_id = ${userId} and character_id = ${characterId}
  `;
  const row = rows[0];
  if (!row) throw new Error("Character not linked.");
  const accessToken = openSecret(row.access_token);
  const refreshToken = openSecret(row.refresh_token);
  if (!accessToken || !refreshToken) throw new Error("Character token is missing.");
  const expires = new Date(row.token_expires_at).getTime();
  if (expires - 60_000 > Date.now()) return accessToken;

  const settings = await getSettings(userId);
  const token = await tokenRequest(
    {
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: settings.client_id,
    },
    settings,
  );
  const expiresAt = new Date(Date.now() + (token.expires_in ?? 1200) * 1000).toISOString();
  let scopes: string | undefined;
  try {
    const claims = await verifyAccessToken(token.access_token, settings.client_id);
    scopes = Array.isArray(claims.scp) ? claims.scp.join(" ") : String(claims.scp ?? "");
  } catch {
    scopes = undefined;
  }
  await sql`
    update eve_characters
    set access_token = ${sealSecret(token.access_token)},
        refresh_token = ${sealSecret(token.refresh_token)},
        token_expires_at = ${expiresAt},
        scopes = coalesce(${scopes ?? null}, scopes),
        updated_at = now()
    where user_id = ${userId} and character_id = ${characterId}
  `;
  return token.access_token;
}
