export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return "—";
  const pct = value * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(digits)}%`;
}

export function formatPctAbs(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatIsk(value: number | null | undefined, digits = 2): string {
  if (value == null || Number.isNaN(value)) return "—";
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000_000) return `${sign}${trimNum(abs / 1_000_000_000_000, digits)}T`;
  if (abs >= 1_000_000_000) return `${sign}${trimNum(abs / 1_000_000_000, digits)}B`;
  if (abs >= 1_000_000) return `${sign}${trimNum(abs / 1_000_000, digits)}M`;
  if (abs >= 10_000) return `${sign}${trimNum(abs / 1_000, 1)}K`;
  return `${sign}${abs.toLocaleString("en-US", { maximumFractionDigits: abs >= 100 ? 0 : 2 })}`;
}

export function formatIskFull(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ISK`;
}

export function formatQty(value: number): string {
  return value.toLocaleString("en-US");
}

export function formatM3(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  if (value >= 1_000_000) return `${trimNum(value / 1_000_000, 2)}M m³`;
  if (value >= 1_000) return `${trimNum(value / 1_000, 1)}K m³`;
  if (value >= 10) return `${Math.round(value).toLocaleString("en-US")} m³`;
  return `${trimNum(value, 2)} m³`;
}

export function formatSecurity(sec: number | null | undefined): string {
  if (sec == null || Number.isNaN(sec)) return "";
  const clamped = sec <= 0 && sec > -0.05 ? 0.0 : sec;
  return clamped.toFixed(1);
}

export function securityTone(sec: number | null | undefined): "high" | "low" | "null" | "unknown" {
  if (sec == null || Number.isNaN(sec)) return "unknown";
  if (sec >= 0.45) return "high";
  if (sec > 0.0) return "low";
  return "null";
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "Never";
  const delta = Date.now() - then;
  const min = Math.round(delta / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 36) return `${hr}h ago`;
  const days = Math.round(hr / 24);
  return `${days}d ago`;
}

export function flagLabel(flag: string): string {
  const labels: Record<string, string> = {
    Hangar: "Hangar",
    Cargo: "Cargo",
    DroneBay: "Drone bay",
    FighterBay: "Fighter bay",
    FleetHangar: "Fleet hangar",
    SpecializedAmmoHold: "Ammo hold",
    SpecializedMineralHold: "Mineral hold",
    SpecializedShipHold: "Ship hold",
    SpecializedLargeShipHold: "Large ship hold",
    SpecializedIndustrialShipHold: "Industrial hold",
    SpecializedOreHold: "Ore hold",
    SpecializedFuelBay: "Fuel bay",
    SpecializedGasHold: "Gas hold",
    SpecializedPIHold: "PI hold",
    CorpseBay: "Corpse bay",
    AssetSafety: "Asset safety",
    LoSlot0: "Low slot",
    MedSlot0: "Mid slot",
    HiSlot0: "High slot",
    RigSlot0: "Rig",
    SubSystemSlot0: "Subsystem",
  };
  if (labels[flag]) return labels[flag];
  if (/^LoSlot\d$/.test(flag)) return "Low slot";
  if (/^MedSlot\d$/.test(flag)) return "Mid slot";
  if (/^HiSlot\d$/.test(flag)) return "High slot";
  if (/^RigSlot\d$/.test(flag)) return "Rig";
  if (/^SubSystemSlot\d$/.test(flag)) return "Subsystem";
  return flag.replace(/([A-Z])/g, " $1").trim();
}

export function formatSp(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${trimNum(abs / 1_000_000_000, 2)}B`;
  if (abs >= 1_000_000) return `${trimNum(abs / 1_000_000, 2)}M`;
  if (abs >= 10_000) return `${trimNum(abs / 1_000, 1)}K`;
  return abs.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

export function skillLevelRoman(level: number | null | undefined): string {
  if (level == null || !Number.isFinite(level)) return "";
  return ["", "I", "II", "III", "IV", "V"][Math.trunc(level)] ?? String(level);
}

export function formatEta(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const ms = new Date(iso).getTime() - now;
  if (!Number.isFinite(ms)) return "";
  if (ms <= 0) return "done";
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  const rem = min % 60;
  if (hr < 48) return rem ? `${hr}h ${rem}m` : `${hr}h`;
  const d = Math.floor(hr / 24);
  const rh = hr % 24;
  return rh ? `${d}d ${rh}h` : `${d}d`;
}

function trimNum(n: number, digits: number): string {
  const s = n.toFixed(digits);
  return s.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}
