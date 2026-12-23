import React from 'react';
import { Cpu } from 'lucide-react';

export const ShaderPerfDocsPanel: React.FC = React.memo(() => {
  return (
    <div className="space-y-2 bg-[#090b0f]/80 p-2.5 rounded-lg border border-white/25 text-[10px] leading-relaxed">
      <div className="metallic-title-plate font-bold uppercase tracking-wider flex items-center gap-1">
        <Cpu className="w-3 h-3" /> WebGL2 Shader Architecture &amp; GPU Guide
      </div>

      <div className="space-y-1.5 neon-ui opacity-90">
        <p>
          <strong>PMX Material Preservation:</strong> Uses Three.js{' '}
          <code className="neon-cyan">MeshStandardMaterial.onBeforeCompile</code> with{' '}
          <code className="neon-cyan">customProgramCacheKey</code> instead of replacing character materials. Original diffuse maps, PMX toon/sphere textures, alpha cutoffs, bone skinning, and vertex morphs stay intact.
        </p>

        <div className="p-1.5 rounded border border-white/15 bg-[#0d1016] space-y-1">
          <div className="font-bold neon-cyan">Mobile WebGL2 Approximations</div>
          <ul className="list-disc pl-3.5 space-y-0.5 text-[9.5px] opacity-85">
            <li>
              <strong>Skin SSS:</strong> Wrap-diffuse + hemoglobin red terminator bleed + dual GGX lobes (single-pass; avoids blur render targets).
            </li>
            <li>
              <strong>Wet Clearcoat:</strong> Transparent dielectric Fresnel specular + procedural droplet relief that protects original skin saturation.
            </li>
            <li>
              <strong>Hair Anisotropy:</strong> Dual-lobe Kajiya-Kay strand tangent highlights + backlit translucency.
            </li>
            <li>
              <strong>Outlines:</strong> Companion inverted-hull <code className="neon-cyan">SkinnedMesh</code> sharing bone &amp; morph buffers.
            </li>
            <li>
              <strong>Post-FX:</strong> Half-res depth-only SSAO (4-tap IGN) + SSR-lite (max 6 steps) with zero WebGPU dependency.
            </li>
          </ul>
        </div>

        <div className="p-1.5 rounded border border-white/15 bg-[#0d1016] space-y-1">
          <div className="font-bold neon-cyan">Android GPU Cost Matrix (Mali / Adreno / Helio)</div>
          <div className="grid grid-cols-3 gap-1 text-[9px] font-mono">
            <div className="text-emerald-300">LOW COST</div>
            <div className="col-span-2 opacity-85">Toon Ramp, Skin SSS, Hair Aniso, Tone Mapping, Vignette</div>
            <div className="text-amber-300">MEDIUM COST</div>
            <div className="col-span-2 opacity-85">Wet Clearcoat, Ink Outlines, 512/1024 Shadows, Color Grading</div>
            <div className="text-rose-300">HIGH COST</div>
            <div className="col-span-2 opacity-85">HDR RoomEnv IBL, Half-Res SSAO/SSR, 6-Tap DoF, 2048px Shadows</div>
          </div>
        </div>

        <p className="text-[9px] opacity-75">
          <strong>Known Limitations:</strong> Single shadow-casting directional Key light keeps Mali/Helio GPUs within frame budget; Fill/Point/Spot lights illuminate cleanly without extra shadow maps. Reflections use screen-space depth marching + optional baked PMREM HDR environment rather than full raytracing.
        </p>
      </div>
    </div>
  );
});
