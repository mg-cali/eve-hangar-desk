import { cn } from "@/lib/utils";

export function MgMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={cn("text-accent", className)}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M24 2.4 43.2 13.6v20.8L24 45.6 4.8 34.4V13.6L24 2.4zm0 4.8L9.6 15.4v17.2L24 41.2l14.4-8.6V15.4L24 7.2z"
      />
      <path
        fill="currentColor"
        d="M15.2 30.8V17.6l8.8 7.2 8.8-7.2v13.2h-3.2v-7.1L24 28.4l-5.6-4.7v7.1h-3.2z"
      />
    </svg>
  );
}
