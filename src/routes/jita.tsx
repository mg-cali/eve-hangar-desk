import { createFileRoute } from "@tanstack/react-router";
import { JitaApp } from "@/components/hangar/jita-desk";

type JitaSearch = { type?: number };

export const Route = createFileRoute("/jita")({
  validateSearch: (search: Record<string, unknown>): JitaSearch => {
    const raw = search.type;
    const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
    return { type: Number.isFinite(n) ? n : undefined };
  },
  component: JitaPage,
});

function JitaPage() {
  return <JitaApp />;
}
