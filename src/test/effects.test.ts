import { describe, expect, it } from "vitest";

import { TOOLS } from "@/lib/tools";
import { validateDuration } from "@/lib/video/limits";
import { VIDEO_ENCODE } from "@/lib/video/pipelines/context";
import {
  blockGlitchFilter,
  crimsonFilters,
  glowGraph,
  staticMorphFilters,
} from "@/lib/video/pipelines/effects";

describe("new effect tools", () => {
  it.each(["static-morph", "glow-cc", "crimson-cc", "block-glitch"] as const)(
    "%s accepts 60 seconds and rejects 61 seconds",
    (tool) => {
      expect(validateDuration(tool, 60)).toBeNull();
      expect(validateDuration(tool, 61)).not.toBeNull();
    },
  );

  it("registers exactly fourteen independent tools", () => {
    expect(TOOLS).toHaveLength(14);
  });

  it("Static Morph applies temporal noise and real band displacement", () => {
    const filters = staticMorphFilters({ noise: 40, morph: 50, fast: true }).join(",");
    expect(filters).toContain("noise=alls=22:allf=t+u");
    expect(filters).toContain("geq=");
    expect(filters).toContain("0.023*W*sin");
  });

  it("Static Morph skips expensive pixel processing when morph is zero", () => {
    expect(staticMorphFilters({ noise: 20, morph: 0, fast: true }).join(",")).not.toContain("geq=");
  });

  it("Glow CC uses the chosen Gaussian radius and screen-blend strength", () => {
    const graph = glowGraph({ radius: 12, intensity: 35, fast: true }, "scale=640:360");
    expect(graph).toContain("gblur=sigma=6");
    expect(graph).toContain("all_mode=screen:all_opacity=0.263");
  });

  it("Crimson CC adds 40 levels to red at intensity 50 with linear contrast and brightness", () => {
    const filters = crimsonFilters({ red: 50, contrast: 1.2, brightness: -0.03, fast: true }).join(
      ",",
    );
    expect(filters).toContain("eq=contrast=1.2:brightness=-0.03");
    expect(filters).toContain("min(val+40,255)");
  });

  it("Block Glich uses the chosen block size, displacement and chance", () => {
    const filter = blockGlitchFilter({ blockSize: 64, shift: 30, chance: 40, fast: true });
    expect(filter).toContain("floor(X/64)");
    expect(filter).toContain("floor(Y/64)");
    expect(filter).toContain("*2*30*lt");
    expect(filter).toContain(",0.4)");
  });

  it("uses the faster encoder without lowering the CRF 18 quality target", () => {
    expect(VIDEO_ENCODE.join(" ")).toContain("-preset superfast");
    expect(VIDEO_ENCODE.join(" ")).toContain("-crf 18");
  });
});
