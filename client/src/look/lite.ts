import './surface';
import * as THREE from 'three';

// 그래픽카드 없이 돌아가는 PC(소프트웨어 렌더링)인지 시작할 때 한 번 알아본다. 그런 곳에서는 재질과 모양을 가볍게 만든다
const asked = new URLSearchParams(location.search).get('q');
export const gpu = asked ? '' : (() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return 'software';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
})();
export const LITE = asked ? asked === 'min' : /swiftshader|llvmpipe|software|basic render/i.test(gpu);
let detail = 1; // 멀리 서는 상대 캐릭터를 만드는 동안만 낮춘다
export const withDetail = <T>(k: number, make: () => T) => {
  detail = k;
  try { return make(); } finally { detail = 1; }
};
export const seg = (n: number, least = 5) => (LITE ? Math.max(least, Math.round(n * 0.42)) : detail < 1 ? Math.max(least, Math.round(n * detail)) : n);

// 기본 재질. 가벼운 모드에서는 반사 계산이 없는 재질을 쓴다
export const std = (p: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => {
  if (!LITE) return new THREE.MeshStandardMaterial(p);
  const { roughness: _r, metalness: _m, ...rest } = p;
  return new THREE.MeshLambertMaterial(rest as THREE.MeshLambertMaterialParameters) as unknown as THREE.MeshStandardMaterial;
};
