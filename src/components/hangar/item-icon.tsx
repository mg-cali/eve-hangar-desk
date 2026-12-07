import { Box } from "lucide-react";
import { useState } from "react";
import { typeIconUrl } from "@/lib/eve/constants";
import { cn } from "@/lib/utils";

export function ItemIcon({ typeId, name, size = 32, className }: { typeId: number; name?: string; size?: 32 | 64; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !typeId) {
    return (
      <span
        className={cn(
          "grid shrink-0 place-items-center rounded-sm bg-secondary text-muted-foreground",
          className,
        )}
        style={{ width: size, height: size }}
      >
        <Box className="size-3.5" />
      </span>
    );
  }
  return (
    <img
      src={typeIconUrl(typeId, size <= 32 ? 32 : 64)}
      alt={name ?? ""}
      width={size}
      height={size}
      className={cn("shrink-0 rounded-sm bg-secondary object-contain", className)}
      onError={() => setFailed(true)}
    />
  );
}

export function CharacterAvatar({
  characterId,
  name,
  isSample,
  size = 40,
}: {
  characterId: number;
  name: string;
  isSample?: boolean;
  size?: number;
}) {
  const [failed, setFailed] = useState(Boolean(isSample) || characterId < 100);
  if (failed) {
    return (
      <span
        className="grid shrink-0 place-items-center rounded-full bg-secondary text-xs font-medium text-accent"
        style={{ width: size, height: size }}
      >
        {name.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={`https://images.evetech.net/characters/${characterId}/portrait?size=128`}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-full object-cover"
      onError={() => setFailed(true)}
    />
  );
}
