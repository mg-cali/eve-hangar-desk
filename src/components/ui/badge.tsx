import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-wide",
  {
    variants: {
      variant: {
        default: "border-transparent bg-secondary text-foreground",
        hull: "border-transparent bg-accent/15 text-accent",
        outline: "border-border text-muted-foreground",
        high: "border-transparent bg-sec-high/15 text-sec-high",
        low: "border-transparent bg-sec-low/15 text-sec-low",
        null: "border-transparent bg-sec-null/15 text-sec-null",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: HTMLAttributes<HTMLDivElement> & VariantProps<typeof badgeVariants>) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
