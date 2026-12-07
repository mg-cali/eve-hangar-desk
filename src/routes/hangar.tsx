import { createFileRoute } from "@tanstack/react-router";
import { HangarApp } from "@/components/hangar/hangar-app";

type HangarSearch = {
  character?: number;
};

export const Route = createFileRoute("/hangar")({
  validateSearch: (search: Record<string, unknown>): HangarSearch => {
    const raw = search.character;
    const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
    return { character: Number.isFinite(n) ? n : undefined };
  },
  component: HangarPage,
});

function HangarPage() {
  return <HangarApp />;
}
