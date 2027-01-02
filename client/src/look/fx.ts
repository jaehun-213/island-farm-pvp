import * as THREE from 'three';
import { shared } from './common';

// 알갱이 효과 한 묶음: 물보라, 흙먼지, 수확 반짝임. 자리를 돌려 쓴다
type Puff = { at: THREE.Vector3; count: number; color: THREE.ColorRepresentation; size: number; speed: number; up: number; life: number; gravity: number; spread?: number };
export const createPuffs = (scene: THREE.Scene, max = 700) => {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const vel = new Float32Array(max * 3), life = new Float32Array(max), full = new Float32Array(max), grav = new Float32Array(max);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const uniforms = { uScale: { value: 700 }, uDim: shared.uDim };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec4 tint; attribute float size; uniform float uScale; varying vec4 vC; void main(){ vC = tint; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(size * uScale / max(-m.z, 0.3), 90.0); }',
    fragmentShader: 'varying vec4 vC; uniform float uDim; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = vC.a * (1.0 - smoothstep(0.35, 1.0, r)); if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb * uDim, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  points.frustumCulled = false;
  points.renderOrder = 8;
  scene.add(points);
  let next = 0;
  const c = new THREE.Color();
  const burst = (p: Puff) => {
    c.set(p.color);
    for (let k = 0; k < p.count; k++, next = (next + 1) % max) {
      const a = Math.random() * 6.283, s = Math.random(), sp = p.spread ?? 0.1;
      pos.set([p.at.x + (Math.random() - 0.5) * sp, p.at.y, p.at.z + (Math.random() - 0.5) * sp], next * 3);
      vel.set([Math.cos(a) * p.speed * s, p.up * (0.45 + Math.random() * 0.75), Math.sin(a) * p.speed * s], next * 3);
      col.set([c.r, c.g, c.b, 1], next * 4);
      size[next] = p.size * (0.5 + Math.random());
      life[next] = full[next] = p.life * (0.6 + Math.random() * 0.6);
      grav[next] = p.gravity;
    }
  };
  const update = (dt: number, height: number) => {
    uniforms.uScale.value = height;
    for (let i = 0; i < max; i++) {
      if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
      life[i] -= dt;
      vel[i * 3 + 1] -= grav[i] * dt;
      for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
      col[i * 4 + 3] = Math.max(0, life[i] / full[i]) * 0.85;
    }
    geo.attributes.position.needsUpdate = geo.attributes.tint.needsUpdate = geo.attributes.size.needsUpdate = true;
  };
  return { burst, update };
};

// 공기 중 알갱이: 꽃가루(내 섬), 모래 먼지, 재, 눈. 색과 움직임은 장소 분위기(data/places.json)에서
export const createMotes = (scene: THREE.Scene, count: number) => {
  const p = new Float32Array(count * 3);
  for (let i = 0; i < p.length; i++) p[i] = Math.random();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uDot; uniform vec3 uPlayer, uMoteMove; varying float vA; void main(){
      vec3 box = vec3(13.0, 3.2, 13.0);
      vec3 q = position * box + uTime * uMoteMove * (0.7 + 0.6 * position.zxy) + vec3(0.0, sin(uTime * 0.4 + position.x * 30.0) * 0.25, 0.0);
      q = mod(q - vec3(uPlayer.x, 0.0, uPlayer.z), box) - vec3(6.5, 0.0, 8.0) + vec3(uPlayer.x, 0.15, uPlayer.z);
      vA = 0.35 + 0.65 * sin(uTime * (0.8 + position.y) + position.z * 40.0);
      vec4 m = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = max(clamp(26.0 / -m.z, 1.5, 7.0) * uDot, 1.0); }`,
    fragmentShader: 'varying float vA; uniform vec3 uMote; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uMote, max(vA, 0.0) * 0.55 * (1.0 - smoothstep(0.1, 1.0, r)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  pts.frustumCulled = false;
  pts.renderOrder = 9;
  scene.add(pts);
};
