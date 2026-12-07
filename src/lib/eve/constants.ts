export const APP_NAME = "MG's Eve Online Tool";
export const APP_MARK = "MG";
export const APP_PHASE = "Phase 4 · Industry";

export const ESI_BASE = "https://esi.evetech.net";
export const ESI_COMPATIBILITY_DATE = "2026-08-18";
export const ESI_USER_AGENT =
  "MG-Eve-Online-Tool/1.0 (hangar-command; https://developers.eveonline.com)";

export const EVE_SSO_AUTHORIZE = "https://login.eveonline.com/v2/oauth/authorize";
export const EVE_SSO_TOKEN = "https://login.eveonline.com/v2/oauth/token";
export const EVE_SSO_REVOKE = "https://login.eveonline.com/v2/oauth/revoke";
export const EVE_SSO_JWKS = "https://login.eveonline.com/oauth/jwks";

/** Unique local desk port — not 3000/8080/5173, reserved for this tool. */
export const EVE_DESK_PORT = 17421;
export const EVE_DESK_ORIGIN = `http://localhost:${EVE_DESK_PORT}`;
export const EVE_CALLBACK_PATH = "/api/eve/callback";
/** Exact URL to register on the EVE developer app. One line, no trailing slash. */
export const EVE_CALLBACK_URL = `${EVE_DESK_ORIGIN}${EVE_CALLBACK_PATH}`;

/**
 * ESI scopes this desk actually calls. Public market, universe, and character
 * lookups do not need a scope.
 */
export const EVE_SCOPES = [
  "esi-assets.read_assets.v1",
  "esi-location.read_location.v1",
  "esi-location.read_online.v1",
  "esi-location.read_ship_type.v1",
  "esi-search.search_structures.v1",
  "esi-skills.read_skillqueue.v1",
  "esi-skills.read_skills.v1",
  "esi-ui.open_window.v1",
  "esi-universe.read_structures.v1",
  "esi-wallet.read_character_wallet.v1",
] as const;

export const ESI_ALLOWED_HOST = "esi.evetech.net";
export const EVE_SSO_ALLOWED_HOST = "login.eveonline.com";

/** Alias: command desks and the re-link check use the full requested set. */
export const COMMAND_SCOPES = EVE_SCOPES;

export const IMAGE_SERVER = "https://images.evetech.net";

export const DEVELOPER_PORTAL = "https://developers.eveonline.com/applications";

export function typeIconUrl(typeId: number, size: 32 | 64 | 128 = 64) {
  return `${IMAGE_SERVER}/types/${typeId}/icon?size=${size}`;
}

export function typeRenderUrl(typeId: number, size: 128 | 256 | 512 = 256) {
  return `${IMAGE_SERVER}/types/${typeId}/render?size=${size}`;
}

export function characterPortraitUrl(characterId: number, size: 64 | 128 | 256 = 128) {
  return `${IMAGE_SERVER}/characters/${characterId}/portrait?size=${size}`;
}

export function corporationLogoUrl(corporationId: number, size: 64 | 128 | 256 = 64) {
  return `${IMAGE_SERVER}/corporations/${corporationId}/logo?size=${size}`;
}

/** Jita IV-4 Caldari Navy Assembly Plant — the station trading floor. */
export const FORGE_REGION_ID = 10000002;
export const JITA_SYSTEM_ID = 30000142;
export const JITA_STATION_ID = 60003760;
export const CALDARI_STATE_ID = 500001;
export const CALDARI_NAVY_ID = 1000035;
export const SKILL_ACCOUNTING = 16622;
export const SKILL_BROKER_RELATIONS = 3446;
