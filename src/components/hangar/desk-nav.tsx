import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

type DeskId = "command" | "hangar" | "jita" | "industry";

const ITEMS: { id: DeskId; to: "/" | "/hangar" | "/jita" | "/industry"; label: string }[] = [
  { id: "command", to: "/", label: "Command" },
  { id: "hangar", to: "/hangar", label: "Hangar" },
  { id: "jita", to: "/jita", label: "Jita" },
  { id: "industry", to: "/industry", label: "Industry" },
];

export function DeskNav({ current }: { current: DeskId }) {
  return (
    <nav className="hidden items-center gap-4 sm:flex">
      {ITEMS.map((item) => (
        <Link
          key={item.id}
          to={item.to}
          className={cn(
            "text-sm transition-colors",
            current === item.id ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
