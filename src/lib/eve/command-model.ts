import { EVE_SCOPES } from "./constants.ts";
import type { RosterCharacter } from "./types.ts";

export function parseScopeList(scopes: string | null | undefined): string[] {
  if (!scopes) return [];
  return scopes.split(/[ ,]+/).filter(Boolean);
}

export function hasCommandScopes(scopes: string | null | undefined): boolean {
  const have = new Set(parseScopeList(scopes));
  return EVE_SCOPES.every((s) => have.has(s));
}

/** How many scopes the stored ESI token actually carries. */
export function grantedScopeCount(scopes: string | null | undefined): number {
  return parseScopeList(scopes).length;
}

export function sortCharactersBySp(characters: RosterCharacter[]): RosterCharacter[] {
  return [...characters].sort((a, b) => {
    const sp = (b.totalSp ?? -1) - (a.totalSp ?? -1);
    if (sp !== 0) return sp;
    return a.name.localeCompare(b.name);
  });
}

export type CommandTotals = {
  wallet: number;
  assets: number;
  netWorth: number;
  totalSp: number;
  online: number;
  characters: number;
};

export function commandTotals(characters: RosterCharacter[]): CommandTotals {
  let wallet = 0;
  let assets = 0;
  let totalSp = 0;
  let online = 0;
  for (const c of characters) {
    wallet += c.walletIsk ?? 0;
    assets += c.estValue ?? 0;
    totalSp += c.totalSp ?? 0;
    if (c.isOnline) online += 1;
  }
  return {
    wallet,
    assets,
    netWorth: wallet + assets,
    totalSp,
    online,
    characters: characters.length,
  };
}

export type SyncHealth = {
  healthy: number;
  stale: number;
  failed: number;
  needsRelink: number;
  total: number;
};

const STALE_MS = 24 * 60 * 60 * 1000;

export function syncHealth(characters: RosterCharacter[], now = Date.now()): SyncHealth {
  let healthy = 0;
  let stale = 0;
  let failed = 0;
  let needsRelink = 0;
  for (const c of characters) {
    if (!hasCommandScopes(c.scopes)) needsRelink += 1;
    if (c.syncError) {
      failed += 1;
      continue;
    }
    if (!c.lastSyncAt) {
      stale += 1;
      continue;
    }
    const age = now - new Date(c.lastSyncAt).getTime();
    if (!Number.isFinite(age) || age > STALE_MS) stale += 1;
    else healthy += 1;
  }
  return { healthy, stale, failed, needsRelink, total: characters.length };
}

export function trainingLabel(c: RosterCharacter): string {
  if (!c.trainingSkillName) return "Idle";
  const roman = c.trainingToLevel
    ? ` ${["", "I", "II", "III", "IV", "V"][c.trainingToLevel] ?? c.trainingToLevel}`
    : "";
  return `${c.trainingSkillName}${roman}`.trim();
}
