import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { GROK_PROVIDERS, authEnabled, signIn } from "@/lib/auth/client";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { MgMark } from "@/components/mark";
import { DeskNav } from "@/components/hangar/desk-nav";
import { ItemIcon } from "@/components/hangar/item-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { APP_NAME, APP_PHASE } from "@/lib/eve/constants";
import { formatIsk, formatIskFull, formatQty } from "@/lib/eve/format";
import { getIndustryCookbook, searchJitaTypes } from "@/lib/eve/functions";
import { lineCost, type IndustryActivity, type IndustryCookbook, type IndustryNode } from "@/lib/eve/industry-model";

export function IndustryApp() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <BootScreen />;
  if (!user) return <GoogleGate />;
  return <IndustryDesk />;
}

function IndustryDesk() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { type?: number };
  const selectedId = search.type;
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [qty, setQty] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(new Set(["0"]));

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  const searchQuery = useQuery({
    queryKey: ["jita-search", debounced],
    queryFn: () => searchJitaTypes({ data: { query: debounced } }),
    enabled: debounced.length >= 2,
  });

  const bookQuery = useQuery({
    queryKey: ["industry-cookbook", selectedId, qty],
    queryFn: () => getIndustryCookbook({ data: { typeId: selectedId!, quantity: qty } }),
    enabled: Boolean(selectedId),
  });

  const book = bookQuery.data;

  useEffect(() => {
    setExpanded(new Set(["0"]));
  }, [selectedId, qty]);

  function selectType(typeId: number) {
    void navigate({ to: "/industry", search: { type: typeId } });
    setQuery("");
  }

  function collapseAll() {
    setExpanded(new Set(["0"]));
  }

  function expandAll() {
    if (book) setExpanded(new Set(book.expandable));
  }

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-4 py-3">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-3 rounded-sm text-left outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring/70"
          >
            <MgMark className="size-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold tracking-tight sm:text-base">{APP_NAME}</h1>
                <Badge variant="outline" className="hidden sm:inline-flex">
                  {APP_PHASE}
                </Badge>
              </div>
              <p className="hidden text-xs text-muted-foreground sm:block">Industry cookbook</p>
            </div>
          </Link>
          <div className="min-w-0 flex-1" />
          <DeskNav current="industry" />
          <UserSlot />
        </div>
      </header>

      <main className="mx-auto grid max-w-[1500px] gap-4 px-4 py-5 pb-24 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <section className="rounded-xl border border-border bg-card p-3">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search an item to build"
                className="pl-8"
                autoFocus
              />
              {query ? (
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </label>
            <label className="mt-3 block text-sm">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">Runs of the product</span>
              <Input
                type="number"
                min={1}
                className="mt-1"
                value={qty}
                onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
              />
            </label>
            {debounced.length >= 2 ? (
              <ul className="mt-2 max-h-80 overflow-auto">
                {searchQuery.isFetching && !searchQuery.data?.length ? (
                  <Skeleton className="h-9 w-full" />
                ) : (
                  (searchQuery.data ?? []).map((row) => (
                    <li key={row.typeId}>
                      <button
                        type="button"
                        onClick={() => selectType(row.typeId)}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-secondary"
                      >
                        <ItemIcon typeId={row.typeId} name={row.name} size={32} />
                        <span className="truncate text-sm">{row.name}</span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : (
              <p className="mt-3 px-1 text-xs text-muted-foreground">
                Capitals, modules, fuel, reactions — the tree goes to minerals, moon goo, and PI.
              </p>
            )}
          </section>
        </aside>

        <section className="min-w-0">
          {!selectedId ? (
            <EmptyBook />
          ) : bookQuery.isLoading && !book ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-64 w-full rounded-xl" />
            </div>
          ) : bookQuery.isError ? (
            <p className="rounded-xl border border-border bg-card px-4 py-8 text-sm text-muted-foreground">
              Could not load that cookbook.
            </p>
          ) : book ? (
            <CookbookView book={book} expanded={expanded} onToggle={toggle} onExpandAll={expandAll} onCollapseAll={collapseAll} />
          ) : null}
        </section>
      </main>
    </div>
  );
}

function CookbookView({
  book,
  expanded,
  onToggle,
  onExpandAll,
  onCollapseAll,
}: {
  book: IndustryCookbook;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}) {
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3 rounded-xl border border-border bg-card p-4">
        <ItemIcon typeId={book.typeId} name={book.name} size={64} />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold tracking-tight">{book.name}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatQty(book.quantity)}× · ME 0 · Jita 4-4 prices · Inventory matching comes next
          </p>
        </div>
        <Link to="/jita" search={{ type: book.typeId }} className="text-sm text-accent hover:underline">
          Open in Jita
        </Link>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Product sell" value={lineCost(book.quantity, book.product.sell)} hint="Jita 4-4 ask" />
        <SummaryCard label="Product buy" value={lineCost(book.quantity, book.product.buy)} hint="Jita 4-4 bid" />
        <SummaryCard label="Raw basket buy" value={book.rawBuy} hint="Sum of leaf bids" />
        <SummaryCard label="Raw basket sell" value={book.rawSell} hint="Sum of leaf asks" />
      </div>

      {book.blueprints.length ? (
        <section className="rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-semibold">Blueprints and formulas</h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {book.blueprints.map((bp) => (
              <li key={bp.typeId}>
                <span className="inline-flex items-center gap-2 rounded-md border border-border bg-secondary px-2 py-1 text-xs">
                  <ActivityBadge activity={bp.activity as IndustryActivity} />
                  {bp.name}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!book.hasRecipe ? (
        <p className="rounded-xl border border-border bg-card px-4 py-8 text-sm text-muted-foreground">
          No manufacturing, reaction, or planetary recipe. Treat this as a raw input.
        </p>
      ) : (
        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold">Recipe tree</h3>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={onCollapseAll}>
                <ChevronsDownUp className="size-4" />
                Collapse all
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={onExpandAll}>
                <ChevronsUpDown className="size-4" />
                Expand all
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Material</th>
                  <th className="px-3 py-2 text-right font-medium">Qty</th>
                  <th className="px-3 py-2 text-right font-medium">Jita buy</th>
                  <th className="px-3 py-2 text-right font-medium">Jita sell</th>
                  <th className="px-3 py-2 text-right font-medium">Line buy</th>
                  <th className="px-3 py-2 text-right font-medium">Line sell</th>
                </tr>
              </thead>
              <tbody>
                <TreeRows node={book.tree} book={book} expanded={expanded} depth={0} onToggle={onToggle} />
              </tbody>
            </table>
          </div>
        </section>
      )}

      {book.hasRecipe && book.raw.length ? (
        <section className="rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-semibold">Raw basket</h3>
          <p className="mt-1 text-xs text-muted-foreground">Everything with no further recipe, rolled up.</p>
          <ul className="mt-3 divide-y divide-border">
            {book.raw.slice(0, 40).map((line) => (
              <li key={line.typeId} className="flex items-center gap-3 py-2">
                <ItemIcon typeId={line.typeId} name={line.name} size={32} />
                <p className="min-w-0 flex-1 truncate text-sm">{line.name}</p>
                <p className="font-mono text-xs tabular-nums text-muted-foreground">{formatQty(line.quantity)}</p>
                <p className="w-24 text-right font-mono text-xs tabular-nums">{formatIsk(line.lineBuy)}</p>
                <p className="w-24 text-right font-mono text-xs tabular-nums text-accent">{formatIsk(line.lineSell)}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function TreeRows({
  node,
  book,
  expanded,
  depth,
  onToggle,
}: {
  node: IndustryNode;
  book: IndustryCookbook;
  expanded: Set<string>;
  depth: number;
  onToggle: (id: string) => void;
}) {
  const name = book.names[String(node.typeId)] ?? `Type ${node.typeId}`;
  const quote = book.quotes[String(node.typeId)];
  const buy = quote?.bestBuy ?? null;
  const sell = quote?.bestSell ?? null;
  const open = expanded.has(node.id);
  const hasKids = node.children.length > 0;
  const bpName = node.blueprintTypeId ? book.names[String(node.blueprintTypeId)] : null;

  return (
    <>
      <tr className="border-t border-border/80 hover:bg-secondary/40">
        <td className="px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2" style={{ paddingLeft: depth * 16 }}>
            {hasKids ? (
              <button
                type="button"
                className="grid size-6 shrink-0 place-items-center rounded-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                onClick={() => onToggle(node.id)}
                aria-label={open ? "Collapse" : "Expand"}
              >
                {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
              </button>
            ) : (
              <span className="size-6 shrink-0" />
            )}
            <ItemIcon typeId={node.typeId} name={name} size={32} />
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <Link to="/jita" search={{ type: node.typeId }} className="truncate hover:text-accent">
                  {name}
                </Link>
                <ActivityBadge activity={node.activity} />
              </div>
              {bpName ? <p className="truncate text-xs text-muted-foreground">{bpName}{node.runs ? ` · ${node.runs} run${node.runs === 1 ? "" : "s"}` : ""}</p> : null}
            </div>
          </div>
        </td>
        <td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatQty(node.quantity)}</td>
        <td className="px-3 py-1.5 text-right font-mono tabular-nums" title={formatIskFull(buy)}>
          {formatIsk(buy)}
        </td>
        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-accent" title={formatIskFull(sell)}>
          {formatIsk(sell)}
        </td>
        <td className="px-3 py-1.5 text-right font-mono tabular-nums" title={formatIskFull(lineCost(node.quantity, buy))}>
          {formatIsk(lineCost(node.quantity, buy))}
        </td>
        <td className="px-3 py-1.5 text-right font-mono tabular-nums" title={formatIskFull(lineCost(node.quantity, sell))}>
          {formatIsk(lineCost(node.quantity, sell))}
        </td>
      </tr>
      {hasKids && open
        ? node.children.map((child) => (
            <TreeRows key={child.id} node={child} book={book} expanded={expanded} depth={depth + 1} onToggle={onToggle} />
          ))
        : null}
    </>
  );
}

function SummaryCard({ label, value, hint }: { label: string; value: number | null; hint: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-2xl tabular-nums text-accent" title={formatIskFull(value)}>
        {formatIsk(value)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function ActivityBadge({ activity }: { activity: IndustryActivity | string }) {
  if (activity === "raw") return null;
  const label = activity === "manufacturing" ? "Build" : activity === "reaction" ? "Reaction" : activity === "planetary" ? "PI" : activity;
  return (
    <span className="shrink-0 rounded-sm border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
      {label}
    </span>
  );
}

function EmptyBook() {
  return (
    <div className="grid min-h-80 place-items-center rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
      <div>
        <h2 className="text-lg font-semibold">Cookbook</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Search a ship, module, or reaction product. Collapse all keeps the main recipe. Expand all walks every
          component down to raw materials.
        </p>
      </div>
    </div>
  );
}

function GoogleGate() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="w-full max-w-sm text-center">
        <MgMark className="mx-auto size-12" />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">{APP_NAME}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sign in to open the industry cookbook.</p>
        <div className="mt-8 space-y-2">
          {authEnabled ? (
            GROK_PROVIDERS.map((p) => (
              <Button key={p.providerId} type="button" className="w-full" onClick={() => signIn(p.providerId, { callbackURL: "/industry" })}>
                Continue with {p.label}
              </Button>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">Open this desk locally after linking characters.</p>
          )}
        </div>
      </div>
    </main>
  );
}

function BootScreen() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="text-center">
        <MgMark className="mx-auto size-12" />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">{APP_NAME}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Loading industry desk…</p>
      </div>
    </main>
  );
}

function UserSlot() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <Skeleton className="h-8 w-28" />;
  if (!user) {
    return (
      <a href="/login" className="text-sm text-muted-foreground hover:text-foreground">
        Sign in
      </a>
    );
  }
  return (
    <div className="[&_button]:text-muted-foreground [&_img]:ring-1 [&_img]:ring-border [&_span]:text-foreground">
      <UserButton />
    </div>
  );
}
