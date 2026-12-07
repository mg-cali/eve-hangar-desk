import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { fetchStructure, locationFromName, pickTraining, resolveNames } from "./esi.server.ts";

const PLAYER_STRUCTURES = [1_000_000_000_001, 1_000_000_000_002, 1_000_000_000_003];

type FetchCall = { url: string; method: string; body: unknown };

const originalFetch = globalThis.fetch;
const calls: FetchCall[] = [];

afterEach(() => {
  globalThis.fetch = originalFetch;
  calls.length = 0;
});

function jsonResponse(status: number, body: unknown, extraHeaders: Record<string, string> = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get(name: string) {
        const key = name.toLowerCase();
        if (key === "x-pages") return extraHeaders["x-pages"] ?? "1";
        if (key === "retry-after") return extraHeaders["retry-after"] ?? null;
        return extraHeaders[key] ?? null;
      },
    },
    async text() {
      return typeof body === "string" ? body : JSON.stringify(body);
    },
    async json() {
      return body;
    },
  } as Response;
}

function mockFetch(handler: (call: FetchCall) => Response) {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const call = { url, method, body };
    calls.push(call);
    return handler(call);
  }) as typeof fetch;
}

describe("resolveNames", () => {
  it("never POSTs 64-bit structure IDs to /universe/names/", async () => {
    mockFetch((call) => {
      if (call.url.includes("/universe/names/")) {
        return jsonResponse(200, [{ id: 34, name: "Tritanium", category: "inventory_type" }]);
      }
      return jsonResponse(500, "unexpected");
    });

    const names = await resolveNames([34, ...PLAYER_STRUCTURES]);
    assert.equal(names.length, 1);
    assert.equal(names[0]?.id, 34);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0]?.body, [34]);
    for (const id of PLAYER_STRUCTURES) {
      assert.equal((calls[0]?.body as number[]).includes(id), false);
    }
  });

  it("does not call ESI when every ID is a 64-bit structure", async () => {
    mockFetch(() => jsonResponse(500, "should not run"));
    const names = await resolveNames(PLAYER_STRUCTURES);
    assert.deepEqual(names, []);
    assert.equal(calls.length, 0);
  });

  it("splits a 400 chunk and skips the bad id instead of failing the sync", async () => {
    const bad = 1_999_999_999;
    mockFetch((call) => {
      const ids = (call.body as number[]) ?? [];
      if (ids.includes(bad)) {
        return jsonResponse(
          400,
          `failed to coerce value '${ids.find((id) => id === bad)}' into type integer (format: int32)`,
        );
      }
      return jsonResponse(
        200,
        ids.map((id) => ({ id, name: `Type ${id}`, category: "inventory_type" })),
      );
    });

    const names = await resolveNames([34, bad, 35, ...PLAYER_STRUCTURES]);
    const ids = names.map((n) => n.id).sort((a, b) => a - b);
    assert.deepEqual(ids, [34, 35]);
    assert.equal(
      calls.every((c) => Array.isArray(c.body) && !(c.body as number[]).some((id) => id > 2_147_483_647)),
      true,
    );
  });
});

describe("fetchStructure", () => {
  it("returns null on 400 instead of throwing", async () => {
    mockFetch(() => jsonResponse(400, "failed to coerce value"));
    const loc = await fetchStructure(PLAYER_STRUCTURES[0]!, "token");
    assert.equal(loc, null);
  });

  it("resolves a citadel via GET /universe/structures/{id}/", async () => {
    mockFetch((call) => {
      if (call.url.includes("/universe/structures/1000000000001")) {
        return jsonResponse(200, { name: "Example Keepstar", solar_system_id: 30_000_142 });
      }
      if (call.url.includes("/universe/systems/30000142")) {
        return jsonResponse(200, { name: "Jita", security_status: 0.9, constellation_id: 20_000_020 });
      }
      if (call.url.includes("/universe/constellations/")) {
        return jsonResponse(200, { region_id: 10_000_002 });
      }
      if (call.url.includes("/universe/regions/")) {
        return jsonResponse(200, { name: "The Forge" });
      }
      return jsonResponse(404, "nope");
    });

    const loc = await fetchStructure(1_000_000_000_001, "token");
    assert.equal(loc?.name, "Example Keepstar");
    assert.equal(loc?.kind, "structure");
    assert.equal(loc?.systemName, "Jita");
    assert.equal(loc?.regionName, "The Forge");
    assert.equal(calls[0]?.method, "GET");
    assert.match(calls[0]?.url ?? "", /\/universe\/structures\/1000000000001/);
  });
});

describe("locationFromName", () => {
  it("falls back to Structure {id} for player citadels", () => {
    const loc = locationFromName(1_000_000_000_001, undefined);
    assert.equal(loc.kind, "structure");
    assert.equal(loc.name, "Structure 1000000000001");
  });
});

describe("pickTraining", () => {
  const now = Date.parse("2026-09-15T12:00:00Z");

  it("picks the earliest unfinished queue item", () => {
    const item = pickTraining(
      [
        {
          queue_position: 1,
          skill_id: 2,
          finished_level: 4,
          finish_date: "2026-09-16T12:00:00Z",
        },
        {
          queue_position: 0,
          skill_id: 1,
          finished_level: 5,
          finish_date: "2026-09-15T18:00:00Z",
        },
      ],
      now,
    );
    assert.equal(item?.skill_id, 1);
    assert.equal(item?.finished_level, 5);
  });

  it("returns null on an empty queue", () => {
    assert.equal(pickTraining([], now), null);
    assert.equal(pickTraining(null, now), null);
  });
});

