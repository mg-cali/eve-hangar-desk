import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  commandTotals,
  grantedScopeCount,
  hasCommandScopes,
  sortCharactersBySp,
  syncHealth,
  trainingLabel,
} from "./command-model.ts";
import { EVE_SCOPES } from "./constants.ts";
import type { RosterCharacter } from "./types.ts";

function char(partial: Partial<RosterCharacter> & { characterId: number; name: string }): RosterCharacter {
  return {
    corporationId: null,
    corporationName: null,
    allianceId: null,
    allianceName: null,
    lastSyncAt: null,
    syncError: null,
    itemCount: 0,
    estValue: 0,
    walletIsk: null,
    totalSp: null,
    unallocatedSp: null,
    trainingSkillId: null,
    trainingSkillName: null,
    trainingToLevel: null,
    trainingEndAt: null,
    locationSystemId: null,
    locationSystemName: null,
    locationName: null,
    locationSecurity: null,
    shipTypeId: null,
    shipTypeName: null,
    shipName: null,
    isOnline: null,
    lastLoginAt: null,
    scopes: "",
    snapshotAt: null,
    ...partial,
  };
}

describe("sortCharactersBySp", () => {
  it("orders highest SP first, then name", () => {
    const list = [
      char({ characterId: 1, name: "Zed", totalSp: 10 }),
      char({ characterId: 2, name: "Ann", totalSp: 50 }),
      char({ characterId: 3, name: "Bo", totalSp: 50 }),
      char({ characterId: 4, name: "Nil" }),
    ];
    assert.deepEqual(
      sortCharactersBySp(list).map((c) => c.name),
      ["Ann", "Bo", "Zed", "Nil"],
    );
  });
});

describe("commandTotals", () => {
  it("sums wallet + hangar into net worth", () => {
    const t = commandTotals([
      char({ characterId: 1, name: "A", walletIsk: 100, estValue: 50, totalSp: 3, isOnline: true }),
      char({ characterId: 2, name: "B", walletIsk: 20, estValue: 5, totalSp: 7, isOnline: false }),
    ]);
    assert.equal(t.wallet, 120);
    assert.equal(t.assets, 55);
    assert.equal(t.netWorth, 175);
    assert.equal(t.totalSp, 10);
    assert.equal(t.online, 1);
    assert.equal(t.characters, 2);
  });
});

describe("syncHealth", () => {
  it("counts failed, stale, healthy, and missing scopes", () => {
    const now = Date.parse("2026-09-15T20:00:00Z");
    const full = EVE_SCOPES.join(" ");
    const h = syncHealth(
      [
        char({ characterId: 1, name: "Ok", lastSyncAt: "2026-09-15T19:00:00Z", scopes: full }),
        char({ characterId: 2, name: "Old", lastSyncAt: "2026-09-01T00:00:00Z", scopes: full }),
        char({ characterId: 3, name: "Err", lastSyncAt: "2026-09-15T19:00:00Z", syncError: "boom", scopes: full }),
        char({ characterId: 4, name: "Need", lastSyncAt: "2026-09-15T19:00:00Z", scopes: "esi-assets.read_assets.v1" }),
      ],
      now,
    );
    assert.equal(h.healthy, 2);
    assert.equal(h.stale, 1);
    assert.equal(h.failed, 1);
    assert.equal(h.needsRelink, 1);
    assert.equal(h.total, 4);
  });
});

describe("hasCommandScopes", () => {
  it("requires every requested ESI scope", () => {
    assert.equal(hasCommandScopes(""), false);
    assert.equal(hasCommandScopes("esi-assets.read_assets.v1"), false);
    assert.equal(hasCommandScopes(EVE_SCOPES.join(" ")), true);
    assert.equal(grantedScopeCount("esi-assets.read_assets.v1 esi-universe.read_structures.v1"), 2);
    assert.equal(grantedScopeCount(EVE_SCOPES.join(" ")), EVE_SCOPES.length);
  });
});

describe("trainingLabel", () => {
  it("shows idle or skill + roman", () => {
    assert.equal(trainingLabel(char({ characterId: 1, name: "A" })), "Idle");
    assert.equal(
      trainingLabel(char({ characterId: 1, name: "A", trainingSkillName: "Caldari Battleship", trainingToLevel: 4 })),
      "Caldari Battleship IV",
    );
  });
});
