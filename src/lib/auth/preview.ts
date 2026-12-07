/**
 * Local desk auth has no remote preview client.
 * Sign-in for this showcase is EVE SSO only. `npm run desk` sets
 * `VITE_AUTH_ENABLED=false` and uses the local dev user.
 */
export const PREVIEW_CLIENT_ID = "";
export const PREVIEW_CLIENT_SECRET = "";
export const GROK_ISSUER_DEFAULT = "";
export const PREVIEW_ALLOWED_HOSTS = ["localhost", "127.0.0.1"] as const;
