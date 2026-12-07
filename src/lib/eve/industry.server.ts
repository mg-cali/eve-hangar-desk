// Blueprint quantities in ./sde/recipes.json are CCP Game Data, not MIT. See NOTICE.
import recipesJson from "./sde/recipes.json";
import { resolveNames } from "./esi.server";
import {
  buildIndustryTree,
  collectBlueprints,
  collectRaw,
  collectTypeIds,
  expandableIds,
  getRecipe,
  lineCost,
  type IndustryCookbook,
  type IndustryQuote,
  type RecipeMap,
} from "./industry-model";
import { getJitaQuotes } from "./market.server";

const recipes = recipesJson as RecipeMap;

export type { IndustryCookbook };

export async function loadCookbook(typeId: number, quantity = 1): Promise<IndustryCookbook> {
  const recipe = getRecipe(recipes, typeId);
  const tree = buildIndustryTree(typeId, quantity, recipes);
  const typeIds = collectTypeIds(tree);
  const [names, quotes] = await Promise.all([loadNames(typeIds), getJitaQuotes(typeIds)]);
  const nameMap: Record<string, string> = {};
  for (const [id, name] of names) nameMap[String(id)] = name;
  const quoteMap: Record<string, IndustryQuote> = {};
  for (const [id, q] of quotes) quoteMap[String(id)] = q;

  const productQ = quotes.get(typeId) ?? { bestBuy: null, bestSell: null };
  const rawLines = collectRaw(tree).map((line) => {
    const q = quotes.get(line.typeId) ?? { bestBuy: null, bestSell: null };
    return {
      typeId: line.typeId,
      name: names.get(line.typeId) ?? `Type ${line.typeId}`,
      quantity: line.quantity,
      jitaBuy: q.bestBuy,
      jitaSell: q.bestSell,
      lineBuy: lineCost(line.quantity, q.bestBuy),
      lineSell: lineCost(line.quantity, q.bestSell),
    };
  });
  rawLines.sort((a, b) => (b.lineBuy ?? 0) - (a.lineBuy ?? 0));

  const bps = collectBlueprints(tree).map((bp) => ({
    typeId: bp.typeId,
    activity: bp.activity,
    name: names.get(bp.typeId) ?? `Type ${bp.typeId}`,
  }));

  return {
    typeId,
    name: names.get(typeId) ?? `Type ${typeId}`,
    quantity,
    hasRecipe: Boolean(recipe),
    tree,
    expandable: expandableIds(tree),
    names: nameMap,
    quotes: quoteMap,
    blueprints: bps,
    product: { buy: productQ.bestBuy, sell: productQ.bestSell },
    raw: rawLines,
    rawBuy: sumCosts(rawLines.map((l) => l.lineBuy)),
    rawSell: sumCosts(rawLines.map((l) => l.lineSell)),
  };
}

export function recipeCount() {
  return Object.keys(recipes).length;
}

async function loadNames(ids: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids)];
  const names = await resolveNames(unique);
  const map = new Map<number, string>();
  for (const n of names) map.set(n.id, n.name);
  for (const id of unique) {
    if (!map.has(id)) map.set(id, `Type ${id}`);
  }
  return map;
}

function sumCosts(values: Array<number | null>): number | null {
  let total = 0;
  let any = false;
  for (const v of values) {
    if (v == null) continue;
    total += v;
    any = true;
  }
  return any ? total : values.length ? null : 0;
}
