import type { ShaderParams } from '../types';

export interface WetCoatTuningFields {
  clearcoat: number;
  glossiness: number;
  specularIntensity: number;
  rimIntensity: number;
  aoStrength: number;
  exposure: number;
  saturation: number;
  contrast: number;
  lightAzimuth: number;
  lightElevation: number;
  keyLightTint: string;
  metallic: number;
}

export const WET_COAT_USER_DEFAULTS: WetCoatTuningFields = {
  clearcoat: 0,
  glossiness: 0.94,
  specularIntensity: 1.35,
  rimIntensity: 0,
  aoStrength: 1.44,
  exposure: 0.52,
  saturation: 2.1,
  contrast: 1.06,
  lightAzimuth: 28,
  lightElevation: 44,
  keyLightTint: '#fff5ea',
  metallic: 0.08,
};

export const WET_COAT_FACTORY_DEFAULTS: WetCoatTuningFields = {
  clearcoat: 0.82,
  glossiness: 0.78,
  specularIntensity: 1,
  rimIntensity: 0.4,
  aoStrength: 0.48,
  exposure: 0.88,
  saturation: 1.12,
  contrast: 1.06,
  lightAzimuth: 28,
  lightElevation: 44,
  keyLightTint: '#fff5ea',
  metallic: 0.08,
};

export const WET_COAT_LIGHTING_DEFAULTS = {
  toneMappingExposure: 0.9,
  envReflectionIntensity: 0.42,
  keyLightIntensity: 3,
  keyLightColor: '#fff6ed',
  rimLightIntensity: 2.45,
  rimLightColor: '#dbeafe',
  fillLightIntensity: 2,
  spotLightIntensity: 8,
  spotLightAngle: 1.2,
  spotLightColor: '#fffbf5',
} as const;

export const WET_COAT_VERTEX_PARS = `
varying vec3 vWetRestPos;
varying vec3 vWetLocalNorm;
`;

export const WET_COAT_FRAGMENT_PARS = `
uniform vec3 uLightDirView;
uniform float uSaturation;
uniform float uContrast;
uniform float uRimIntensity;
uniform float uSpecularIntensity;
uniform float uWetClearcoat;
uniform float uAoStrength;
uniform float uExposure;
varying vec3 vWetRestPos;
varying vec3 vWetLocalNorm;
`;

// Exact Wet Coat post-PBR injection immediately after #include <opaque_fragment>
export const WET_COAT_FRAGMENT_POST = `
#include <opaque_fragment>
if (uMaskOutputMode > 0.5) {
  if (diffuseColor.a < 0.08) discard;
  gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0);
  return;
}
{
  vec3 nView = normal;
  vec3 vDir = normalize(vViewPosition);
  vec3 lDir = uLightDirView;
  float ndotl = clamp(dot(nView, lDir), -1.0, 1.0);
  float ndotv = clamp(dot(nView, vDir), 0.0, 1.0);

  float rimTerm = 0.0;
  if (uRimIntensity > 0.001) {
    float invNdv = max(0.0, 1.0 - ndotv);
    rimTerm = invNdv * invNdv * sqrt(invNdv) * uRimIntensity;
  }

  // Micro-cavity AO darkening in folds & underside normals
  if (uAoStrength > 0.001) {
    float cavity = clamp(0.5 + 0.5 * nView.y, 0.0, 1.0);
    gl_FragColor.rgb *= mix(1.0, mix(0.58, 1.02, cavity), clamp(uAoStrength, 0.0, 1.5) * 0.52);
  }

  float specGain = clamp(uSpecularIntensity, 0.0, 2.5);

  // Wet Clearcoat (tight glossy specular + grazing satin Fresnel without chalky white blowout)
  vec3 hVec = normalize(lDir + vDir);
  float coatSpec = pow(max(0.0001, dot(nView, hVec)), mix(32.0, 128.0, clamp(uWetClearcoat * 0.65, 0.0, 1.0)));
  float fresnel = pow(max(0.0001, 1.0 - ndotv), 3.6);
  gl_FragColor.rgb += vec3(0.90, 0.95, 1.0) * (coatSpec * 0.34 * specGain + fresnel * 0.12) * uWetClearcoat;

  // Subtle Rim Kicker (separates silhouette cleanly without bleaching the model white)
  gl_FragColor.rgb += mix(gl_FragColor.rgb, vec3(0.90, 0.94, 1.0), 0.28) * rimTerm * 0.22;

  gl_FragColor.rgb *= clamp(uExposure, 0.45, 1.85);

  // Contrast & Saturation Grade (pivot around linear mid-gray 0.18 so shadows stay rich)
  float lumaOut = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor.rgb = mix(vec3(lumaOut), gl_FragColor.rgb, clamp(uSaturation, 0.0, 2.5));
  gl_FragColor.rgb = (gl_FragColor.rgb - 0.18) * clamp(uContrast, 0.5, 2.0) + 0.18;
  gl_FragColor.rgb = max(gl_FragColor.rgb, vec3(0.0));
}
`;

export function buildWetCoatDefaultShaderParams(
  baseDefaults: ShaderParams,
  preset: 'user' | 'factory' = 'user'
): ShaderParams {
  const src = preset === 'factory' ? WET_COAT_FACTORY_DEFAULTS : WET_COAT_USER_DEFAULTS;
  return {
    ...baseDefaults,
    clearcoat: src.clearcoat,
    glossiness: src.glossiness,
    specularIntensity: src.specularIntensity,
    rimIntensity: src.rimIntensity,
    aoStrength: src.aoStrength,
    exposure: src.exposure,
    saturation: src.saturation,
    contrast: src.contrast,
    lightAzimuth: src.lightAzimuth,
    lightElevation: src.lightElevation,
    keyLightTint: src.keyLightTint,
    metallic: src.metallic,
    outlineEnabled: false,
  };
}
