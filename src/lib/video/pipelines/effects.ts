import { workSize } from "../expr";
import {
  AUDIO_ENCODE,
  EVEN,
  FAST_SHORT_SIDE,
  VIDEO_ENCODE,
  type Pipeline,
  type PipelineContext,
} from "./context";

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const scaleFor = (ctx: PipelineContext, fast: boolean) => {
  const { w, h } = workSize(ctx.info.width, ctx.info.height, fast ? FAST_SHORT_SIDE : null);
  return `scale=${w}:${h}:flags=lanczos`;
};

const audioMap = (ctx: PipelineContext) =>
  ctx.info.hasAudio ? ["-map", "0:a:0", ...AUDIO_ENCODE] : [];

/* -------------------------- STATIC MORPH OVERLAY ------------------------- */

export interface StaticMorphSettings {
  /** 0..100: temporal monochrome noise. */
  noise: number;
  /** 0..100: horizontal band displacement. */
  morph: number;
  fast: boolean;
}

export function staticMorphFilters(s: StaticMorphSettings): string[] {
  const filters = ["setpts=PTS-STARTPTS"];
  const noise = r3(clamp(s.noise, 0, 100) * 0.55);
  const amount = r3(clamp(s.morph, 0, 100) / 100);
  if (noise > 0) filters.push(`noise=alls=${noise}:allf=t+u`);
  if (amount > 0) {
    // Each horizontal band gets its own time-varying displacement: a real morph,
    // not an opaque texture placed over an unchanged video.
    const phase = `(floor(Y/(H/18))*1.73+T*9)`;
    const dx = `${r3(amount * 0.045)}*W*sin(${phase})`;
    const dy = `${r3(amount * 0.006)}*H*sin(${phase}+X/W*3)`;
    const at = (p: string) => `${p}(X-(${dx}),Y-(${dy}))`;
    filters.push(
      "format=gbrp",
      `geq=r='${at("r")}':g='${at("g")}':b='${at("b")}'`,
      "format=yuv420p",
    );
  }
  filters.push(EVEN);
  return filters;
}

export const staticMorphPipeline: Pipeline<StaticMorphSettings> = async (ctx, s) => {
  const out = ctx.tmp("mp4");
  const filters = ["setpts=PTS-STARTPTS", scaleFor(ctx, s.fast), ...staticMorphFilters(s).slice(1)];
  await ctx.run(
    [
      "-i",
      ctx.input,
      "-map",
      "0:v:0",
      "-vf",
      filters.join(","),
      ...VIDEO_ENCODE,
      ...audioMap(ctx),
      out,
    ],
    {
      label: "Criando ruído estático e deformação",
      from: 0,
      to: 1,
      seconds: ctx.info.duration,
    },
  );
  return out;
};

/* --------------------------------- GLOW CC -------------------------------- */

export interface GlowCcSettings {
  /** Gaussian radius in pixels at the working resolution. */
  radius: number;
  /** 0..100 screen-blend strength. */
  intensity: number;
  fast: boolean;
}

export const glowOpacity = (s: GlowCcSettings) => r3(clamp(s.intensity, 0, 100) * 0.0075);
export const glowSigma = (s: GlowCcSettings) => r3(clamp(s.radius, 1, 40) / 2);

export function glowGraph(s: GlowCcSettings, scale: string): string {
  return (
    `[0:v]setpts=PTS-STARTPTS,${scale},split=2[base][light];` +
    `[light]gblur=sigma=${glowSigma(s)}[soft];` +
    `[base][soft]blend=all_mode=screen:all_opacity=${glowOpacity(s)},format=yuv420p,${EVEN}[v]`
  );
}

export const glowCcPipeline: Pipeline<GlowCcSettings> = async (ctx, s) => {
  const out = ctx.tmp("mp4");
  await ctx.run(
    [
      "-i",
      ctx.input,
      "-filter_complex",
      glowGraph(s, scaleFor(ctx, s.fast)),
      "-map",
      "[v]",
      ...VIDEO_ENCODE,
      ...audioMap(ctx),
      out,
    ],
    {
      label: "Misturando o desfoque com a imagem original",
      from: 0,
      to: 1,
      seconds: ctx.info.duration,
    },
  );
  return out;
};

/* -------------------------------- CRIMSON CC ------------------------------ */

export interface CrimsonCcSettings {
  /** 0..100: additive red-channel boost. */
  red: number;
  contrast: number;
  brightness: number;
  fast: boolean;
}

export function crimsonFilters(s: CrimsonCcSettings): string[] {
  const add = Math.round(clamp(s.red, 0, 100) * 0.8);
  const filters = [
    "setpts=PTS-STARTPTS",
    `eq=contrast=${r3(clamp(s.contrast, 0.5, 2))}:brightness=${r3(clamp(s.brightness, -0.5, 0.5))}:saturation=1.03`,
  ];
  if (add > 0) filters.push(`lutrgb=r='min(val+${add},255)':g='val':b='val'`);
  filters.push(EVEN);
  return filters;
}

export const crimsonCcPipeline: Pipeline<CrimsonCcSettings> = async (ctx, s) => {
  const out = ctx.tmp("mp4");
  const filters = ["setpts=PTS-STARTPTS", scaleFor(ctx, s.fast), ...crimsonFilters(s).slice(1)];
  await ctx.run(
    [
      "-i",
      ctx.input,
      "-map",
      "0:v:0",
      "-vf",
      filters.join(","),
      ...VIDEO_ENCODE,
      ...audioMap(ctx),
      out,
    ],
    {
      label: "Aplicando a tonalidade carmesim",
      from: 0,
      to: 1,
      seconds: ctx.info.duration,
    },
  );
  return out;
};

/* -------------------------------- BLOCK GLICH ----------------------------- */

export interface BlockGlitchSettings {
  /** Square block edge in pixels at the working resolution. */
  blockSize: number;
  /** Maximum displacement in pixels. */
  shift: number;
  /** 0..100 probability that a block moves on each time step. */
  chance: number;
  fast: boolean;
}

export function blockGlitchFilter(s: BlockGlitchSettings): string {
  const b = Math.round(clamp(s.blockSize, 8, 160));
  const shift = r3(clamp(s.shift, 0, 100));
  const chance = r3(clamp(s.chance, 0, 100) / 100);
  const tick = "floor(T*12)";
  const bx = `floor(X/${b})`;
  const by = `floor(Y/${b})`;
  // Deterministic pseudo-random values per block and time step. All three RGB
  // planes use the same offsets, so the block moves as one rectangle.
  const r1 = `((sin(${bx}*12.9898+${by}*78.233+${tick}*37.719)+1)/2)`;
  const r2 = `((sin(${bx}*39.3468+${by}*11.135+${tick}*17.113)+1)/2)`;
  const r3v = `((sin(${bx}*5.398+${by}*45.117+${tick}*27.619)+1)/2)`;
  const active = `lt(${r1},${chance})`;
  const dx = `(${r2}-0.5)*2*${shift}*${active}`;
  const dy = `(${r3v}-0.5)*2*${shift}*${active}`;
  const at = (p: string) => `${p}(X-(${dx}),Y-(${dy}))`;
  return `format=gbrp,geq=r='${at("r")}':g='${at("g")}':b='${at("b")}',format=yuv420p`;
}

export const blockGlitchPipeline: Pipeline<BlockGlitchSettings> = async (ctx, s) => {
  const out = ctx.tmp("mp4");
  const vf = ["setpts=PTS-STARTPTS", scaleFor(ctx, s.fast), blockGlitchFilter(s), EVEN].join(",");
  await ctx.run(
    ["-i", ctx.input, "-map", "0:v:0", "-vf", vf, ...VIDEO_ENCODE, ...audioMap(ctx), out],
    {
      label: "Deslocando os blocos do vídeo",
      from: 0,
      to: 1,
      seconds: ctx.info.duration,
    },
  );
  return out;
};
