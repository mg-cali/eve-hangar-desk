export type IndustryActivity = "manufacturing" | "reaction" | "planetary" | "raw";

export type RecipeMaterial = { typeId: number; quantity: number };

export type Recipe = {
  activity: Exclude<IndustryActivity, "raw">;
  blueprintTypeId: number;
  schematicName?: string;
  outputQty: number;
  time: number;
  materials: RecipeMaterial[];
};

export type RecipeMap = Record<string, Recipe>;

export type IndustryNode = {
  id: string;
  typeId: number;
  quantity: number;
  activity: IndustryActivity;
  blueprintTypeId: number | null;
  runs: number | null;
  children: IndustryNode[];
};

export type RawLine = {
  typeId: number;
  quantity: number;
};

export function getRecipe(recipes: RecipeMap, typeId: number): Recipe | null {
  return recipes[String(typeId)] ?? recipes[typeId as unknown as string] ?? null;
}

export function buildIndustryTree(typeId: number, quantity = 1, recipes: RecipeMap): IndustryNode {
  return buildNode(typeId, quantity, recipes, [], "0");
}

function buildNode(
  typeId: number,
  quantity: number,
  recipes: RecipeMap,
  stack: number[],
  id: string,
): IndustryNode {
  const recipe = getRecipe(recipes, typeId);
  if (!recipe || recipe.outputQty <= 0 || stack.includes(typeId)) {
    return {
      id,
      typeId,
      quantity,
      activity: "raw",
      blueprintTypeId: null,
      runs: null,
      children: [],
    };
  }
  const runs = Math.ceil(quantity / recipe.outputQty);
  const children = recipe.materials.map((mat, i) =>
    buildNode(mat.typeId, mat.quantity * runs, recipes, [...stack, typeId], `${id}.${i}`),
  );
  return {
    id,
    typeId,
    quantity,
    activity: recipe.activity,
    blueprintTypeId: recipe.blueprintTypeId,
    runs,
    children,
  };
}

export function collectRaw(node: IndustryNode): RawLine[] {
  const map = new Map<number, number>();
  walkRaw(node, map);
  return [...map.entries()].map(([typeId, quantity]) => ({ typeId, quantity }));
}

function walkRaw(node: IndustryNode, map: Map<number, number>) {
  if (!node.children.length) {
    map.set(node.typeId, (map.get(node.typeId) ?? 0) + node.quantity);
    return;
  }
  for (const child of node.children) walkRaw(child, map);
}

export function collectTypeIds(node: IndustryNode): number[] {
  const ids = new Set<number>();
  walkIds(node, ids);
  return [...ids];
}

function walkIds(node: IndustryNode, ids: Set<number>) {
  ids.add(node.typeId);
  if (node.blueprintTypeId) ids.add(node.blueprintTypeId);
  for (const child of node.children) walkIds(child, ids);
}

export function collectBlueprints(node: IndustryNode): Array<{ typeId: number; activity: Exclude<IndustryActivity, "raw"> }> {
  const map = new Map<number, Exclude<IndustryActivity, "raw">>();
  walkBps(node, map);
  return [...map.entries()].map(([typeId, activity]) => ({ typeId, activity }));
}

function walkBps(node: IndustryNode, map: Map<number, Exclude<IndustryActivity, "raw">>) {
  if (node.activity !== "raw" && node.blueprintTypeId) {
    if (!map.has(node.blueprintTypeId)) map.set(node.blueprintTypeId, node.activity);
  }
  for (const child of node.children) walkBps(child, map);
}

export function expandableIds(node: IndustryNode): string[] {
  const ids: string[] = [];
  walkExpand(node, ids);
  return ids;
}

function walkExpand(node: IndustryNode, ids: string[]) {
  if (node.children.length) {
    ids.push(node.id);
    for (const child of node.children) walkExpand(child, ids);
  }
}

export function lineCost(quantity: number, unit: number | null | undefined): number | null {
  if (unit == null || Number.isNaN(unit)) return null;
  return quantity * unit;
}

export type IndustryQuote = { bestBuy: number | null; bestSell: number | null };

export type IndustryCookbook = {
  typeId: number;
  name: string;
  quantity: number;
  hasRecipe: boolean;
  tree: IndustryNode;
  expandable: string[];
  names: Record<string, string>;
  quotes: Record<string, IndustryQuote>;
  blueprints: Array<{ typeId: number; name: string; activity: string }>;
  product: { buy: number | null; sell: number | null };
  raw: Array<{
    typeId: number;
    name: string;
    quantity: number;
    jitaBuy: number | null;
    jitaSell: number | null;
    lineBuy: number | null;
    lineSell: number | null;
  }>;
  rawBuy: number | null;
  rawSell: number | null;
};

