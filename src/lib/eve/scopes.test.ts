import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EVE_SCOPES } from "./constants.ts";

const ALLOWED = [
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
];

describe("EVE_SCOPES", () => {
  it("requests only the scopes the desks call", () => {
    assert.deepEqual([...EVE_SCOPES], ALLOWED);
  });

  it("does not request mail, fleet, contact, fitting, waypoint, or planet writes", () => {
    const joined = EVE_SCOPES.join(" ");
    for (const forbidden of ["esi-mail.", "esi-fleets.", "write_contacts", "write_fittings", "write_waypoint", "esi-planets."]) {
      assert.equal(joined.includes(forbidden), false, forbidden);
    }
  });
});
