import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyCharacterOrder,
  applyFilters,
  EMPTY_FILTERS,
  insertCharacterIdAt,
  insertCharacterIdRelative,
  moveCharacterId,
  type EnrichedItem,
} from "./hangar-model.ts";

function item(characterId: number): EnrichedItem {
  return {
    itemId: String(characterId),
    characterId,
    typeId: 34,
    quantity: 1,
    locationId: "1",
    locationType: "station",
    locationFlag: "Hangar",
    isSingleton: false,
    isBlueprintCopy: null,
    type: undefined,
    parent: undefined,
    station: undefined,
    unitPrice: 0,
    totalValue: 0,
    volume: 0,
    characterName: "X",
  };
}

describe("applyCharacterOrder", () => {
  const chars = [{ characterId: 1 }, { characterId: 2 }, { characterId: 3 }];

  it("returns the original list when order is empty", () => {
    assert.deepEqual(applyCharacterOrder(chars, []), chars);
    assert.deepEqual(applyCharacterOrder(chars, null), chars);
  });

  it("orders known ids and appends newcomers", () => {
    assert.deepEqual(applyCharacterOrder(chars, [3, 1]), [
      { characterId: 3 },
      { characterId: 1 },
      { characterId: 2 },
    ]);
  });
});

describe("moveCharacterId", () => {
  it("moves a character up and down", () => {
    assert.deepEqual(moveCharacterId([1, 2, 3], 3, -1), [1, 3, 2]);
    assert.deepEqual(moveCharacterId([1, 2, 3], 1, 1), [2, 1, 3]);
  });

  it("is a no-op at the ends", () => {
    assert.deepEqual(moveCharacterId([1, 2, 3], 1, -1), [1, 2, 3]);
    assert.deepEqual(moveCharacterId([1, 2, 3], 3, 1), [1, 2, 3]);
  });
});

describe("insertCharacterIdAt", () => {
  it("drops a character before the target card", () => {
    assert.deepEqual(insertCharacterIdAt([1, 2, 3, 4], 4, 1), [4, 1, 2, 3]);
    assert.deepEqual(insertCharacterIdAt([1, 2, 3, 4], 1, 3), [2, 1, 3, 4]);
  });
});

describe("insertCharacterIdRelative", () => {
  it("inserts before or after the target card", () => {
    assert.deepEqual(insertCharacterIdRelative([1, 2, 3, 4], 4, 2, "before"), [1, 4, 2, 3]);
    assert.deepEqual(insertCharacterIdRelative([1, 2, 3, 4], 1, 3, "after"), [2, 3, 1, 4]);
  });
});

describe("applyFilters character selection", () => {
  const items = [item(1), item(2)];

  it("null includes every character", () => {
    assert.equal(applyFilters(items, { ...EMPTY_FILTERS, characterIds: null }).length, 2);
  });

  it("[] includes none", () => {
    assert.equal(applyFilters(items, { ...EMPTY_FILTERS, characterIds: [] }).length, 0);
  });

  it("a subset includes only those ids", () => {
    assert.deepEqual(
      applyFilters(items, { ...EMPTY_FILTERS, characterIds: [2] }).map((row) => row.characterId),
      [2],
    );
  });
});
