import { createFileRoute } from "@tanstack/react-router";
import { CommandApp } from "@/components/hangar/command-deck";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <CommandApp />;
}
