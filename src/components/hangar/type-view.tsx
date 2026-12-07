import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { ItemIcon } from "@/components/hangar/item-icon";
import { formatIsk, formatIskFull, formatM3, formatQty } from "@/lib/eve/format";
import { groupByType, type CategoryBucket, type EnrichedItem, type TypeStack } from "@/lib/eve/hangar-model";
import { cn } from "@/lib/utils";

export function TypeView({ items }: { items: EnrichedItem[] }) {
  const cats = useMemo(() => groupByType(items), [items]);
  if (!cats.length) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center">
        <p className="text-sm font-medium">Nothing in this view</p>
        <p className="mt-1 text-sm text-muted-foreground">Widen the search or clear a filter.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {cats.map((cat) => (
        <CategoryBlock key={cat.categoryName} cat={cat} />
      ))}
    </div>
  );
}

function CategoryBlock({ cat }: { cat: CategoryBucket }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !open && "-rotate-90")} />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold tracking-tight">{cat.categoryName}</h2>
          <p className="text-xs text-muted-foreground">
            {cat.groups.length} group{cat.groups.length === 1 ? "" : "s"}
          </p>
        </div>
        <span className="font-mono text-sm tabular-nums text-accent" title={formatIskFull(cat.totalValue)}>
          {formatIsk(cat.totalValue)}
        </span>
      </button>
      {open && (
        <div className="divide-y divide-border border-t border-border">
          {cat.groups.map((g) => (
            <div key={g.groupName} className="px-2 py-2">
              <div className="flex items-center justify-between px-2 py-1">
                <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{g.groupName}</h3>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{formatIsk(g.totalValue)}</span>
              </div>
              <ul>
                {g.types.map((stack) => (
                  <TypeRow key={stack.type.typeId} stack={stack} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function TypeRow({ stack }: { stack: TypeStack }) {
  return (
    <li className="flex items-center gap-3 rounded-md px-2 py-2">
      <ItemIcon typeId={stack.type.typeId} name={stack.type.name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{stack.type.name}</p>
        <p className="text-xs text-muted-foreground">
          {formatQty(stack.quantity)} · {stack.locations} location{stack.locations === 1 ? "" : "s"} · {formatM3(stack.totalVolume)}
        </p>
      </div>
      <span className="font-mono text-sm tabular-nums" title={formatIskFull(stack.totalValue)}>
        {formatIsk(stack.totalValue)}
      </span>
    </li>
  );
}

export type { EnrichedItem };
