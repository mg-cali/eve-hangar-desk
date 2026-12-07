import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildIndustryTree,
  collectBlueprints,
  collectRaw,
  expandableIds,
  type RecipeMap,
} from "./industry-model.ts";

const recipes: RecipeMap = {
  "1": {
    activity: "manufacturing",
    blueprintTypeId: 101,
    outputQty: 1,
    time: 10,
    materials: [
      { typeId: 2, quantity: 2 },
      { typeId: 9, quantity: 10 },
    ],
  },
  "2": {
    activity: "reaction",
    blueprintTypeId: 202,
    outputQty: 2,
    time: 5,
    materials: [{ typeId: 3, quantity: 5 }],
  },
};

describe("buildIndustryTree", () => {
  it("shows the main recipe at the root and scales nested reactions by runs", () => {
    const tree = buildIndustryTree(1, 1, recipes);
    assert.equal(tree.activity, "manufacturing");
    assert.equal(tree.children.length, 2);
    const reaction = tree.children[0]!;
    assert.equal(reaction.activity, "reaction");
    assert.equal(reaction.quantity, 2);
    assert.equal(reaction.runs, 1);
    assert.equal(reaction.children[0]?.quantity, 5);
    assert.equal(tree.children[1]?.activity, "raw");
  });

  it("rounds runs up when output is batched", () => {
    const tree = buildIndustryTree(2, 3, recipes);
    assert.equal(tree.runs, 2);
    assert.equal(tree.children[0]?.quantity, 10);
  });
});

describe("collectRaw", () => {
  it("rolls nested materials into a raw basket", () => {
    const tree = buildIndustryTree(1, 1, recipes);
    const raw = Object.fromEntries(collectRaw(tree).map((r) => [r.typeId, r.quantity]));
    assert.equal(raw[3], 5);
    assert.equal(raw[9], 10);
    assert.equal(raw[2], undefined);
  });
});

describe("collectBlueprints", () => {
  it("lists manufacturing and reaction formulas once", () => {
    const tree = buildIndustryTree(1, 1, recipes);
    const bps = collectBlueprints(tree);
    assert.deepEqual(
      bps.map((b) => b.typeId).sort((a, b) => a - b),
      [101, 202],
    );
  });
});

describe("expandableIds", () => {
  it("collapse-all keeps only the root id", () => {
    const tree = buildIndustryTree(1, 1, recipes);
    const ids = expandableIds(tree);
    assert.equal(ids[0], "0");
    assert.ok(ids.length > 1);
  });
});
