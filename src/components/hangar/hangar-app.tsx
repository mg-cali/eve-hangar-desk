import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Filter,
  LayoutGrid,
  MapPinned,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Table2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { GROK_PROVIDERS, authEnabled, signIn } from "@/lib/auth/client";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { MgMark } from "@/components/mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { CharacterAvatar } from "@/components/hangar/item-icon";
import { DeskNav } from "@/components/hangar/desk-nav";
import { LocationView } from "@/components/hangar/location-view";
import { SetupPanel } from "@/components/hangar/setup-panel";
import { TableView } from "@/components/hangar/table-view";
import { TypeView } from "@/components/hangar/type-view";
import { APP_NAME, APP_PHASE, EVE_CALLBACK_URL, EVE_DESK_ORIGIN } from "@/lib/eve/constants";
import { formatIsk, formatIskFull, formatM3, relativeTime } from "@/lib/eve/format";
import {
  applyCharacterOrder,
  applyFilters,
  EMPTY_FILTERS,
  enrichHangar,
  insertCharacterIdRelative,
  moveCharacterId,
  totalValue,
  totalVolume,
  uniqueCategories,
  uniqueRegions,
  type HangarFilters,
} from "@/lib/eve/hangar-model";
import {
  getEveSettings,
  getHangar,
  reorderEveCharacters,
  startEveLogin,
  syncAllCharacters,
  syncEveCharacter,
  unlinkCharacter,
} from "@/lib/eve/functions";
import { openEveSsoPopup } from "@/lib/eve/sso-popup";
import type { HangarPayload, HangarView, RosterCharacter } from "@/lib/eve/types";
import { cn } from "@/lib/utils";

export function HangarApp() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <BootScreen />;
  if (!user) return <GoogleGate />;
  return <HangarDesk />;
}

function HangarDesk() {
  const queryClient = useQueryClient();
  const { user, isPending } = useCurrentUserState();
  const search = useSearch({ strict: false }) as { character?: number };
  const [view, setView] = useState<HangarView>("locations");
  const [filters, setFilters] = useState<HangarFilters>(() =>
    search.character ? { ...EMPTY_FILTERS, characterIds: [search.character] } : EMPTY_FILTERS,
  );
  const [setupOpen, setSetupOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    if (search.character) {
      setFilters((f) => ({ ...f, characterIds: [search.character!] }));
    }
  }, [search.character]);

  const hangarQuery = useQuery({
    queryKey: ["hangar"],
    queryFn: () => getHangar(),
    enabled: !isPending && Boolean(user),
  });
  const settingsQuery = useQuery({
    queryKey: ["eve-settings"],
    queryFn: () => getEveSettings(),
    enabled: !isPending && Boolean(user),
  });

  const payload: HangarPayload | undefined = hangarQuery.data;

  const syncAll = useMutation({
    mutationFn: () => syncAllCharacters(),
    onSuccess: (res) => {
      const failed = res.results.filter((r) => !r.ok);
      if (failed.length) toast.error(`${failed.length} character${failed.length === 1 ? "" : "s"} failed to sync`);
      else toast.success("Hangar synced from ESI");
      void queryClient.invalidateQueries({ queryKey: ["hangar"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Sync failed"),
  });

  useEffect(() => {
    function onMsg(ev: MessageEvent) {
      if (ev.origin !== window.location.origin) return;
      if (ev.data && ev.data.type === "eve-sso" && ev.data.ok) {
        toast.success("Character linked — syncing hangar");
        void queryClient.invalidateQueries({ queryKey: ["hangar"] });
        void syncAll.mutateAsync().catch(() => undefined);
      }
    }
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [queryClient, syncAll]);

  const syncOne = useMutation({
    mutationFn: (characterId: number) => syncEveCharacter({ data: { characterId } }),
    onSuccess: () => {
      toast.success("Character hangar updated");
      void queryClient.invalidateQueries({ queryKey: ["hangar"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Sync failed"),
  });
  const unlink = useMutation({
    mutationFn: (characterId: number) => unlinkCharacter({ data: { characterId } }),
    onSuccess: () => {
      toast.success("Character removed");
      void queryClient.invalidateQueries({ queryKey: ["hangar"] });
    },
  });
  const reorder = useMutation({
    mutationFn: (characterIds: number[]) => reorderEveCharacters({ data: { characterIds } }),
    onMutate: async (characterIds) => {
      await queryClient.cancelQueries({ queryKey: ["hangar"] });
      const prev = queryClient.getQueryData<HangarPayload>(["hangar"]);
      if (prev) {
        queryClient.setQueryData<HangarPayload>(["hangar"], {
          ...prev,
          characters: applyCharacterOrder(prev.characters, characterIds),
        });
      }
      return { prev };
    },
    onError: (_err, _ids, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["hangar"], ctx.prev);
      toast.error("Could not save character order");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["hangar"] });
    },
  });

  const enriched = useMemo(() => (payload ? enrichHangar(payload) : []), [payload]);
  const filtered = useMemo(() => applyFilters(enriched, filters), [enriched, filters]);
  const value = totalValue(filtered);
  const volume = totalVolume(filtered);
  const regions = useMemo(() => uniqueRegions(enriched), [enriched]);
  const categories = useMemo(() => uniqueCategories(enriched), [enriched]);
  const activeFilterCount =
    (filters.characterIds !== null ? 1 : 0) +
    (filters.regionName ? 1 : 0) +
    (filters.categoryName ? 1 : 0) +
    (filters.minValue ? 1 : 0);

  const hasLive = Boolean(payload && payload.characters.length > 0);
  const characters = payload?.characters ?? [];

  async function addCharacter() {
    if (!user) {
      toast.message("Sign in with Google first, then authorize each EVE character.");
      return;
    }
    try {
      const { url } = await startEveLogin({ data: { origin: EVE_DESK_ORIGIN } });
      const popup = openEveSsoPopup(url);
      if (!popup) {
        window.location.href = url;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start EVE login");
      setSetupOpen(true);
    }
  }

  const loading = Boolean(user) && hangarQuery.isLoading && !payload;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-4 py-3">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-3 rounded-sm text-left outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring/70"
            aria-label={APP_NAME}
          >
            <MgMark className="size-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold tracking-tight sm:text-base">{APP_NAME}</h1>
                <Badge variant="outline" className="hidden sm:inline-flex">
                  {APP_PHASE}
                </Badge>
              </div>
              <p className="hidden text-xs text-muted-foreground sm:block">Hangar</p>
            </div>
          </Link>
          <div className="min-w-0 flex-1" />
          <DeskNav current="hangar" />
          <div className="hidden text-right md:block">
            <p className="font-mono text-lg font-medium tabular-nums leading-none text-accent" title={formatIskFull(value)}>
              {formatIsk(value)}
            </p>
            <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">Est. value</p>
          </div>
          <UserSlot />
        </div>
      </header>

      <main className="mx-auto flex max-w-[1400px] flex-col gap-5 px-4 py-5 pb-24 lg:flex-row lg:items-start">
        <aside className="w-full shrink-0 lg:sticky lg:top-20 lg:flex lg:h-[calc(100dvh-5.75rem)] lg:w-72 lg:flex-col">
          <Roster
            characters={characters}
            selected={filters.characterIds}
            onToggle={(id) =>
              setFilters((f) => {
                const allIds = characters.map((c) => c.characterId);
                if (f.characterIds === null) return { ...f, characterIds: [id] };
                if (f.characterIds.includes(id)) {
                  return { ...f, characterIds: f.characterIds.filter((x) => x !== id) };
                }
                const next = [...f.characterIds, id];
                return { ...f, characterIds: next.length === allIds.length ? null : next };
              })
            }
            onSelectAll={() => setFilters((f) => ({ ...f, characterIds: null }))}
            onDeselectAll={() => setFilters((f) => ({ ...f, characterIds: [] }))}
            onAdd={() => void addCharacter()}
            onSync={(id) => syncOne.mutate(id)}
            onUnlink={(id) => unlink.mutate(id)}
            onReorder={(ids) => reorder.mutate(ids)}
            syncing={syncOne.isPending || syncAll.isPending}
          />
        </aside>

        <section className="min-w-0 flex-1 space-y-4">
          {loading ? (
            <div className="space-y-3">
              <p className="sr-only">Loading hangar</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
              </div>
              <Skeleton className="h-72 rounded-xl" />
            </div>
          ) : (
            <>
              {!hasLive && (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Stat label="Est. value" value={formatIsk(0)} hint="0 ISK" />
                    <Stat label="Stacks" value="0" />
                    <Stat label="Locations" value="0" />
                    <Stat label="Volume" value={formatM3(0)} />
                  </div>
                  <EmptyHangar
                    onLink={() => void addCharacter()}
                    onSetup={() => setSetupOpen(true)}
                    callback={EVE_CALLBACK_URL}
                  />
                </>
              )}

              {hasLive && (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Stat label="Est. value" value={formatIsk(value)} hint={formatIskFull(value)} />
                    <Stat label="Stacks" value={filtered.length.toLocaleString("en-US")} />
                    <Stat
                      label="Locations"
                      value={new Set(filtered.map((i) => i.station?.locationId)).size.toLocaleString("en-US")}
                    />
                    <Stat label="Volume" value={formatM3(volume)} />
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={filters.query}
                        onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                        placeholder="Search items, stations, systems…"
                        className="pl-9"
                        aria-label="Search assets"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <ViewToggle view={view} onChange={setView} />
                      <Button type="button" variant="outline" onClick={() => setFilterOpen(true)}>
                        <Filter className="size-4" />
                        Filters
                        {activeFilterCount > 0 ? <Badge variant="hull">{activeFilterCount}</Badge> : null}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => syncAll.mutate()}
                        disabled={syncAll.isPending}
                      >
                        <RefreshCw className={cn("size-4", syncAll.isPending && "animate-spin")} />
                        <span className="hidden sm:inline">Sync ESI</span>
                      </Button>
                      <Button type="button" variant="ghost" size="icon" onClick={() => setSetupOpen(true)} aria-label="EVE settings">
                        <Settings2 className="size-4" />
                      </Button>
                    </div>
                  </div>

                  {view === "locations" && <LocationView items={filtered} />}
                  {view === "types" && <TypeView items={filtered} />}
                  {view === "table" && <TableView items={filtered} />}
                </>
              )}
            </>
          )}
        </section>
      </main>

      <SetupPanel
        open={setupOpen}
        onOpenChange={setSetupOpen}
        settings={settingsQuery.data}
        onSaved={() => void settingsQuery.refetch()}
        onAddCharacter={() => void addCharacter()}
      />

      <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription>Narrow the hangar by region, category, or value.</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 overflow-y-auto">
            <Field label="Region">
              <select
                className="h-10 w-full rounded-sm border border-input bg-secondary px-3 text-sm"
                value={filters.regionName ?? ""}
                onChange={(e) => setFilters((f) => ({ ...f, regionName: e.target.value || null }))}
              >
                <option value="">All regions</option>
                {regions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Category">
              <select
                className="h-10 w-full rounded-sm border border-input bg-secondary px-3 text-sm"
                value={filters.categoryName ?? ""}
                onChange={(e) => setFilters((f) => ({ ...f, categoryName: e.target.value || null }))}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Minimum stack value (ISK)">
              <Input
                type="number"
                min={0}
                value={filters.minValue || ""}
                onChange={(e) => setFilters((f) => ({ ...f, minValue: Number(e.target.value) || 0 }))}
              />
            </Field>
            <Button type="button" variant="secondary" onClick={() => setFilters(EMPTY_FILTERS)}>
              <X className="size-4" />
              Clear filters
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Roster({
  characters,
  selected,
  onToggle,
  onSelectAll,
  onDeselectAll,
  onAdd,
  onSync,
  onUnlink,
  onReorder,
  syncing,
}: {
  characters: RosterCharacter[];
  selected: number[] | null;
  onToggle: (id: number) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onAdd: () => void;
  onSync: (id: number) => void;
  onUnlink: (id: number) => void;
  onReorder: (ids: number[]) => void;
  syncing: boolean;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<{ id: number; place: "before" | "after" } | null>(null);
  const dragged = useRef(false);
  const ids = characters.map((c) => c.characterId);
  const canReorder = characters.length > 1;
  const allSelected = selected === null;
  const noneSelected = selected !== null && selected.length === 0;

  function commit(next: number[]) {
    if (next.length !== ids.length || next.every((id, i) => id === ids[i])) return;
    onReorder(next);
  }

  function markOver(e: DragEvent<HTMLLIElement>, id: number) {
    if (!canReorder || dragging == null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const rect = e.currentTarget.getBoundingClientRect();
    const place = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
    setOver((cur) => (cur?.id === id && cur.place === place ? cur : { id, place }));
  }

  return (
    <div className="flex max-h-80 flex-col overflow-hidden rounded-xl border border-border bg-card p-3 lg:h-full lg:max-h-none">
      <div className="mb-3 shrink-0 px-1">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Capsuleers</h2>
            {canReorder ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">Drag a character to reorder</p>
            ) : null}
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={onAdd}>
            <Plus className="size-4" />
            Add
          </Button>
        </div>
        {characters.length > 0 ? (
          <div className="mt-1.5 flex items-center gap-1.5">
            <button
              type="button"
              className="text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-40"
              onClick={onSelectAll}
              disabled={allSelected}
            >
              Select all
            </button>
            <span className="text-[11px] text-border">·</span>
            <button
              type="button"
              className="text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-40"
              onClick={onDeselectAll}
              disabled={noneSelected}
            >
              Deselect all
            </button>
          </div>
        ) : null}
      </div>
      {characters.length === 0 ? (
        <p className="px-1 pb-2 text-sm text-muted-foreground">No characters linked yet.</p>
      ) : (
        <ScrollArea type="always" className="h-full min-h-0 flex-1">
          <ul className="flex flex-col gap-1 pr-3">
            {characters.map((c, index) => {
              const active = selected === null || selected.includes(c.characterId);
              const showBefore = over?.id === c.characterId && over.place === "before" && dragging !== c.characterId;
              const showAfter = over?.id === c.characterId && over.place === "after" && dragging !== c.characterId;
              return (
                <li
                  key={c.characterId}
                  draggable={canReorder}
                  onDragStart={(e) => {
                    if ((e.target as HTMLElement).closest("[data-no-drag]")) {
                      e.preventDefault();
                      return;
                    }
                    dragged.current = true;
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(c.characterId));
                    setDragging(c.characterId);
                  }}
                  onDragOver={(e) => markOver(e, c.characterId)}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragging != null && over) {
                      commit(insertCharacterIdRelative(ids, dragging, over.id, over.place));
                    }
                    setDragging(null);
                    setOver(null);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                    window.setTimeout(() => {
                      dragged.current = false;
                    }, 0);
                  }}
                  className={cn("rounded-lg", dragging === c.characterId && "opacity-40")}
                >
                  {showBefore ? <div className="mb-1 h-0.5 rounded-full bg-accent" /> : null}
                  <div className="flex items-start gap-0.5">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (dragged.current) return;
                          onToggle(c.characterId);
                        }}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                          canReorder && "cursor-grab active:cursor-grabbing",
                          active ? "border-accent/40 bg-secondary" : "border-transparent bg-transparent opacity-60",
                        )}
                      >
                        <CharacterAvatar characterId={c.characterId} name={c.name} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{c.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{c.corporationName ?? "Independent"}</p>
                          <p className="font-mono text-xs tabular-nums text-accent">{formatIsk(c.estValue)}</p>
                        </div>
                      </button>
                      <div data-no-drag className="mt-1 flex justify-end gap-1 px-1">
                        <button
                          type="button"
                          className="text-[11px] text-muted-foreground hover:text-foreground"
                          onClick={() => onSync(c.characterId)}
                          disabled={syncing}
                        >
                          Sync
                        </button>
                        <span className="text-[11px] text-border">·</span>
                        <button
                          type="button"
                          className="text-[11px] text-muted-foreground hover:text-destructive"
                          onClick={() => onUnlink(c.characterId)}
                        >
                          Remove
                        </button>
                        <span className="ml-auto text-[11px] text-muted-foreground">{relativeTime(c.lastSyncAt)}</span>
                      </div>
                      {c.syncError && <p className="px-3 text-[11px] text-destructive">{c.syncError}</p>}
                    </div>
                    {canReorder ? (
                      <div data-no-drag className="mt-1 flex shrink-0 flex-col">
                        <button
                          type="button"
                          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          aria-label={`Move ${c.name} up`}
                          disabled={index === 0}
                          onClick={() => commit(moveCharacterId(ids, c.characterId, -1))}
                        >
                          <ChevronUp className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          aria-label={`Move ${c.name} down`}
                          disabled={index === characters.length - 1}
                          onClick={() => commit(moveCharacterId(ids, c.characterId, 1))}
                        >
                          <ChevronDown className="size-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                  {showAfter ? <div className="mt-1 h-0.5 rounded-full bg-accent" /> : null}
                </li>
              );
            })}
          </ul>
        </ScrollArea>
      )}
    </div>
  );
}

function EmptyHangar({
  onLink,
  onSetup,
  callback,
}: {
  onLink: () => void;
  onSetup: () => void;
  callback: string;
}) {
  const [copied, setCopied] = useState(false);

  function copyCallback() {
    if (!callback) return;
    void navigator.clipboard.writeText(callback);
    setCopied(true);
    toast.success("Callback copied — one line, paste over the old one in the EVE app");
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-xl border border-border bg-card px-6 py-12 text-center sm:px-12">
      <h2 className="text-2xl font-semibold tracking-tight">No assets yet</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Link an EVE character. CCP must have this exact callback on MG's Eve Online Tool — one line, no trailing slash.
      </p>
      {callback ? (
        <div className="mx-auto mt-5 flex max-w-xl gap-2">
          <Input readOnly value={callback} className="font-mono text-xs" aria-label="EVE callback URL" />
          <Button type="button" variant="outline" size="icon" onClick={copyCallback} aria-label="Copy callback URL">
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          </Button>
        </div>
      ) : null}
      <div className="mt-6 flex flex-col items-center gap-3">
        <Button type="button" onClick={onLink}>
          Link EVE character
        </Button>
        <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={onSetup}>
          Developer callback & credentials
        </button>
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
        <p className="mt-2 text-sm text-muted-foreground">Sign in with Google to open the hangar and link EVE characters.</p>
        <div className="mt-8 space-y-2">
          {authEnabled ? (
            GROK_PROVIDERS.map((p) => (
              <Button
                key={p.providerId}
                type="button"
                className="w-full"
                onClick={() => signIn(p.providerId, { callbackURL: "/" })}
              >
                Continue with {p.label}
              </Button>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">Sign-in is disabled.</p>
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
        <p className="mt-2 text-sm text-muted-foreground">Loading hangar…</p>
      </div>
    </main>
  );
}

function ViewToggle({ view, onChange }: { view: HangarView; onChange: (v: HangarView) => void }) {
  const opts: Array<{ id: HangarView; label: string; icon: typeof MapPinned }> = [
    { id: "locations", label: "Stations", icon: MapPinned },
    { id: "types", label: "Types", icon: LayoutGrid },
    { id: "table", label: "Table", icon: Table2 },
  ];
  return (
    <div className="inline-flex rounded-sm border border-border bg-secondary p-0.5">
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-sm px-3 text-xs font-medium",
            view === o.id ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <o.icon className="size-3.5" />
          <span className="hidden sm:inline">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-lg tabular-nums leading-none" title={hint}>
        {value}
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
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
