import * as THREE from 'three';
import { shared } from './common';

// 알갱이 효과 한 묶음: 물보라, 흙먼지, 수확 반짝임. 자리를 돌려 쓴다
type Puff = { at: THREE.Vector3; count: number; color: THREE.ColorRepresentation; size: number; speed: number; up: number; life: number; gravity: number; spread?: number; push?: { x: number; z: number }; grow?: number; thin?: number }; // grow: 사라질 때까지 퍼지는 배수, thin: 옅기
export const createPuffs = (scene: THREE.Scene, max = 700) => {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const born = new Float32Array(max), more = new Float32Array(max * 2); // more: 모양 씨앗, 바닥 높이
  const vel = new Float32Array(max * 3), life = new Float32Array(max), full = new Float32Array(max), grav = new Float32Array(max), wide = new Float32Array(max), thin = new Float32Array(max);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('more', new THREE.BufferAttribute(more, 2));
  const uniforms = { uScale: { value: 700 }, uDim: shared.uDim, uSunColor: shared.uSunColor };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 tint; attribute float size; attribute vec2 more; uniform float uScale; varying vec4 vC; varying vec3 vH; void main(){ vC = tint; vec4 m = modelViewMatrix * vec4(position, 1.0), near = m; near.xyz *= 1.0 - min(size * 0.5 / max(-m.z, 0.3), 0.5) * step(more.x, 1.05); gl_Position = projectionMatrix * near;
      gl_PointSize = min(size * uScale / max(-m.z, 0.3), 90.0);
      vH = vec3(position.y - more.y, gl_PointSize * -m.z * 2.0 / (uScale * projectionMatrix[1][1]), more.x * 6.283); }`,
    // 먼지와 연기는 솜처럼 뭉게지고 위가 밝다. 물방울과 흙덩이는 점 하나에 크기가 다른 알 여섯이 흩어진다(똑같은 동그라미가 되풀이되지 않게). 땅에 닿는 아래쪽은 부드럽게 지운다(직선으로 잘려 보이지 않게)
    fragmentShader: `varying vec4 vC; varying vec3 vH; uniform float uDim; uniform vec3 uSunColor;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
      float n(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
      void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0, soft = step(vH.z, 6.5), k = 0.5;
      if (soft > 0.5) { vec2 s = q * 4.2 + vH.z * 9.0; k = n(s) * 0.65 + n(s * 2.3 + 7.0) * 0.35; }
      float a = vC.a * (1.0 - smoothstep(mix(0.45, 0.05, soft), 1.0, d + (k - 0.5) * 1.1)) * (1.0 - smoothstep(0.85, 1.0, d)) * smoothstep(0.0, 0.05, vH.x - q.y * vH.y);
      if (soft < 0.5) { a = 0.0; for (int i = 0; i < 6; i++) { float s = float(i) + vH.z * 7.0, r = 0.03 + 0.13 * pow(h(vec2(s, 3.0)), 2.0), t = h(vec2(s, 5.0)) * 6.283; a = max(a, 1.0 - smoothstep(r * 0.5, r, length(q * vec2(1.25, 0.85) - vec2(cos(t), sin(t)) * (0.4 - r) * sqrt(h(vec2(s, 8.0)))))); } a *= vC.a; }
      if (a < 0.01) discard;
      vec3 sun = uSunColor / max(uSunColor.r, max(uSunColor.g, uSunColor.b)); // 그 시각의 햇빛을 받은 색이다
      gl_FragColor = vec4(vC.rgb * (0.3 + 0.7 * sun) * (1.0 - q.y * 0.35 + (k - 0.5) * 0.25) * uDim, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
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
      vel.set([Math.cos(a) * p.speed * s + (p.push?.x ?? 0), p.up * (0.45 + Math.random() * 0.75), Math.sin(a) * p.speed * s + (p.push?.z ?? 0)], next * 3);
      col.set([c.r, c.g, c.b, 0], next * 4);
      size[next] = born[next] = p.size * (0.5 + Math.random());
      more.set([Math.random() + (p.gravity < 2 ? 0 : 1.1), Math.min(0, p.at.y)], next * 2); // 1보다 크면 물방울·흙덩이
      [wide[next], thin[next]] = [p.grow ?? 0.9, p.thin ?? 1];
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
      const left = Math.max(0, life[i] / full[i]);
      if (grav[i] < 2) size[i] = born[i] * (0.6 + wide[i] * (1 - left)); // 가벼운 먼지와 연기는 퍼지며 옅어지고, 물방울과 흙덩이는 그대로다
      col[i * 4 + 3] = Math.min(1, (1 - left) * 12 + 0.25) * left * 0.85 * thin[i];
    }
    geo.attributes.position.needsUpdate = geo.attributes.tint.needsUpdate = geo.attributes.size.needsUpdate = geo.attributes.more.needsUpdate = true;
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
