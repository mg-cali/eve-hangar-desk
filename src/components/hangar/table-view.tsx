import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { ItemIcon } from "@/components/hangar/item-icon";
import { Button } from "@/components/ui/button";
import { flagLabel, formatIsk, formatIskFull, formatM3, formatQty } from "@/lib/eve/format";
import type { EnrichedItem } from "@/lib/eve/hangar-model";
import { cn } from "@/lib/utils";

type Col = "name" | "qty" | "location" | "character" | "value" | "volume";

export function TableView({ items }: { items: EnrichedItem[] }) {
  const [sort, setSort] = useState<{ col: Col; dir: "asc" | "desc" }>({ col: "value", dir: "desc" });
  const [page, setPage] = useState(0);
  const pageSize = 80;

  const sorted = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      const dir = sort.dir === "asc" ? 1 : -1;
      switch (sort.col) {
        case "name":
          return dir * (a.type?.name ?? "").localeCompare(b.type?.name ?? "");
        case "qty":
          return dir * (a.quantity - b.quantity);
        case "location":
          return dir * (a.station?.name ?? "").localeCompare(b.station?.name ?? "");
        case "character":
          return dir * a.characterName.localeCompare(b.characterName);
        case "volume":
          return dir * (a.volume - b.volume);
        default:
          return dir * (a.totalValue - b.totalValue);
      }
    });
    return copy;
  }, [items, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const slice = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  function toggle(col: Col) {
    setPage(0);
    setSort((s) => (s.col === col ? { col, dir: s.dir === "asc" ? "desc" : "asc" } : { col, dir: col === "name" ? "asc" : "desc" }));
  }

  if (!items.length) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center">
        <p className="text-sm font-medium">Nothing in this view</p>
        <p className="mt-1 text-sm text-muted-foreground">Widen the search or clear a filter.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <Th onClick={() => toggle("name")} active={sort.col === "name"} dir={sort.dir} className="pl-4">
                Item
              </Th>
              <Th onClick={() => toggle("qty")} active={sort.col === "qty"} dir={sort.dir} className="text-right">
                Qty
              </Th>
              <Th onClick={() => toggle("location")} active={sort.col === "location"} dir={sort.dir}>
                Location
              </Th>
              <Th onClick={() => toggle("character")} active={sort.col === "character"} dir={sort.dir}>
                Pilot
              </Th>
              <Th onClick={() => toggle("volume")} active={sort.col === "volume"} dir={sort.dir} className="text-right">
                Volume
              </Th>
              <Th onClick={() => toggle("value")} active={sort.col === "value"} dir={sort.dir} className="pr-4 text-right">
                Est. value
              </Th>
            </tr>
          </thead>
          <tbody>
            {slice.map((item) => (
              <tr key={item.itemId} className="border-b border-border last:border-0 hover:bg-secondary/40">
                <td className="px-4 py-2">
                  <div className="flex items-center gap-3">
                    <ItemIcon typeId={item.typeId} name={item.type?.name} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.type?.name ?? `Type ${item.typeId}`}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.type?.groupName ?? "Unknown"} · {flagLabel(item.locationFlag)}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{formatQty(item.quantity)}</td>
                <td className="px-3 py-2">
                  <p className="truncate">{item.station?.name ?? "Unknown"}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.station?.systemName}
                    {item.station?.regionName ? ` · ${item.station.regionName}` : ""}
                  </p>
                </td>
                <td className="px-3 py-2 truncate">{item.characterName}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">{formatM3(item.volume)}</td>
                <td className="px-4 py-2 text-right font-mono tabular-nums" title={formatIskFull(item.totalValue)}>
                  {formatIsk(item.totalValue)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2 text-xs text-muted-foreground">
        <span>
          {safePage * pageSize + 1}–{Math.min(sorted.length, (safePage + 1) * pageSize)} of {sorted.length}
        </span>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
            Prev
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage >= pages - 1}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

function Th({
  children,
  onClick,
  active,
  dir,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  active: boolean;
  dir: "asc" | "desc";
  className?: string;
}) {
  return (
    <th className={cn("px-3 py-2 font-medium", className)}>
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1 hover:text-foreground">
        {children}
        {active ? dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : null}
      </button>
    </th>
  );
}
