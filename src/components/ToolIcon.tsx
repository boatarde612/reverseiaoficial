import {
  Blocks,
  Contrast,
  Waves,
  RotateCcw,
  Crosshair,
  Gauge,
  Repeat2,
  ScanLine,
  Sparkles,
  Sun,
  Timer,
  Wind,
  ZoomIn,
  type LucideProps,
} from "lucide-react";

import type { ToolId } from "@/lib/tools";

const ICONS: Record<ToolId, React.ComponentType<LucideProps>> = {
  reverse: Repeat2,
  rsmb: Wind,
  "fps-mod": Gauge,
  qualidade: Sparkles,
  tracking: Crosshair,
  zoom: ZoomIn,
  "time-remap": Timer,
  "cc-dark": Contrast,
  "smooth-reverse": RotateCcw,
  gelatina: Waves,
  "static-morph": ScanLine,
  "glow-cc": Sun,
  "crimson-cc": Contrast,
  "block-glitch": Blocks,
};

export function ToolIcon({ id, ...props }: { id: ToolId } & LucideProps) {
  const Icon = ICONS[id];
  return <Icon strokeWidth={1.75} {...props} />;
}
