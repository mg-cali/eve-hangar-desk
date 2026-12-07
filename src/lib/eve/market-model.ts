export type MarketOrder = {
  orderId: number;
  price: number;
  volume: number;
  isBuy: boolean;
};

export type MarketQuote = {
  typeId: number;
  name: string;
  bestBuy: number | null;
  bestSell: number | null;
  buyVolume: number;
  sellVolume: number;
  spread: number | null;
};

export type HistoryDay = {
  date: string;
  average: number;
  highest: number;
  lowest: number;
  volume: number;
};

export type TypeMarket = {
  typeId: number;
  name: string;
  volume: number | null;
  bestBuy: number | null;
  bestSell: number | null;
  spread: number | null;
  buyVolume: number;
  sellVolume: number;
  buy: MarketOrder[];
  sell: MarketOrder[];
  history: HistoryDay[];
  watched: boolean;
};

export type WatchItem = MarketQuote & { watched: true };

export function summarizeBook(orders: MarketOrder[]): {
  buy: MarketOrder[];
  sell: MarketOrder[];
  bestBuy: number | null;
  bestSell: number | null;
  buyVolume: number;
  sellVolume: number;
  spread: number | null;
} {
  const buy = orders.filter((o) => o.isBuy).sort((a, b) => b.price - a.price || b.volume - a.volume);
  const sell = orders.filter((o) => !o.isBuy).sort((a, b) => a.price - b.price || b.volume - a.volume);
  const bestBuy = buy[0]?.price ?? null;
  const bestSell = sell[0]?.price ?? null;
  const buyVolume = buy.reduce((s, o) => s + o.volume, 0);
  const sellVolume = sell.reduce((s, o) => s + o.volume, 0);
  const spread = bestBuy && bestSell && bestBuy > 0 ? (bestSell - bestBuy) / bestBuy : null;
  return { buy, sell, bestBuy, bestSell, buyVolume, sellVolume, spread };
}

export function toQuote(typeId: number, name: string, orders: MarketOrder[]): MarketQuote {
  const book = summarizeBook(orders);
  return {
    typeId,
    name,
    bestBuy: book.bestBuy,
    bestSell: book.bestSell,
    buyVolume: book.buyVolume,
    sellVolume: book.sellVolume,
    spread: book.spread,
  };
}
