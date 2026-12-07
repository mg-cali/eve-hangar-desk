import { ChevronDown, MapPin } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ItemIcon } from "@/components/hangar/item-icon";
import { flagLabel, formatIsk, formatIskFull, formatM3, formatQty, formatSecurity, securityTone } from "@/lib/eve/format";
import {
  childrenOf,
  groupByLocation,
  isContainer,
  type EnrichedItem,
  type RegionGroup,
  type StationGroup,
} from "@/lib/eve/hangar-model";
import { cn } from "@/lib/utils";

function regionKey(name: string) {
  return `region:${name}`;
}

function stationKey(locationId: string) {
  return `station:${locationId}`;
}

function allLocationKeys(regions: RegionGroup[]): string[] {
  const keys: string[] = [];
  for (const region of regions) {
    keys.push(regionKey(region.regionName));
    for (const sys of region.systems) {
      for (const st of sys.stations) {
        keys.push(stationKey(st.location.locationId));
      }
    }
  }
  return keys;
}

export function LocationView({ items }: { items: EnrichedItem[] }) {
  const regions = useMemo(() => groupByLocation(items), [items]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  function isOpen(key: string) {
    return !collapsed.has(key);
  }

  function toggle(key: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function expandAll() {
    setCollapsed(new Set());
  }

  function collapseAll() {
    setCollapsed(new Set(allLocationKeys(regions)));
  }

  if (!regions.length) {
    return <EmptyBlock />;
  }

  const keys = allLocationKeys(regions);
  const allExpanded = collapsed.size === 0;
  const allCollapsed = keys.length > 0 && keys.every((k) => collapsed.has(k));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-1.5 px-1">
        <button
          type="button"
          className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
          onClick={expandAll}
          disabled={allExpanded}
        >
          Expand all
        </button>
        <span className="text-xs text-border">·</span>
        <button
          type="button"
          className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
          onClick={collapseAll}
          disabled={allCollapsed}
        >
          Collapse all
        </button>
      </div>
      {regions.map((region) => (
        <RegionBlock
          key={region.regionName}
          region={region}
          all={items}
          open={isOpen(regionKey(region.regionName))}
          onToggle={() => toggle(regionKey(region.regionName))}
          stationOpen={(id) => isOpen(stationKey(id))}
          onToggleStation={(id) => toggle(stationKey(id))}
        />
      ))}
    </div>
  );
}

function RegionBlock({
  region,
  all,
  open,
  onToggle,
  stationOpen,
  onToggleStation,
}: {
  region: RegionGroup;
  all: EnrichedItem[];
  open: boolean;
  onToggle: () => void;
  stationOpen: (locationId: string) => boolean;
  onToggleStation: (locationId: string) => void;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !open && "-rotate-90")} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold tracking-tight">{region.regionName}</h2>
          <p className="text-xs text-muted-foreground">
            {region.systems.length} system{region.systems.length === 1 ? "" : "s"} · {region.itemCount} stacks
          </p>
        </div>
        <span className="font-mono text-sm tabular-nums text-accent" title={formatIskFull(region.totalValue)}>
          {formatIsk(region.totalValue)}
        </span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-border px-3 py-3">
          {region.systems.map((sys) => (
            <div key={`${sys.regionName}-${sys.systemName}`} className="rounded-lg bg-secondary/60 p-3">
              <div className="mb-2 flex items-center gap-2">
                <SecDot sec={sys.security} />
                <h3 className="text-sm font-medium">{sys.systemName}</h3>
                {sys.security != null && <SecurityBadge sec={sys.security} />}
                <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
                  {formatIsk(sys.totalValue)}
                </span>
              </div>
              <div className="space-y-2">
                {sys.stations.map((st) => (
                  <StationCard
                    key={st.location.locationId}
                    station={st}
                    all={all}
                    open={stationOpen(st.location.locationId)}
                    onToggle={() => onToggleStation(st.location.locationId)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function StationCard({
  station,
  all,
  open,
  onToggle,
}: {
  station: StationGroup;
  all: EnrichedItem[];
  open: boolean;
  onToggle: () => void;
}) {
  const roots = station.items.filter((i) => i.locationType !== "item" || i.station?.locationId === i.locationId);
  const shown = roots.length ? roots : station.items;
  return (
    <div className="rounded-md border border-border bg-card">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start gap-3 px-3 py-2.5 text-left"
      >
        <MapPin className="mt-0.5 size-4 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{station.location.name}</p>
          <p className="text-xs text-muted-foreground">
            {station.stackCount} stacks · {formatM3(station.totalVolume)}
          </p>
        </div>
        <span className="font-mono text-sm tabular-nums" title={formatIskFull(station.totalValue)}>
          {formatIsk(station.totalValue)}
        </span>
      </button>
      {open && (
        <ul className="divide-y divide-border border-t border-border">
          {shown.slice(0, 80).map((item) => (
            <AssetRow key={item.itemId} item={item} all={all} depth={0} />
          ))}
          {shown.length > 80 && (
            <li className="px-3 py-2 text-xs text-muted-foreground">+{shown.length - 80} more stacks in this hangar</li>
          )}
        </ul>
      )}
    </div>
  );
}

function AssetRow({ item, all, depth }: { item: EnrichedItem; all: EnrichedItem[]; depth: number }) {
  const kids = childrenOf(all, item.itemId);
  const [open, setOpen] = useState(depth < 1 && kids.length > 0 && kids.length < 12);
  const container = isContainer(item, all);
  return (
    <li>
      <div
        className="flex items-center gap-3 px-3 py-2"
        style={{ paddingLeft: 12 + depth * 16 }}
      >
        {container ? (
          <button
            type="button"
            className="text-muted-foreground"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Collapse container" : "Expand container"}
          >
            <ChevronDown className={cn("size-3.5 transition-transform", !open && "-rotate-90")} />
          </button>
        ) : (
          <span className="w-3.5" />
        )}
        <ItemIcon typeId={item.typeId} name={item.type?.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">
            {item.type?.name ?? `Type ${item.typeId}`}
            {item.isBlueprintCopy ? <span className="ml-1 text-xs text-muted-foreground">BPC</span> : null}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {item.characterName} · {flagLabel(item.locationFlag)}
            {item.parent ? ` · in ${all.find((x) => x.itemId === item.parent?.itemId)?.type?.name ?? "container"}` : ""}
          </p>
        </div>
        <span className="hidden font-mono text-xs tabular-nums text-muted-foreground sm:inline">{formatQty(item.quantity)}</span>
        <span className="w-20 text-right font-mono text-xs tabular-nums" title={formatIskFull(item.totalValue)}>
          {formatIsk(item.totalValue)}
        </span>
      </div>
      {open && kids.length > 0 && (
        <ul>
          {kids.map((child) => (
            <AssetRow key={child.itemId} item={child} all={all} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

function SecurityBadge({ sec }: { sec: number }) {
  const tone = securityTone(sec);
  const variant = tone === "high" || tone === "low" || tone === "null" ? tone : "outline";
  return <Badge variant={variant}>{formatSecurity(sec)}</Badge>;
}

function SecDot({ sec }: { sec: number | null }) {
  const tone = securityTone(sec);
  const color =
    tone === "high" ? "bg-sec-high" : tone === "low" ? "bg-sec-low" : tone === "null" ? "bg-sec-null" : "bg-muted-foreground";
  return <span className={cn("size-2 shrink-0 rounded-full", color)} />;
}

function EmptyBlock() {
  return (
    <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center">
      <p className="text-sm font-medium">Nothing in this view</p>
      <p className="mt-1 text-sm text-muted-foreground">Widen the search or clear a filter.</p>
    </div>
  );
}
