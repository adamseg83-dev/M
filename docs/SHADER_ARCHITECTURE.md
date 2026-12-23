# Modular Mobile MMD Rendering & Shader System Architecture

## 1. Engine & Pipeline Overview
- **Runtime**: Three.js (`three@^0.187.0`) targeting **WebGL2 / WebGL1** (no WebGPU required).
- **Material Preservation**: Character materials stay as `THREE.MeshStandardMaterial` enhanced via `onBeforeCompile` and `customProgramCacheKey` (`src/mmd/ShaderLibrary.ts`), preserving original PMX/PMD diffuse textures, alpha masks, toon textures, sphere maps (`SPH` add / `SPA` multiply), skinning matrices, and vertex morph targets.
- **Configuration & Persistence**: All layer settings live in `AdvancedRenderConfig` (`src/mmd/AdvancedRenderConfig.ts`) and per-slot overrides in `MaterialSlotOverride`, persisted across reloads via `SettingsVault.ts` (schema v13 + IndexedDB) and `saveModelChanges` (`src/mmd/AssetCache.ts`).

## 2. Verified Three.js & WebGL2 APIs Used
- `THREE.MeshStandardMaterial.onBeforeCompile` + `customProgramCacheKey`: Injects modular shader chunks into Three.js lighting/output hooks (`#include <roughnessmap_fragment>`, `#include <normal_fragment_maps>`, `#include <lights_fragment_end>`, `#include <dithering_fragment>`).
- `THREE.PMREMGenerator` + `RoomEnvironment` (`three/examples/jsm/environments/RoomEnvironment.js`): Lazy-bakes a procedural studio HDR environment texture when `hdrEnvEnabled` is active, disposed cleanly on engine teardown.
- `EffectComposer` + `RenderPass` + `ShaderPass` (`three/examples/jsm/postprocessing/*`):
  - Conditional `THREE.DepthTexture(..., THREE.UnsignedIntType)` (`NearestFilter`) attached only when DoF, SSAO-lite, or SSR-lite is active, with `samples: 0` on `WebGLRenderTarget` to guarantee WebGL2 framebuffer completeness on mobile GPUs.
  - Selectable render target precision (`UnsignedByteType` fast RGBA8 vs `HalfFloatType` HDR).
- Companion `THREE.SkinnedMesh` outline hull (`createOutlineShaderMaterial`): Shares `geometry`, `skeleton`, and `morphTargetInfluences` with vertex-normal extrusion along inverted triangles (`THREE.BackSide`).

## 3. Shader Subsystems & Real-Time Approximations
1. **Advanced Skin (`buildAdvancedLayersCode`)**:
   - **Approximation**: Wrap-diffuse hemisphere lighting + hemoglobin red terminator scatter bleed + dual-lobe GGX/Smith specular + grazing Fresnel + 64×64 tileable micro-grain normal perturbation + face shadow softening bias.
   - **Why**: Single-pass analytical SSS avoids multi-pass blur buffers that halve fill-rate on mobile GPUs.
2. **Wet Skin & Clearcoat**:
   - **Approximation**: Transparent dielectric Fresnel specular layer + procedural droplet relief over 4 mask modes (`full_body`, `upper_glow`, `sweat_streaks`, `collar_shoulders`) with hue/saturation preservation clamping (`saturationPreserve`, `albedoDarkenLimit`).
3. **Advanced Hair**:
   - **Approximation**: Kajiya-Kay tangent-shifted primary & secondary specular lobes (`anisotropyStrength`, `primaryHighlightShift`, `secondaryLobeShift`, `secondaryLobeTintMix`), backlit strand translucency, Fresnel rim, and strand micro-normal grain.
4. **Anime Toon & Inverted-Hull Outlines**:
   - **Approximation**: Procedural step / soft watercolor / PMX sharp cel ramps, tinted shadow falloff, hybrid PBR-to-cel blend (`hybridPbrMix`), rim lighting, plus distance-faded inverted-hull ink outlines (`createOutlineShaderMaterial`).
5. **Multi-Light Studio Rig**:
   - Key `DirectionalLight` (exclusive shadow-caster, configurable `off`/`512`/`1024`/`2048`), Fill `DirectionalLight`, Back Rim Kicker, Accent `PointLight`, Stage `SpotLight`, floor contact shadow opacity scaling, and optional HDR `RoomEnvironment`.
6. **Mobile Post-Processing (`src/mmd/MobilePostFX.ts`)**:
   - `DualKawaseBloom` (existing 13-property targetable bloom).
   - Half-res `MobileDepthFXPass`: 4-tap Interleaved Gradient Noise SSAO-lite + up-to-6-step screen-space reflection raymarch (`SSR-lite`).
   - `UberPostPass`: 6-tap Golden Angle Bokeh DoF, 4 tone-mapping curves (`aces_filmic`, `neutral_pbr`, `reinhard2`, `cinema_filmic`), 8-parameter Color Grading, and Lens Vignette.

## 4. Known Limitations & Android GPU Cost Breakdown
- **Limitations**:
  - Single shadow-casting Key light only; Fill/Point/Spot lights do not allocate extra shadow maps to stay within Mali/Helio texture-unit and bandwidth budgets.
  - Half-res SSR-lite marches screen-space color + depth (`linearizeDepth` with `highp float`), so off-screen geometry cannot be reflected (falls back gracefully to `RoomEnvironment` IBL).
  - Inverted-hull outlines depend on clean smoothed vertex normals (`outlineWeight` can silence outlines per-material in the Material Inspector).
- **GPU Cost Tiers (Android Mali-G57 / Helio / Adreno)**:
  - **Low**: Toon Ramp, Skin SSS, Hair Anisotropy, Tone Mapping, Vignette (`shaderComplexity: 'minimal'` disables heavy branches).
  - **Medium**: Wet Clearcoat, Inverted-Hull Outlines, 512–1024px Shadows, Color Grading, Point + Spot Accent Lights.
  - **High**: `RoomEnvironment` HDR IBL, Half-Res SSAO/SSR (`MobileDepthFXPass`), 6-Tap DoF, 2048px Shadow Maps.
