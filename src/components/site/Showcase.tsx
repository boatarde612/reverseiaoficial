import { useEffect, useRef, useState } from "react";

import holy360 from "@/assets/media/holy-360p.mp4.asset.json";
import holyEnhanced from "@/assets/media/holy-reverse-ia.mp4.asset.json";
import holyThumb from "@/assets/media/holy-thumb.jpg.asset.json";
import { assetUrl } from "@/lib/asset-url";

/** Before/after slider: left is the clip reduced to 360p, right is the original run through Melhorar Qualidade. */
export function QualityCompare() {
  const container = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLVideoElement>(null);
  const after = useRef<HTMLVideoElement>(null);
  const [pos, setPos] = useState(50);

  useEffect(() => {
    const root = container.current;
    const a = before.current;
    const b = after.current;
    if (!root || !a || !b) return;
    const sync = () => {
      if (Math.abs(a.currentTime - b.currentTime) > 0.08) b.currentTime = a.currentTime;
    };
    const play = () => {
      void b.play().catch(() => {});
    };
    const pause = () => b.pause();
    a.addEventListener("timeupdate", sync);
    a.addEventListener("play", play);
    a.addEventListener("pause", pause);
    // Two videos should not decode in the background while the visitor reads
    // another section. Playback starts only when the comparison is visible.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void a.play().catch(() => {});
        else {
          a.pause();
          b.pause();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(root);
    return () => {
      observer.disconnect();
      a.removeEventListener("timeupdate", sync);
      a.removeEventListener("play", play);
      a.removeEventListener("pause", pause);
    };
  }, []);

  return (
    <div>
      <div
        ref={container}
        className="surface-card relative mx-auto aspect-square max-w-xl overflow-hidden p-0 select-none"
      >
        <video
          ref={before}
          src={assetUrl(holy360.url)}
          poster={assetUrl(holyThumb.url)}
          muted
          loop
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
          <video
            ref={after}
            src={assetUrl(holyEnhanced.url)}
            muted
            loop
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
        </div>
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-primary glow-ring"
          style={{ left: `${pos}%` }}
        />
        <span className="absolute left-2 top-2 rounded-md bg-background/80 px-2 py-1 text-[10px] font-semibold">
          ANTES — 360p
        </span>
        <span className="absolute right-2 top-2 rounded-md bg-background/80 px-2 py-1 text-[10px] font-semibold text-primary-glow">
          DEPOIS — REVERSE IA
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-label="Comparar antes e depois"
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>
      <p className="mx-auto mt-3 max-w-xl text-center text-xs text-muted-foreground">
        Arraste para comparar o mesmo trecho. À esquerda, reduzido para 360p. À direita, o vídeo na
        resolução original passado pela ferramenta Melhorar Qualidade (redução de ruído leve +
        nitidez forte).
      </p>
    </div>
  );
}
