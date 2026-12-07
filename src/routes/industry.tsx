import { createFileRoute } from "@tanstack/react-router";
import { IndustryApp } from "@/components/hangar/industry-desk";

type IndustrySearch = { type?: number };

export const Route = createFileRoute("/industry")({
  validateSearch: (search: Record<string, unknown>): IndustrySearch => {
    const raw = search.type;
    const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
    return { type: Number.isFinite(n) ? n : undefined };
  },
  component: IndustryPage,
});

function IndustryPage() {
  return <IndustryApp />;
}
