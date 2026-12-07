import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Copy, ExternalLink, Plus, Search, Star, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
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
import { formatIsk, formatIskFull, formatM3, formatPctAbs, formatQty } from "@/lib/eve/format";
import {
  addJitaWatch,
  getHangar,
  getJitaTypeMarket,
  getJitaWatchlist,
  openJitaMarketWindow,
  removeJitaWatch,
  searchJitaTypes,
} from "@/lib/eve/functions";
import type { HistoryDay, MarketOrder, TypeMarket, WatchItem } from "@/lib/eve/market-model";
import { cn } from "@/lib/utils";

export function JitaApp() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <BootScreen />;
  if (!user) return <GoogleGate />;
  return <JitaDesk />;
}

function JitaDesk() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { type?: number };
  const selectedId = search.type;
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  const hangarQuery = useQuery({ queryKey: ["hangar"], queryFn: () => getHangar() });
  const watchQuery = useQuery({ queryKey: ["jita-watch"], queryFn: () => getJitaWatchlist() });
  const marketQuery = useQuery({
    queryKey: ["jita-type", selectedId],
    queryFn: () => getJitaTypeMarket({ data: { typeId: selectedId! } }),
    enabled: Boolean(selectedId),
  });
  const searchQuery = useQuery({
    queryKey: ["jita-search", debounced],
    queryFn: () => searchJitaTypes({ data: { query: debounced } }),
    enabled: debounced.length >= 2,
  });

  const characterId = hangarQuery.data?.characters[0]?.characterId ?? null;
  const watch = watchQuery.data ?? [];
  const market = marketQuery.data;

  function selectType(typeId: number) {
    void navigate({ to: "/jita", search: { type: typeId } });
    setQuery("");
  }

  const addWatch = useMutation({
    mutationFn: (row: { typeId: number; name: string }) => addJitaWatch({ data: row }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["jita-watch"] });
      await queryClient.invalidateQueries({ queryKey: ["jita-type"] });
      toast.success("Added to list");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not add"),
  });

  const removeWatch = useMutation({
    mutationFn: (typeId: number) => removeJitaWatch({ data: { typeId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["jita-watch"] });
      await queryClient.invalidateQueries({ queryKey: ["jita-type"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not remove"),
  });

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
              <p className="hidden text-xs text-muted-foreground sm:block">Jita 4-4 market</p>
            </div>
          </Link>
          <div className="min-w-0 flex-1" />
          <DeskNav current="jita" />
          <UserSlot />
        </div>
      </header>

      <main className="mx-auto grid max-w-[1500px] gap-4 px-4 py-5 pb-24 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <section className="rounded-xl border border-border bg-card p-3">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search the Jita market"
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
            {debounced.length >= 2 ? (
              <SearchResults
                loading={searchQuery.isFetching}
                results={searchQuery.data ?? []}
                watched={new Set(watch.map((w) => w.typeId))}
                onSelect={selectType}
                onAdd={(row) => addWatch.mutate(row)}
              />
            ) : (
              <p className="mt-3 px-1 text-xs text-muted-foreground">Type at least two letters. Results are Jita 4-4 prices.</p>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card">
            <header className="flex items-center justify-between px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold">Watch list</h2>
                <p className="text-xs text-muted-foreground">Buy and sell at 4-4</p>
              </div>
              <span className="text-xs text-muted-foreground">{watch.length}</span>
            </header>
            {watchQuery.isLoading ? (
              <div className="space-y-2 px-4 pb-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : watch.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-muted-foreground">
                Search an item and star it. The list keeps Jita buy and sell on those types.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {watch.map((item) => (
                  <WatchRow
                    key={item.typeId}
                    item={item}
                    active={item.typeId === selectedId}
                    onSelect={() => selectType(item.typeId)}
                    onRemove={() => removeWatch.mutate(item.typeId)}
                  />
                ))}
              </ul>
            )}
          </section>
        </aside>

        <section className="min-w-0">
          {!selectedId ? (
            <EmptyMarket />
          ) : marketQuery.isLoading && !market ? (
            <MarketSkeleton />
          ) : marketQuery.isError ? (
            <p className="rounded-xl border border-border bg-card px-4 py-8 text-sm text-muted-foreground">
              Could not load that type from ESI.
            </p>
          ) : market ? (
            <TypeMarketPanel
              market={market}
              characterId={characterId}
              onAdd={() => addWatch.mutate({ typeId: market.typeId, name: market.name })}
              onRemove={() => removeWatch.mutate(market.typeId)}
            />
          ) : null}
        </section>
      </main>
    </div>
  );
}

function SearchResults({
  loading,
  results,
  watched,
  onSelect,
  onAdd,
}: {
  loading: boolean;
  results: Array<{ typeId: number; name: string }>;
  watched: Set<number>;
  onSelect: (typeId: number) => void;
  onAdd: (row: { typeId: number; name: string }) => void;
}) {
  if (loading && results.length === 0) {
    return (
      <div className="mt-3 space-y-2">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    );
  }
  if (!results.length) {
    return <p className="mt-3 px-1 text-sm text-muted-foreground">No types matched.</p>;
  }
  return (
    <ul className="mt-2 max-h-72 overflow-auto">
      {results.map((row) => (
        <li key={row.typeId} className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSelect(row.typeId)}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-secondary"
          >
            <ItemIcon typeId={row.typeId} name={row.name} size={32} />
            <span className="truncate text-sm">{row.name}</span>
          </button>
          {watched.has(row.typeId) ? (
            <Star className="mr-2 size-4 text-accent" />
          ) : (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Add ${row.name}`}
              onClick={() => onAdd(row)}
            >
              <Plus className="size-4" />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function WatchRow({
  item,
  active,
  onSelect,
  onRemove,
}: {
  item: WatchItem;
  active: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  return (
    <li className={cn("flex items-stretch", active && "bg-secondary/70")}>
      <button type="button" onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left">
        <ItemIcon typeId={item.typeId} name={item.name} size={32} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{item.name}</p>
          <p className="font-mono text-xs tabular-nums text-muted-foreground">
            <span title={formatIskFull(item.bestBuy)}>{formatIsk(item.bestBuy)}</span>
            <span className="mx-1 text-border">/</span>
            <span className="text-accent" title={formatIskFull(item.bestSell)}>
              {formatIsk(item.bestSell)}
            </span>
          </p>
        </div>
      </button>
      <Button type="button" size="icon" variant="ghost" className="self-center" onClick={onRemove} aria-label={`Remove ${item.name}`}>
        <Trash2 className="size-3.5" />
      </Button>
    </li>
  );
}

function TypeMarketPanel({
  market,
  characterId,
  onAdd,
  onRemove,
}: {
  market: TypeMarket;
  characterId: number | null;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const open = useMutation({
    mutationFn: () => {
      if (!characterId) throw new Error("Link a character to open the in-game market");
      return openJitaMarketWindow({ data: { characterId, typeId: market.typeId } });
    },
    onSuccess: () => toast.success(`Opened ${market.name} in EVE`),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not open EVE"),
  });

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3 rounded-xl border border-border bg-card p-4">
        <ItemIcon typeId={market.typeId} name={market.name} size={64} />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold tracking-tight">{market.name}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Jita IV-4 · The Forge
            {market.volume != null ? ` · ${formatM3(market.volume)} packaged` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          {market.watched ? (
            <Button type="button" variant="outline" size="sm" onClick={onRemove}>
              <Trash2 className="size-4" />
              Remove
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={onAdd}>
              <Plus className="size-4" />
              Add to list
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => open.mutate()} disabled={open.isPending}>
            <ExternalLink className="size-4" />
            In EVE
          </Button>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Best sell" value={market.bestSell} hint="Cheapest ask in 4-4" />
        <Stat label="Best buy" value={market.bestBuy} hint="Highest bid in 4-4" />
        <div className="rounded-xl border border-border bg-card px-4 py-3">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Spread</p>
          <p className="mt-1 font-mono text-2xl tabular-nums text-accent">{formatPctAbs(market.spread)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatQty(market.sellVolume)} on sale · {formatQty(market.buyVolume)} demanded
          </p>
        </div>
      </div>

      <HistoryChart history={market.history} />

      <div className="grid gap-4 xl:grid-cols-2">
        <OrderTable title="Sellers" side="sell" orders={market.sell} empty="No sell orders in Jita 4-4." />
        <OrderTable title="Buyers" side="buy" orders={market.buy} empty="No buy orders in Jita 4-4." />
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number | null; hint: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
        {value != null ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7"
            aria-label={`Copy ${label}`}
            onClick={() => {
              void navigator.clipboard.writeText(String(value));
              toast.success("Copied");
            }}
          >
            <Copy className="size-3.5" />
          </Button>
        ) : null}
      </div>
      <p className="mt-1 font-mono text-2xl tabular-nums" title={formatIskFull(value)}>
        {formatIsk(value)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function HistoryChart({ history }: { history: HistoryDay[] }) {
  const data = useMemo(
    () =>
      history.map((d) => ({
        ...d,
        label: d.date.slice(5),
      })),
    [history],
  );
  if (data.length < 2) {
    return (
      <div className="rounded-xl border border-border bg-card px-4 py-8 text-sm text-muted-foreground">
        No Forge history for this type yet.
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">The Forge · 90 days</h3>
        <p className="text-xs text-muted-foreground">Average price and volume</p>
      </div>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis
              yAxisId="price"
              tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={56}
              tickFormatter={(v) => formatIsk(Number(v))}
            />
            <YAxis
              yAxisId="vol"
              orientation="right"
              tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={44}
              tickFormatter={(v) => formatQty(Number(v))}
            />
            <ChartTooltip
              content={({ active, payload }) => {
                if (!active || !payload?.[0]) return null;
                const row = payload[0].payload as HistoryDay & { label: string };
                return (
                  <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
                    <p className="text-muted-foreground">{row.date}</p>
                    <p className="mt-1 font-mono">Avg {formatIsk(row.average)}</p>
                    <p className="font-mono text-muted-foreground">
                      {formatIsk(row.lowest)} – {formatIsk(row.highest)}
                    </p>
                    <p className="mt-1">Vol {formatQty(row.volume)}</p>
                  </div>
                );
              }}
            />
            <Bar yAxisId="vol" dataKey="volume" fill="var(--color-border)" radius={[2, 2, 0, 0]} />
            <Area
              yAxisId="price"
              type="monotone"
              dataKey="average"
              stroke="var(--color-accent)"
              fill="color-mix(in oklab, var(--color-accent) 18%, transparent)"
              strokeWidth={2}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function OrderTable({
  title,
  side,
  orders,
  empty,
}: {
  title: string;
  side: "buy" | "sell";
  orders: MarketOrder[];
  empty: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between px-4 py-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-xs text-muted-foreground">{orders.length} shown</span>
      </div>
      {orders.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-1.5 text-left font-medium">Price</th>
              <th className="px-4 py-1.5 text-right font-medium">Qty</th>
              <th className="px-4 py-1.5 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o, i) => (
              <tr key={o.orderId} className={cn("border-t border-border/80", i === 0 && "bg-secondary/50")}>
                <td className={cn("px-4 py-1.5 font-mono tabular-nums", side === "sell" ? "text-accent" : "")} title={formatIskFull(o.price)}>
                  {o.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                </td>
                <td className="px-4 py-1.5 text-right font-mono tabular-nums">{formatQty(o.volume)}</td>
                <td className="px-4 py-1.5 text-right font-mono tabular-nums text-muted-foreground" title={formatIskFull(o.price * o.volume)}>
                  {formatIsk(o.price * o.volume)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function EmptyMarket() {
  return (
    <div className="grid min-h-80 place-items-center rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
      <div>
        <h2 className="text-lg font-semibold">Jita 4-4</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Search any type, open the live order book, and pin a short list so you can see buy and sell without hunting
          through the in-game market.
        </p>
      </div>
    </div>
  );
}

function MarketSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-56 rounded-xl" />
    </div>
  );
}

function GoogleGate() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="w-full max-w-sm text-center">
        <MgMark className="mx-auto size-12" />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">{APP_NAME}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sign in to browse Jita 4-4.</p>
        <div className="mt-8 space-y-2">
          {authEnabled ? (
            GROK_PROVIDERS.map((p) => (
              <Button key={p.providerId} type="button" className="w-full" onClick={() => signIn(p.providerId, { callbackURL: "/jita" })}>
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
        <p className="mt-2 text-sm text-muted-foreground">Loading Jita market…</p>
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
