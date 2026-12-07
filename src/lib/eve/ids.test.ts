import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classifyLocationId,
  ESI_UNIVERSE_NAMES_MAX_ID,
  fitsUniverseNamesId,
  isLikelyStructureId,
  isNpcStationId,
  isSolarSystemId,
} from "./ids.ts";

const PLAYER_STRUCTURES = [1_000_000_000_001, 1_000_000_000_002, 1_000_000_000_003];

describe("fitsUniverseNamesId", () => {
  it("accepts type, station, and system IDs that fit int32", () => {
    assert.equal(fitsUniverseNamesId(34), true);
    assert.equal(fitsUniverseNamesId(60_008_474), true);
    assert.equal(fitsUniverseNamesId(30_000_142), true);
    assert.equal(fitsUniverseNamesId(ESI_UNIVERSE_NAMES_MAX_ID), true);
  });

  it("rejects player structure IDs that overflow int32", () => {
    for (const id of PLAYER_STRUCTURES) {
      assert.equal(fitsUniverseNamesId(id), false);
      assert.equal(id > ESI_UNIVERSE_NAMES_MAX_ID, true);
    }
  });

  it("rejects zero, negative, and non-integers", () => {
    assert.equal(fitsUniverseNamesId(0), false);
    assert.equal(fitsUniverseNamesId(-1), false);
    assert.equal(fitsUniverseNamesId(1.5), false);
    assert.equal(fitsUniverseNamesId(Number.NaN), false);
  });
});

describe("classifyLocationId", () => {
  it("labels the reported hangar citadels as structures", () => {
    for (const id of PLAYER_STRUCTURES) {
      assert.equal(isLikelyStructureId(id), true);
      assert.equal(classifyLocationId(id), "structure");
      assert.equal(isNpcStationId(id), false);
      assert.equal(isSolarSystemId(id), false);
    }
  });

  it("keeps NPC stations and solar systems on the names-capable ranges", () => {
    assert.equal(classifyLocationId(60_008_474), "station");
    assert.equal(classifyLocationId(30_000_142), "system");
  });
});
