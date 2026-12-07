/**
 * EVE developer-application credentials. Server only.
 *
 * The client ID and secret are never stored in source. Set them in `.env`
 * (see `.env.example`) or paste them in the Link EVE Online dialog, which
 * stores them in the local hangar database outside git.
 */

export type EveCredentialRow = {
  client_id: string;
  client_secret: string | null;
};

export function eveClientIdFromEnv(env: NodeJS.ProcessEnv = process.env): string {
  return env.EVE_CLIENT_ID?.trim() || "";
}

export function eveClientSecretFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  const value = env.EVE_CLIENT_SECRET?.trim();
  return value || null;
}

/**
 * Database row wins when it has a value. Otherwise use the environment.
 * A missing row is not an error: a fresh desk has no `eve_settings` yet.
 */
export function resolveEveCredentials(
  row: EveCredentialRow | undefined,
  env: NodeJS.ProcessEnv = process.env,
): EveCredentialRow {
  const envId = eveClientIdFromEnv(env);
  const envSecret = eveClientSecretFromEnv(env);
  if (!row) return { client_id: envId, client_secret: envSecret };
  return {
    client_id: row.client_id.trim() || envId,
    client_secret: row.client_secret?.trim() || envSecret,
  };
}
