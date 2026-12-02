import { useEffect, useRef } from "react";

import type {
  BlockGlitchSettings,
  CrimsonCcSettings,
  GlowCcSettings,
  StaticMorphSettings,
} from "@/lib/video/pipelines/effects";

type EffectPreviewProps = { frameUrl: string | null } & (
  | { kind: "static"; settings: StaticMorphSettings }
  | { kind: "glow"; settings: GlowCcSettings }
  | { kind: "crimson"; settings: CrimsonCcSettings }
  | { kind: "block"; settings: BlockGlitchSettings }
);

const clampByte = (v: number) => Math.max(0, Math.min(255, v));
const hash = (x: number, y: number, tick: number, seed: number) =>
  (Math.sin(x * 12.9898 + y * 78.233 + tick * seed) + 1) / 2;

/** Lightweight approximation of the real FFmpeg result, rendered at at most 420 px and 12 fps. */
export function EffectPreview(props: EffectPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!props.frameUrl) return;
    let disposed = false;
    let raf = 0;
    const image = new Image();

    const start = async () => {
      try {
        image.src = props.frameUrl!;
        await image.decode();
      } catch {
        return;
      }
      if (disposed) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ratio = Math.min(1, 420 / image.naturalWidth);
      const width = Math.max(2, Math.round(image.naturalWidth * ratio));
      const height = Math.max(2, Math.round(image.naturalHeight * ratio));
      canvas.width = width;
      canvas.height = height;
      const base = document.createElement("canvas");
      base.width = width;
      base.height = height;
      const baseCtx = base.getContext("2d");
      const ctx = canvas.getContext("2d");
      if (!baseCtx || !ctx) return;
      baseCtx.drawImage(image, 0, 0, width, height);

      const noise = document.createElement("canvas");
      noise.width = 96;
      noise.height = 96;
      const noiseCtx = noise.getContext("2d");
      let last = -100;

      const draw = (now: number) => {
        if (disposed) return;
        const animated = props.kind === "static" || props.kind === "block";
        if (animated && now - last < 1000 / 12) {
          raf = requestAnimationFrame(draw);
          return;
        }
        last = now;
        const time = now / 1000;
        const tick = Math.floor(time * 12);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        ctx.filter = "none";
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(base, 0, 0);

        if (props.kind === "static") {
          const s = props.settings;
          const bands = 18;
          for (let i = 0; i < bands; i++) {
            const sy = Math.floor((i * height) / bands);
            const sh = Math.ceil(height / bands) + 1;
            const dx = Math.sin(i * 1.73 + time * 9) * (s.morph / 100) * width * 0.045;
            const dy = Math.sin(i * 1.73 + time * 9 + 1.5) * (s.morph / 100) * height * 0.006;
            ctx.drawImage(base, 0, sy, width, sh, dx, sy + dy, width, sh);
          }
          if (s.noise > 0 && noiseCtx) {
            const data = noiseCtx.createImageData(noise.width, noise.height);
            for (let i = 0; i < data.data.length; i += 4) {
              const v = Math.random() * 255;
              data.data[i] = v;
              data.data[i + 1] = v;
              data.data[i + 2] = v;
              data.data[i + 3] = 255;
            }
            noiseCtx.putImageData(data, 0, 0);
            const pattern = ctx.createPattern(noise, "repeat");
            if (pattern) {
              ctx.globalAlpha = (s.noise / 100) * 0.38;
              ctx.globalCompositeOperation = "overlay";
              ctx.fillStyle = pattern;
              ctx.fillRect(0, 0, width, height);
              ctx.globalAlpha = 1;
              ctx.globalCompositeOperation = "source-over";
            }
          }
        } else if (props.kind === "glow") {
          const s = props.settings;
          ctx.save();
          ctx.globalAlpha = Math.min(0.75, s.intensity * 0.0075);
          ctx.globalCompositeOperation = "screen";
          ctx.filter = `blur(${Math.max(0.5, (s.radius / 2) * ratio)}px)`;
          ctx.drawImage(base, 0, 0);
          ctx.restore();
        } else if (props.kind === "crimson") {
          const s = props.settings;
          const frame = ctx.getImageData(0, 0, width, height);
          const add = s.red * 0.8;
          const brightness = s.brightness * 255;
          for (let i = 0; i < frame.data.length; i += 4) {
            frame.data[i] = clampByte((frame.data[i]! - 128) * s.contrast + 128 + brightness + add);
            frame.data[i + 1] = clampByte(
              (frame.data[i + 1]! - 128) * s.contrast + 128 + brightness,
            );
            frame.data[i + 2] = clampByte(
              (frame.data[i + 2]! - 128) * s.contrast + 128 + brightness,
            );
          }
          ctx.putImageData(frame, 0, 0);
        } else {
          const s = props.settings;
          const block = Math.max(2, Math.round(s.blockSize * ratio));
          const shift = s.shift * ratio;
          for (let y = 0; y < height; y += block) {
            for (let x = 0; x < width; x += block) {
              const bx = Math.floor(x / block);
              const by = Math.floor(y / block);
              if (hash(bx, by, tick, 37.719) >= s.chance / 100) continue;
              const dx = (hash(bx, by, tick, 17.113) - 0.5) * 2 * shift;
              const dy = (hash(bx, by, tick, 27.619) - 0.5) * 2 * shift;
              const w = Math.min(block, width - x);
              const h = Math.min(block, height - y);
              ctx.drawImage(base, x, y, w, h, x + dx, y + dy, w, h);
            }
          }
        }

        if (animated) raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    };

    void start();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
    };
  }, [props.frameUrl, props.kind, props.settings]);

  if (!props.frameUrl) {
    return (
      <div className="grid aspect-video place-items-center rounded-xl border border-border text-xs text-muted-foreground">
        Escolha um vídeo para ver a prévia.
      </div>
    );
  }
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Prévia aproximada do efeito"
      className="w-full rounded-xl border border-border object-contain"
    />
  );
}
