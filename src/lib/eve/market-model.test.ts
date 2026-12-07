import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { summarizeBook, toQuote } from "./market-model.ts";

describe("summarizeBook", () => {
  it("sorts Jita sell cheap-first and buy high-first", () => {
    const book = summarizeBook([
      { orderId: 1, price: 10, volume: 5, isBuy: true },
      { orderId: 2, price: 12, volume: 2, isBuy: true },
      { orderId: 3, price: 20, volume: 4, isBuy: false },
      { orderId: 4, price: 15, volume: 1, isBuy: false },
    ]);
    assert.equal(book.bestBuy, 12);
    assert.equal(book.bestSell, 15);
    assert.equal(book.buy[0]?.orderId, 2);
    assert.equal(book.sell[0]?.orderId, 4);
    assert.equal(book.buyVolume, 7);
    assert.equal(book.sellVolume, 5);
    assert.equal(book.spread, (15 - 12) / 12);
  });

  it("handles a one-sided book", () => {
    const book = summarizeBook([{ orderId: 1, price: 50, volume: 3, isBuy: false }]);
    assert.equal(book.bestBuy, null);
    assert.equal(book.bestSell, 50);
    assert.equal(book.spread, null);
  });
});

describe("toQuote", () => {
  it("names the type and keeps both sides", () => {
    const q = toQuote(587, "Rifter", [
      { orderId: 1, price: 400_000, volume: 10, isBuy: true },
      { orderId: 2, price: 450_000, volume: 4, isBuy: false },
    ]);
    assert.equal(q.name, "Rifter");
    assert.equal(q.bestBuy, 400_000);
    assert.equal(q.bestSell, 450_000);
  });
});
