import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { GraduationCap, MapPin, Plus, RefreshCw, Settings2, Ship } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { GROK_PROVIDERS, authEnabled, signIn } from "@/lib/auth/client";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { MgMark } from "@/components/mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CharacterAvatar, ItemIcon } from "@/components/hangar/item-icon";
import { DeskNav } from "@/components/hangar/desk-nav";
import { SetupPanel } from "@/components/hangar/setup-panel";
import { APP_NAME, APP_PHASE, EVE_DESK_ORIGIN, EVE_SCOPES } from "@/lib/eve/constants";
import {
  commandTotals,
  grantedScopeCount,
  hasCommandScopes,
  sortCharactersBySp,
  syncHealth,
  trainingLabel,
} from "@/lib/eve/command-model";
import { formatEta, formatIsk, formatIskFull, formatSecurity, formatSp, relativeTime, securityTone } from "@/lib/eve/format";
import { getEveSettings, getHangar, startEveLogin, syncAllCharacters } from "@/lib/eve/functions";
import { openEveSsoPopup } from "@/lib/eve/sso-popup";
import type { HangarPayload, RosterCharacter } from "@/lib/eve/types";
import { cn } from "@/lib/utils";

export function CommandApp() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <BootScreen />;
  if (!user) return <GoogleGate />;
  return <CommandDeck />;
}

function CommandDeck() {
  const queryClient = useQueryClient();
  const { user, isPending } = useCurrentUserState();
  const [setupOpen, setSetupOpen] = useState(false);
  const [chaining, setChaining] = useState(false);
  const chainingRef = useRef(false);

  useEffect(() => {
    async function onMsg(ev: MessageEvent) {
      if (ev.origin !== window.location.origin) return;
      if (!ev.data || ev.data.type !== "eve-sso") return;
      if (!ev.data.ok) {
        chainingRef.current = false;
        setChaining(false);
        toast.error(typeof ev.data.error === "string" ? ev.data.error : "EVE login failed");
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ["hangar"] });
      const hangar = await queryClient.fetchQuery({ queryKey: ["hangar"], queryFn: () => getHangar() });
      const remaining = hangar.characters.filter((c) => !hasCommandScopes(c.scopes)).length;
      const src = ev.source as Window | null;

      if (chainingRef.current && remaining > 0) {
        toast.success(`Linked. ${remaining} still need a new token — pick the next character.`);
        try {
          const { url } = await startEveLogin({ data: { origin: EVE_DESK_ORIGIN } });
          src?.postMessage({ type: "eve-sso-next", url }, window.location.origin);
        } catch (err) {
          chainingRef.current = false;
          setChaining(false);
          src?.postMessage({ type: "eve-sso-done" }, window.location.origin);
          toast.error(err instanceof Error ? err.message : "Could not continue EVE login");
        }
        return;
      }

      chainingRef.current = false;
      setChaining(false);
      src?.postMessage({ type: "eve-sso-done" }, window.location.origin);
      toast.success(remaining === 0 && hangar.characters.length ? "All characters have command scopes" : "Character linked");
    }
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [queryClient]);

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
  const characters = useMemo(
    () => sortCharactersBySp(payload?.characters ?? []),
    [payload?.characters],
  );
  const totals = useMemo(() => commandTotals(characters), [characters]);
  const health = useMemo(() => syncHealth(characters), [characters]);

  const syncAll = useMutation({
    mutationFn: () => syncAllCharacters(),
    onSuccess: (res) => {
      const failed = res.results.filter((r) => !r.ok);
      if (failed.length) toast.error(`${failed.length} character${failed.length === 1 ? "" : "s"} failed to sync`);
      else toast.success("Capsuleers synced from ESI");
      void queryClient.invalidateQueries({ queryKey: ["hangar"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Sync failed"),
  });

  async function addCharacter() {
    chainingRef.current = false;
    setChaining(false);
    try {
      const { url } = await startEveLogin({ data: { origin: EVE_DESK_ORIGIN } });
      const popup = openEveSsoPopup(url);
      if (!popup) window.location.href = url;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start EVE login");
      setSetupOpen(true);
    }
  }

  async function relinkRemaining() {
    chainingRef.current = true;
    setChaining(true);
    try {
      const { url } = await startEveLogin({ data: { origin: EVE_DESK_ORIGIN } });
      const popup = openEveSsoPopup(url);
      if (!popup) {
        chainingRef.current = false;
        setChaining(false);
        window.location.href = url;
        return;
      }
      toast.message("Stay in the popup. Authorize one character, then the next login loads automatically.");
    } catch (err) {
      chainingRef.current = false;
      setChaining(false);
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
          >
            <MgMark className="size-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold tracking-tight sm:text-base">{APP_NAME}</h1>
                <Badge variant="outline" className="hidden sm:inline-flex">
                  {APP_PHASE}
                </Badge>
              </div>
              <p className="hidden text-xs text-muted-foreground sm:block">Capsuleer command</p>
            </div>
          </Link>
          <div className="min-w-0 flex-1" />
          <DeskNav current="command" />
          <Button type="button" variant="outline" size="sm" onClick={() => void addCharacter()}>
            <Plus className="size-4" />
            <span className="hidden sm:inline">Add</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => syncAll.mutate()}
            disabled={syncAll.isPending || characters.length === 0}
          >
            <RefreshCw className={cn("size-4", syncAll.isPending && "animate-spin")} />
            <span className="hidden sm:inline">Sync ESI</span>
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => setSetupOpen(true)} aria-label="EVE settings">
            <Settings2 className="size-4" />
          </Button>
          <UserSlot />
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 pb-24">
        {loading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Skeleton className="h-56 rounded-xl" />
              <Skeleton className="h-56 rounded-xl" />
              <Skeleton className="h-56 rounded-xl" />
            </div>
          </div>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat
                label="Net worth"
                value={formatIsk(totals.netWorth)}
                hint={formatIskFull(totals.netWorth)}
                emphasis
              />
              <Stat label="Wallet" value={formatIsk(totals.wallet)} hint={formatIskFull(totals.wallet)} />
              <Stat label="Hangar" value={formatIsk(totals.assets)} hint={formatIskFull(totals.assets)} />
              <SyncHealthCard health={health} />
            </section>

            {health.needsRelink > 0 ? (
              <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">Re-link once for the desk scopes</p>
                  <p className="mt-1 text-muted-foreground">
                    {health.needsRelink} capsuleer{health.needsRelink === 1 ? "" : "s"} still on a partial token. This
                    grant asks CCP for the {EVE_SCOPES.length} scopes this desk uses — wallet, hangar, location, ship,
                    skills, and the Jita window. One click starts the chain; pick the next alt in the same popup.
                  </p>
                </div>
                <Button type="button" onClick={() => void relinkRemaining()} disabled={chaining}>
                  {chaining ? "Waiting on CCP…" : `Re-link remaining (${health.needsRelink})`}
                </Button>
              </div>
            ) : null}

            {characters.length === 0 ? (
              <EmptyCommand onLink={() => void addCharacter()} onSetup={() => setSetupOpen(true)} />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {characters.map((c) => (
                  <li key={c.characterId}>
                    <CharacterCard character={c} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>

      <SetupPanel
        open={setupOpen}
        onOpenChange={setSetupOpen}
        settings={settingsQuery.data}
        onSaved={() => void settingsQuery.refetch()}
        onAddCharacter={() => void addCharacter()}
      />
    </div>
  );
}

function CharacterCard({ character: c }: { character: RosterCharacter }) {
  const needsRelink = !hasCommandScopes(c.scopes);
  const net = (c.walletIsk ?? 0) + (c.estValue ?? 0);
  const train = trainingLabel(c);
  const eta = formatEta(c.trainingEndAt);
  const loc = c.locationName || c.locationSystemName;
  const ship = c.shipName && c.shipName !== c.shipTypeName ? c.shipName : c.shipTypeName;

  return (
    <Link
      to="/hangar"
      search={{ character: c.characterId }}
      className="group block rounded-xl border border-border bg-card p-4 transition-colors hover:border-accent/40"
    >
      <div className="flex gap-3">
        <div className="relative shrink-0">
          <CharacterAvatar characterId={c.characterId} name={c.name} size={72} />
          <span
            className={cn(
              "absolute bottom-0.5 right-0.5 size-3 rounded-full ring-2 ring-card",
              c.isOnline ? "bg-sec-high" : "bg-muted-foreground",
            )}
            title={c.isOnline ? "Online" : "Offline"}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold tracking-tight">{c.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {c.corporationName ?? "Independent"}
                {c.allianceName ? ` · ${c.allianceName}` : ""}
                {" · "}
                {grantedScopeCount(c.scopes)}/{EVE_SCOPES.length} ESI scopes
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm tabular-nums text-accent">{formatSp(c.totalSp)}</p>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">SP</p>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs tabular-nums text-muted-foreground">
            <span title={formatIskFull(c.walletIsk ?? 0)}>Wallet {formatIsk(c.walletIsk)}</span>
            <span title={formatIskFull(c.estValue)}>Hangar {formatIsk(c.estValue)}</span>
            <span className="text-foreground" title={formatIskFull(net)}>
              {formatIsk(net)}
            </span>
          </div>
        </div>
      </div>

      <dl className="mt-4 space-y-2 text-sm">
        <Row icon={MapPin} label="Location">
          {loc ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <SecDot sec={c.locationSecurity} />
              <span className="truncate">{loc}</span>
              {c.locationSecurity != null ? (
                <span className={cn("font-mono text-xs tabular-nums", secClass(c.locationSecurity))}>
                  {formatSecurity(c.locationSecurity)}
                </span>
              ) : null}
              {c.isOnline === false ? (
                <span className="text-[11px] text-muted-foreground">last known</span>
              ) : null}
            </span>
          ) : (
            <span className="text-muted-foreground">{needsRelink ? "Re-link to see" : "Unknown"}</span>
          )}
        </Row>
        <Row icon={Ship} label="Ship">
          {c.shipTypeId ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <ItemIcon typeId={c.shipTypeId} name={c.shipTypeName ?? undefined} size={32} />
              <span className="truncate">{ship}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">{needsRelink ? "Re-link to see" : "Unknown"}</span>
          )}
        </Row>
        <Row icon={GraduationCap} label="Training">
          {train === "Idle" ? (
            <span className="text-muted-foreground">Idle</span>
          ) : (
            <span className="inline-flex min-w-0 items-center gap-2">
              <span className="truncate">{train}</span>
              {eta ? <span className="shrink-0 font-mono text-xs tabular-nums text-accent">{eta}</span> : null}
            </span>
          )}
        </Row>
      </dl>

      <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{c.isOnline ? "Online" : "Offline"}</span>
        <span>{c.syncError ? <span className="text-destructive">Sync failed</span> : relativeTime(c.lastSyncAt)}</span>
      </div>
    </Link>
  );
}

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof MapPin;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className="min-w-0 text-foreground">{children}</div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  emphasis,
}: {
  label: string;
  value: string;
  hint?: string;
  emphasis?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p
        className={cn("mt-1 font-mono text-lg tabular-nums leading-none", emphasis && "text-accent")}
        title={hint}
      >
        {value}
      </p>
    </div>
  );
}

function SyncHealthCard({
  health,
}: {
  health: { healthy: number; stale: number; failed: number; needsRelink: number; total: number };
}) {
  const ok = health.total === 0 ? 0 : health.healthy;
  const label =
    health.total === 0
      ? "No capsuleers"
      : health.failed
        ? `${health.failed} failed`
        : health.stale
          ? `${health.stale} stale`
          : `${ok}/${health.total} healthy`;
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Sync health</p>
      <p className="mt-1 font-mono text-lg tabular-nums leading-none">{label}</p>
      {health.total > 0 ? (
        <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-secondary">
          {health.healthy ? (
            <span className="bg-sec-high" style={{ width: `${(health.healthy / health.total) * 100}%` }} />
          ) : null}
          {health.stale ? (
            <span className="bg-sec-low" style={{ width: `${(health.stale / health.total) * 100}%` }} />
          ) : null}
          {health.failed ? (
            <span className="bg-sec-null" style={{ width: `${(health.failed / health.total) * 100}%` }} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function SecDot({ sec }: { sec: number | null }) {
  const tone = securityTone(sec);
  const color =
    tone === "high" ? "bg-sec-high" : tone === "low" ? "bg-sec-low" : tone === "null" ? "bg-sec-null" : "bg-muted-foreground";
  return <span className={cn("size-2 shrink-0 rounded-full", color)} />;
}

function secClass(sec: number) {
  const tone = securityTone(sec);
  if (tone === "high") return "text-sec-high";
  if (tone === "low") return "text-sec-low";
  if (tone === "null") return "text-sec-null";
  return "text-muted-foreground";
}

function EmptyCommand({ onLink, onSetup }: { onLink: () => void; onSetup: () => void }) {
  return (
    <div className="rounded-xl border border-border bg-card px-6 py-16 text-center">
      <h2 className="text-2xl font-semibold tracking-tight">No capsuleers yet</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Link an EVE character to open the command deck — wallet, hangar, location, and training on one card.
      </p>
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
        <p className="mt-2 text-sm text-muted-foreground">Sign in to open capsuleer command and link EVE characters.</p>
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
        <p className="mt-2 text-sm text-muted-foreground">Loading command…</p>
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
