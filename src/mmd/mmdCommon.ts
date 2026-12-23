import type * as THREE from 'three';

/** Standard MikuMikuDance world-unit to Three.js meter scale (1 PMX unit = 0.08 m). */
export const MMD_SCALE = 0.08;

/** Single source of truth for mobile/low-end runtime detection across all engine subsystems. */
export function detectIsMobileRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return window.innerWidth < 820 || /Android|Mobile|Mali|Helio|Adreno|PowerVR/i.test(ua);
}

/** Safe finite numeric clamp with fallback value. */
export function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/** Normalize a relative texture path into a lowercase POSIX key. */
export function normalizeTexPath(path: string): string {
  return path.replace(/\\+/g, '/').normalize('NFKC').toLowerCase().trim();
}

/** Extract the normalized filename portion of a texture path. */
export function normalizeTexKey(path: string): string {
  return normalizeTexPath(path).split('/').pop()?.trim() || '';
}

/** True when any texture reference segment resolves to "screen.bmp" (case-insensitive, ignoring folder path). */
export function isLiveScreenTexturePath(texPath?: string | null): boolean {
  if (!texPath) return false;
  const cleaned = texPath.replace(/^["']|["']$/g, '').trim();
  if (!cleaned) return false;
  const segments = cleaned.split('*');
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i].trim();
    if (!seg) continue;
    const base = seg.replace(/\\+/g, '/').split('/').pop()?.normalize('NFKC').trim().toLowerCase() || '';
    if (base === 'screen.bmp') return true;
  }
  return false;
}

/** Case/slash/stem-tolerant lookup for PMX/PMD/DirectX texture maps. */
export function findTextureInMap(
  texPath: string,
  textureMap: Map<string, THREE.Texture>
): THREE.Texture | null {
  if (!texPath) return null;
  const full = texPath
    .replace(/^["']|["']$/g, '')
    .replace(/\\+/g, '/')
    .replace(/^(?:\.\.?\/)+/, '')
    .normalize('NFKC')
    .toLowerCase()
    .trim();
  if (!full) return null;
  const exact = textureMap.get(full);
  if (exact) return exact;
  const base = full.split('/').pop() || '';
  if (base) {
    const byBase = textureMap.get(base);
    if (byBase) return byBase;
  }
  for (const [k, v] of textureMap.entries()) {
    const kn = normalizeTexPath(k);
    if (kn === base || kn.endsWith('/' + base) || kn.endsWith(full)) return v;
  }
  const stem = base.replace(/\.[^.]+$/, '');
  if (stem) {
    for (const [k, v] of textureMap.entries()) {
      const kBase = normalizeTexPath(k).split('/').pop() || '';
      const kStem = kBase.replace(/\.[^.]+$/, '');
      if (kStem === stem) return v;
    }
  }
  return null;
}
