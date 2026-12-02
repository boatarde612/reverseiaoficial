import type { ReactNode } from "react";

import type { ToolId } from "@/lib/tools";
import {
  ccDarkCss,
  ccDarkPipeline,
  CC_DARK_PRESET,
  fpsPipeline,
  gelatinaPipeline,
  smoothReversePipeline,
  CC_PRESETS,
  type GelatinaSettings,
  type SmoothReverseSettings,
  qualityPipeline,
  reversePipeline,
  rsmbPipeline,
  timeRemapPipeline,
  type CcDarkSettings,
  type FpsSettings,
  type Level,
  type QualitySettings,
  type ReverseSettings,
  type RsmbSettings,
  type TimeRemapSettings,
} from "@/lib/video/pipelines/basic";
import type { Pipeline } from "@/lib/video/pipelines/context";
import {
  trackingPipeline,
  zoomPipeline,
  type TrackingSettings,
  type ZoomSettings,
} from "@/lib/video/pipelines/vision";
import type { MediaInfo } from "@/lib/video/probe";
import {
  blockGlitchPipeline,
  crimsonCcPipeline,
  glowCcPipeline,
  staticMorphPipeline,
  type BlockGlitchSettings,
  type CrimsonCcSettings,
  type GlowCcSettings,
  type StaticMorphSettings,
} from "@/lib/video/pipelines/effects";

import { Chips, Field, IntensityPicker, SliderField, SwitchField } from "./controls";
import { EffectPreview } from "./EffectPreview";
import { RegionSelector } from "./RegionSelector";

export interface SettingsProps<S> {
  value: S;
  onChange: (s: S) => void;
  info: MediaInfo | null;
  frameUrl: string | null;
}

export interface ToolDefinition<S> {
  defaults: S;
  pipeline: Pipeline<S>;
  needsFrame: (s: S) => boolean;
  /** Blocks the process button with a reason, or null when ready. */
  ready: (s: S, info: MediaInfo) => string | null;
  Settings: (p: SettingsProps<S>) => ReactNode;
}

const sec = (v: number) => `${v.toFixed(1)} s`;
const FastSwitch = ({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) => (
  <SwitchField
    label="Modo rápido (720p)"
    description="Processa em até 720p. Desligue para manter a resolução original (bem mais lento)."
    checked={checked}
    onChange={onChange}
  />
);

const reverse: ToolDefinition<ReverseSettings> = {
  defaults: { audio: "silence" },
  pipeline: reversePipeline,
  needsFrame: () => false,
  ready: () => null,
  Settings: ({ value, onChange, info }) => (
    <Field label="Áudio" hint={info && !info.hasAudio ? "Vídeo sem áudio" : undefined}>
      <Chips
        columns={3}
        value={value.audio}
        onChange={(audio) => onChange({ audio })}
        options={[
          { value: "silence", label: "Padrão", sub: "Áudio só na ida" },
          { value: "reverse", label: "Ida e volta", sub: "Áudio invertido" },
          { value: "none", label: "Sem áudio", sub: "Mudo" },
        ]}
      />
    </Field>
  ),
};

const rsmb: ToolDefinition<RsmbSettings> = {
  defaults: { intensity: 20, fast: true },
  pipeline: rsmbPipeline,
  needsFrame: () => false,
  ready: () => null,
  Settings: ({ value, onChange }) => (
    <>
      <IntensityPicker value={value.intensity} onChange={(intensity) => onChange({ ...value, intensity })} />
      <FastSwitch checked={value.fast} onChange={(fast) => onChange({ ...value, fast })} />
    </>
  ),
};

const fps: ToolDefinition<FpsSettings> = {
  defaults: { targetFps: 60, quality: "precise", fast: true },
  pipeline: fpsPipeline,
  needsFrame: () => false,
  ready: (s, info) =>
    info.fps && info.fps >= s.targetFps - 0.5 ? `Seu vídeo já tem ${Math.round(info.fps)} FPS. Escolha uma saída maior.` : null,
  Settings: ({ value, onChange, info }) => (
    <>
      <Field label="FPS de saída" hint={info?.fps ? `Original: ${Math.round(info.fps)} FPS` : undefined}>
        <Chips
          columns={3}
          value={value.targetFps}
          onChange={(targetFps) => onChange({ ...value, targetFps })}
          options={[
            { value: 60, label: "60 FPS" },
            { value: 90, label: "90 FPS" },
            { value: 120, label: "120 FPS" },
          ]}
        />
      </Field>
      <Field label="Interpolação">
        <Chips
          value={value.quality}
          onChange={(quality) => onChange({ ...value, quality })}
          options={[
            { value: "fast", label: "Rápida", sub: "Processa mais rápido" },
            { value: "precise", label: "Precisa", sub: "Menos artefatos, mais lenta" },
          ]}
        />
      </Field>
      <FastSwitch checked={value.fast} onChange={(fast) => onChange({ ...value, fast })} />
    </>
  ),
};

const LEVELS: { value: Level; label: string }[] = [
  { value: "off", label: "Desligada" },
  { value: "light", label: "Leve" },
  { value: "strong", label: "Forte" },
];

const quality: ToolDefinition<QualitySettings> = {
  defaults: { upscale: 0, denoise: "light", sharpen: "light" },
  pipeline: qualityPipeline,
  needsFrame: () => false,
  ready: (s, info) =>
    s.denoise === "off" && s.sharpen === "off" && (!s.upscale || Math.min(info.width, info.height) >= s.upscale)
      ? "Escolha pelo menos um ajuste."
      : null,
  Settings: ({ value, onChange, info }) => (
    <>
      <Field label="Resolução de saída" hint="Ampliação com filtro Lanczos">
        <Chips
          columns={4}
          value={value.upscale}
          onChange={(upscale) => onChange({ ...value, upscale })}
          options={(
            [
              { value: 0, label: "Original" },
              { value: 1080, label: "1080p" },
              { value: 1440, label: "1440p" },
              { value: 2160, label: "4K" },
            ] as const
          ).filter((o) => o.value === 0 || !info || Math.min(info.width, info.height) < o.value)}
        />
      </Field>
      <Field label="Redução de ruído">
        <Chips columns={3} value={value.denoise} onChange={(denoise) => onChange({ ...value, denoise })} options={LEVELS} />
      </Field>
      <Field label="Nitidez">
        <Chips columns={3} value={value.sharpen} onChange={(sharpen) => onChange({ ...value, sharpen })} options={LEVELS} />
      </Field>
      {value.upscale === 2160 && (
        <p className="text-xs text-muted-foreground">4K no celular é bem lento e pode faltar memória em vídeos longos.</p>
      )}
    </>
  ),
};

const signed = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}`;
const times = (v: number) => `${v.toFixed(2)}x`;

const ccDark: ToolDefinition<CcDarkSettings> = {
  defaults: { ...CC_DARK_PRESET },
  pipeline: ccDarkPipeline,
  needsFrame: () => true,
  ready: () => null,
  Settings: ({ value, onChange, frameUrl }) => {
    const set = (p: Partial<CcDarkSettings>) => onChange({ ...value, ...p });
    return (
      <>
        <Field label="Prévia" hint="Aproximada — o resultado final é processado de verdade">
          {frameUrl ? (
            <img src={frameUrl} alt="Prévia da cor" className="w-full rounded-xl border border-border" style={{ filter: ccDarkCss(value) }} />
          ) : (
            <div className="grid aspect-video place-items-center rounded-xl border border-border text-xs text-muted-foreground">Carregando quadro…</div>
          )}
        </Field>
        <Field label="Presets">
          <div className="grid grid-cols-3 gap-2">
            {CC_PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => onChange({ ...p.value })} className="rounded-xl border border-primary/50 bg-accent px-2 py-2 text-xs font-semibold text-accent-foreground">
                {p.label}
              </button>
            ))}
          </div>
        </Field>
        <SliderField label="Exposição" value={value.exposure} min={-1} max={1} step={0.05} format={signed} onChange={(exposure) => set({ exposure })} />
        <SliderField label="Contraste" value={value.contrast} min={0.5} max={1.5} step={0.01} format={times} onChange={(contrast) => set({ contrast })} />
        <SliderField label="Saturação" value={value.saturation} min={0} max={1.5} step={0.01} format={times} onChange={(saturation) => set({ saturation })} />
        <SliderField label="Sombras" value={value.shadows} min={-1} max={1} step={0.05} format={signed} onChange={(shadows) => set({ shadows })} />
        <SliderField label="Realces" value={value.highlights} min={-1} max={1} step={0.05} format={signed} onChange={(highlights) => set({ highlights })} />
        <SliderField label="Temperatura" value={value.temperature} min={-1} max={1} step={0.05} format={(v) => `${signed(v)} ${v < 0 ? "frio" : v > 0 ? "quente" : ""}`} onChange={(temperature) => set({ temperature })} />
        <SliderField label="Tinta" value={value.tint} min={-1} max={1} step={0.05} format={(v) => `${signed(v)} ${v < 0 ? "verde" : v > 0 ? "magenta" : ""}`} onChange={(tint) => set({ tint })} />
      </>
    );
  },
};

const tracking: ToolDefinition<TrackingSettings> = {
  defaults: { mode: "frame", box: null, aspect: "9:16", smoothness: "mid" },
  pipeline: trackingPipeline,
  needsFrame: () => true,
  ready: (s) => (s.box ? null : "Marque o objeto no primeiro quadro."),
  Settings: ({ value, onChange, frameUrl }) => (
    <>
      <Field label="Modo">
        <Chips
          value={value.mode}
          onChange={(mode) => onChange({ ...value, mode })}
          options={[
            { value: "frame", label: "Enquadramento", sub: "A câmera segue o objeto" },
            { value: "object", label: "Rastrear objeto", sub: "Marca o objeto no vídeo" },
          ]}
        />
      </Field>
      <Field label="Objeto a seguir" hint="Toque e arraste">
        <RegionSelector frameUrl={frameUrl} value={value.box} onChange={(box) => onChange({ ...value, box })} />
      </Field>
      {value.mode === "frame" && (
        <>
          <Field label="Formato do enquadramento">
            <Chips
              columns={4}
              value={value.aspect}
              onChange={(aspect) => onChange({ ...value, aspect })}
              options={[
                { value: "9:16", label: "9:16" },
                { value: "4:5", label: "4:5" },
                { value: "1:1", label: "1:1" },
                { value: "zoom", label: "Zoom", sub: "Original" },
              ]}
            />
          </Field>
          <Field label="Suavidade da câmera">
            <Chips
              columns={3}
              value={value.smoothness}
              onChange={(smoothness) => onChange({ ...value, smoothness })}
              options={[
                { value: "low", label: "Rápida" },
                { value: "mid", label: "Média" },
                { value: "high", label: "Suave" },
              ]}
            />
          </Field>
        </>
      )}
    </>
  ),
};

const zoom: ToolDefinition<ZoomSettings> = {
  defaults: { mode: "in", intensity: 20, transition: 0.6, period: 0.5, box: null, fast: true },
  pipeline: zoomPipeline,
  needsFrame: (s) => s.mode === "track",
  ready: (s) => (s.mode === "track" && !s.box ? "Marque o objeto que o zoom deve seguir." : null),
  Settings: ({ value, onChange, info, frameUrl }) => (
    <>
      <Field label="Tipo de zoom">
        <Chips
          value={value.mode}
          onChange={(mode) => onChange({ ...value, mode })}
          options={[
            { value: "in", label: "Zoom In" },
            { value: "out", label: "Zoom Out" },
            { value: "smooth", label: "Zoom suave", sub: "Entra e sai devagar" },
            { value: "dynamic", label: "Zoom dinâmico", sub: "Punch no ritmo" },
            { value: "approach", label: "Aproximação", sub: "Gradual no clipe todo" },
            { value: "retreat", label: "Afastamento", sub: "Gradual no clipe todo" },
            { value: "track", label: "Com tracking", sub: "Segue um objeto" },
          ]}
        />
      </Field>
      <IntensityPicker value={value.intensity} onChange={(intensity) => onChange({ ...value, intensity })} />
      {(value.mode === "in" || value.mode === "out" || value.mode === "track") && (
        <SliderField
          label="Duração da transição"
          value={value.transition}
          min={0.1}
          max={Math.max(0.2, Math.min(5, info?.duration ?? 5))}
          step={0.1}
          format={sec}
          onChange={(transition) => onChange({ ...value, transition })}
        />
      )}
      {value.mode === "dynamic" && (
        <SliderField
          label="Intervalo entre punches"
          value={value.period}
          min={0.2}
          max={2}
          step={0.05}
          format={sec}
          onChange={(period) => onChange({ ...value, period })}
        />
      )}
      {value.mode === "track" && (
        <Field label="Objeto a seguir" hint="Toque e arraste">
          <RegionSelector frameUrl={frameUrl} value={value.box} onChange={(box) => onChange({ ...value, box })} />
        </Field>
      )}
      <FastSwitch checked={value.fast} onChange={(fast) => onChange({ ...value, fast })} />
    </>
  ),
};

const remap: ToolDefinition<TimeRemapSettings> = {
  defaults: { mode: "slow", speed: 0.5, rampSlow: 0.3, rampFast: 2, at: 0.5, until: 1, transition: 0.3, interpolate: true },
  pipeline: timeRemapPipeline,
  needsFrame: () => false,
  ready: (s, info) => (s.mode === "segment" && s.until <= s.at ? "O fim do trecho precisa ser depois do início." : info.duration < 0.2 ? "Vídeo curto demais." : null),
  Settings: ({ value, onChange, info }) => {
    const D = info?.duration ?? 1;
    const set = (p: Partial<TimeRemapSettings>) => onChange({ ...value, ...p });
    const speedFmt = (v: number) => `${v.toFixed(2)}x`;
    return (
      <>
        <Field label="Efeito">
          <Chips
            value={value.mode}
            onChange={(mode) =>
              set({
                mode,
                speed: mode === "slow" ? 0.5 : mode === "fast" ? 2 : mode === "accel" ? 2 : mode === "decel" ? 0.4 : 0.4,
                at: Math.min(value.at, D),
                until: Math.min(Math.max(value.until, value.at + 0.2), D),
              })
            }
            options={[
              { value: "slow", label: "Slow Motion" },
              { value: "fast", label: "Fast Motion" },
              { value: "ramp", label: "Speed Ramp", sub: "Rápido → lento → rápido" },
              { value: "accel", label: "Aceleração", sub: "Normal → rápido" },
              { value: "decel", label: "Desaceleração", sub: "Normal → lento" },
              { value: "segment", label: "Trecho", sub: "Velocidade num intervalo" },
            ]}
          />
        </Field>

        {value.mode === "slow" && (
          <Field label="Velocidade">
            <Chips columns={3} value={value.speed} onChange={(speed) => set({ speed })} options={[{ value: 0.25, label: "0.25x" }, { value: 0.5, label: "0.5x" }, { value: 0.75, label: "0.75x" }]} />
          </Field>
        )}
        {value.mode === "fast" && (
          <Field label="Velocidade">
            <Chips columns={4} value={value.speed} onChange={(speed) => set({ speed })} options={[{ value: 1.5, label: "1.5x" }, { value: 2, label: "2x" }, { value: 3, label: "3x" }, { value: 4, label: "4x" }]} />
          </Field>
        )}
        {value.mode === "ramp" && (
          <>
            <SliderField label="Momento lento" value={value.at} min={0} max={D} step={0.05} format={sec} onChange={(at) => set({ at })} />
            <SliderField label="Velocidade lenta" value={value.rampSlow} min={0.1} max={0.9} step={0.05} format={speedFmt} onChange={(rampSlow) => set({ rampSlow })} />
            <SliderField label="Velocidade rápida" value={value.rampFast} min={1} max={4} step={0.1} format={speedFmt} onChange={(rampFast) => set({ rampFast })} />
          </>
        )}
        {(value.mode === "accel" || value.mode === "decel") && (
          <>
            <SliderField label="Começa em" value={value.at} min={0} max={D} step={0.05} format={sec} onChange={(at) => set({ at })} />
            <SliderField
              label="Velocidade final"
              value={value.speed}
              min={value.mode === "accel" ? 1.1 : 0.1}
              max={value.mode === "accel" ? 4 : 0.9}
              step={0.05}
              format={speedFmt}
              onChange={(speed) => set({ speed })}
            />
          </>
        )}
        {value.mode === "segment" && (
          <>
            <SliderField label="Início do trecho" value={value.at} min={0} max={D} step={0.05} format={sec} onChange={(at) => set({ at })} />
            <SliderField label="Fim do trecho" value={value.until} min={0} max={D} step={0.05} format={sec} onChange={(until) => set({ until })} />
            <SliderField label="Velocidade no trecho" value={value.speed} min={0.1} max={4} step={0.05} format={speedFmt} onChange={(speed) => set({ speed })} />
          </>
        )}
        {value.mode !== "slow" && value.mode !== "fast" && (
          <SliderField label="Duração da transição" value={value.transition} min={0.05} max={2} step={0.05} format={sec} onChange={(transition) => set({ transition })} />
        )}
        <SwitchField
          label="Interpolação de quadros"
          description="Cria quadros intermediários nos trechos lentos para manter a fluidez (mais lento)."
          checked={value.interpolate}
          onChange={(interpolate) => set({ interpolate })}
        />
        {value.mode !== "slow" && value.mode !== "fast" && info?.hasAudio && (
          <p className="text-xs text-muted-foreground">
            Com velocidade variável o áudio é removido para não sair dessincronizado.
          </p>
        )}
      </>
    );
  },
};

const smoothReverse: ToolDefinition<SmoothReverseSettings> = {
  defaults: { turnSpeed: 0.4, transition: 0.4, fast: true },
  pipeline: smoothReversePipeline,
  needsFrame: () => false,
  ready: () => null,
  Settings: ({ value, onChange, info }) => (
    <>
      <Field label="Suavidade da virada">
        <Chips columns={3} value={value.turnSpeed} onChange={(turnSpeed) => onChange({ ...value, turnSpeed })} options={[{ value: 0.6, label: "Leve" }, { value: 0.4, label: "Média" }, { value: 0.25, label: "Forte" }]} />
      </Field>
      <SliderField label="Duração da transição" value={value.transition} min={0.1} max={Math.max(0.2, Math.min(2, info?.duration ?? 2))} step={0.05} format={sec} onChange={(transition) => onChange({ ...value, transition })} />
      <FastSwitch checked={value.fast} onChange={(fast) => onChange({ ...value, fast })} />
      <p className="text-xs text-muted-foreground">O resultado sai sem áudio.</p>
    </>
  ),
};

const gelatina: ToolDefinition<GelatinaSettings> = {
  defaults: { style: "wave", intensity: 20, speed: 1.5, range: "all", at: 0, until: 1, fast: true },
  pipeline: gelatinaPipeline,
  needsFrame: () => false,
  ready: (s) => (s.range === "segment" && s.until <= s.at ? "O fim do trecho precisa ser depois do início." : null),
  Settings: ({ value, onChange, info }) => {
    const D = info?.duration ?? 1;
    const set = (p: Partial<GelatinaSettings>) => onChange({ ...value, ...p });
    return (
      <>
        <Field label="Estilo">
          <Chips columns={3} value={value.style} onChange={(style) => set({ style })} options={[{ value: "wave", label: "Onda" }, { value: "wobble", label: "Balanço" }, { value: "bounce", label: "Elástico" }]} />
        </Field>
        <IntensityPicker value={value.intensity} onChange={(intensity) => set({ intensity })} />
        <SliderField label="Velocidade" value={value.speed} min={0.2} max={6} step={0.1} format={(v) => `${v.toFixed(1)}x/s`} onChange={(speed) => set({ speed })} />
        <Field label="Aplicar em">
          <Chips value={value.range} onChange={(range) => set({ range })} options={[{ value: "all", label: "Vídeo todo" }, { value: "segment", label: "Trecho" }]} />
        </Field>
        {value.range === "segment" && (
          <>
            <SliderField label="Início" value={value.at} min={0} max={D} step={0.05} format={sec} onChange={(at) => set({ at })} />
            <SliderField label="Fim" value={value.until} min={0} max={D} step={0.05} format={sec} onChange={(until) => set({ until })} />
          </>
        )}
        <FastSwitch checked={value.fast} onChange={(fast) => set({ fast })} />
      </>
    );
  },
};

const percent = (v: number) => `${Math.round(v)}%`;
const pixels = (v: number) => `${Math.round(v)} px`;
const previewHint = "Aproximada — o MP4 final usa os filtros reais";

const staticMorph: ToolDefinition<StaticMorphSettings> = {
  defaults: { noise: 35, morph: 25, fast: true },
  pipeline: staticMorphPipeline,
  needsFrame: () => true,
  ready: (s) => (s.noise === 0 && s.morph === 0 ? "Ative o ruído ou o morph." : null),
  Settings: ({ value, onChange, frameUrl }) => (
    <>
      <Field label="Prévia animada" hint={previewHint}>
        <EffectPreview kind="static" frameUrl={frameUrl} settings={value} />
      </Field>
      <SliderField label="Intensidade de ruído estático" value={value.noise} min={0} max={100} step={1} format={percent} onChange={(noise) => onChange({ ...value, noise })} />
      <SliderField label="Intensidade do morph" value={value.morph} min={0} max={100} step={1} format={percent} onChange={(morph) => onChange({ ...value, morph })} />
      <FastSwitch checked={value.fast} onChange={(fast) => onChange({ ...value, fast })} />
    </>
  ),
};

const glowCc: ToolDefinition<GlowCcSettings> = {
  defaults: { radius: 12, intensity: 35, fast: true },
  pipeline: glowCcPipeline,
  needsFrame: () => true,
  ready: () => null,
  Settings: ({ value, onChange, frameUrl }) => (
    <>
      <Field label="Prévia" hint={previewHint}>
        <EffectPreview kind="glow" frameUrl={frameUrl} settings={value} />
      </Field>
      <SliderField label="Raio do desfoque" value={value.radius} min={1} max={40} step={1} format={pixels} onChange={(radius) => onChange({ ...value, radius })} />
      <SliderField label="Intensidade do glow" value={value.intensity} min={1} max={100} step={1} format={percent} onChange={(intensity) => onChange({ ...value, intensity })} />
      <FastSwitch checked={value.fast} onChange={(fast) => onChange({ ...value, fast })} />
    </>
  ),
};

const crimsonCc: ToolDefinition<CrimsonCcSettings> = {
  defaults: { red: 35, contrast: 1.12, brightness: -0.02, fast: true },
  pipeline: crimsonCcPipeline,
  needsFrame: () => true,
  ready: (s) => (s.red === 0 && s.contrast === 1 && s.brightness === 0 ? "Escolha pelo menos um ajuste." : null),
  Settings: ({ value, onChange, frameUrl }) => (
    <>
      <Field label="Prévia" hint={previewHint}>
        <EffectPreview kind="crimson" frameUrl={frameUrl} settings={value} />
      </Field>
      <SliderField label="Intensidade do vermelho" value={value.red} min={0} max={100} step={1} format={percent} onChange={(red) => onChange({ ...value, red })} />
      <SliderField label="Contraste" value={value.contrast} min={0.5} max={2} step={0.01} format={times} onChange={(contrast) => onChange({ ...value, contrast })} />
      <SliderField label="Brilho" value={value.brightness} min={-0.5} max={0.5} step={0.01} format={(v) => v.toFixed(2)} onChange={(brightness) => onChange({ ...value, brightness })} />
      <FastSwitch checked={value.fast} onChange={(fast) => onChange({ ...value, fast })} />
    </>
  ),
};

const blockGlitch: ToolDefinition<BlockGlitchSettings> = {
  defaults: { blockSize: 48, shift: 24, chance: 25, fast: true },
  pipeline: blockGlitchPipeline,
  needsFrame: () => true,
  ready: () => null,
  Settings: ({ value, onChange, frameUrl }) => (
    <>
      <Field label="Prévia animada" hint={previewHint}>
        <EffectPreview kind="block" frameUrl={frameUrl} settings={value} />
      </Field>
      <SliderField label="Tamanho do bloco" value={value.blockSize} min={8} max={160} step={4} format={pixels} onChange={(blockSize) => onChange({ ...value, blockSize })} />
      <SliderField label="Intensidade do deslocamento" value={value.shift} min={1} max={100} step={1} format={pixels} onChange={(shift) => onChange({ ...value, shift })} />
      <SliderField label="Chance de aplicar" value={value.chance} min={1} max={100} step={1} format={percent} onChange={(chance) => onChange({ ...value, chance })} />
      <FastSwitch checked={value.fast} onChange={(fast) => onChange({ ...value, fast })} />
    </>
  ),
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TOOL_DEFS: Record<ToolId, ToolDefinition<any>> = {
  reverse,
  rsmb,
  "fps-mod": fps,
  qualidade: quality,
  tracking,
  zoom,
  "time-remap": remap,
  "cc-dark": ccDark,
  "smooth-reverse": smoothReverse,
  gelatina,
  "static-morph": staticMorph,
  "glow-cc": glowCc,
  "crimson-cc": crimsonCc,
  "block-glitch": blockGlitch,
};
