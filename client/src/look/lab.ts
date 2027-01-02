// 목표 모습 후보 시험(이 브랜치에서만 쓴다). 주소 뒤 ?look=a|b|c, 없으면 지금 모습 그대로다
import * as THREE from 'three';
import look from '../../../data/look.json';
import looks from '../../../data/looks.json';

type V = number[];
export type Lab = typeof looks.a & { lamp?: number; clear?: number; grass?: V; stars?: number; leaf?: number };
const id = new URLSearchParams(location.search).get('look') ?? location.hash.slice(1);
export const lab = (looks as Record<string, Lab>)[id] ?? null, labOn = !!lab || id === 'now'; // now: 비교용 지금 모습
const v = (a: V) => `vec3(${a.map((n) => n.toFixed(4)).join(', ')})`, f = (n: number) => n.toFixed(4);
// 셰이더 글에서 정해진 곳만 바꾼다. 없는 글을 바꾸려 하면 바로 알린다
const swap = (src: string, list: [string, string][]) => list.reduce((s, [from, to]) => {
  if (!s.includes(from)) throw new Error(`바꿀 곳이 없음: ${from}`);
  return s.replaceAll(from, to);
}, src);

export const labSky = (src: string) => !lab ? src : swap(src, [
  ['vec3(0.018, 0.095, 0.36)', v(lab.sky.zenith)], ['vec3(0.055, 0.24, 0.62)', v(lab.sky.mid)], ['vec3(0.30, 0.52, 0.74)', v(lab.sky.horizon)],
  ['vec3(1.0, 0.62, 0.32), low * (0.10 + 0.62 * pow(s, 6.0))', `${v(lab.sky.glow)}, low * (${f(lab.sky.low[0])} + ${f(lab.sky.low[1])} * pow(s, 4.0))`],
  ['vec3(1.0, 0.70, 0.38), 0.45 *', `${v(lab.sky.glow)}, ${f(lab.sky.halo)} *`],
  ['vec3(1.0, 0.62, 0.30) * (pow(s, 60.0) * 0.45 + pow(s, 400.0) * 1.2)', `${v(lab.sky.sun)} * (pow(s, 60.0) * ${f(lab.sky.amount[0])} + pow(s, 400.0) * ${f(lab.sky.amount[1])})`],
]);
export const labCloud = (src: string) => !lab ? src : swap(src, [
  ['vec3(1.0, 0.78, 0.55) * 1.7', v(lab.cloud.lit)], ['vec3(0.30, 0.34, 0.47)', v(lab.cloud.low)], ['vec3(0.50, 0.60, 0.80)', v(lab.cloud.high)],
  ['smoothstep(0.42, 0.66, big)', `smoothstep(${f(lab.cover[0])}, ${f(lab.cover[1])}, big - ${f(lab.clear ?? 0)} * (1.0 - smoothstep(4.0, 15.0, length(p.xz))))`],
  ...(lab.skin === 'cel' ? [['float powder =', 'direct = mix(direct, smoothstep(0.28, 0.4, direct) * 0.9 + 0.1, 0.7); float powder ='] as [string, string]] : []),
]);
export const labDome = (src: string) => !lab ? src : swap(src, [
  ['vec3(1.0, 0.86, 0.62) * smoothstep(0.99935, 0.9998, s) * 22.0', `${v(lab.disc)} * smoothstep(${f(lab.discSize[0])}, ${f(lab.discSize[1])}, s)${lab.stars ? ' * (0.72 + 0.5 * lump(d.xy * 60.0 + 3.0))' : ''}`],
  ...(lab.stars ? [['c = c * (1.0 - cl.a)', `{ // 별과 은하수
      vec3 q = d * 260.0, i = floor(q); float h = fract(sin(dot(i, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      float way = exp(-pow(dot(d, normalize(vec3(0.62, 0.42, 0.66))) * 3.2, 2.0)), dust = lump(d.xy * 7.0 + d.z * 5.0) * 0.6 + lump(d.xy * 19.0 - d.z * 13.0) * 0.4;
      c += vec3(0.75, 0.88, 1.1) * step(0.992 - way * 0.02, h) * smoothstep(0.36, 0.0, length(fract(q) - 0.5)) * (0.5 + 2.6 * fract(h * 517.0)) * smoothstep(0.01, 0.2, d.y);
      c += vec3(0.05, 0.075, 0.13) * way * smoothstep(0.25, 0.9, dust) * smoothstep(0.0, 0.25, d.y); }
      c = c * (1.0 - cl.a)`] as [string, string]] : []),
]);
export const labWater = (src: string) => !lab ? src : swap(src, [
  ['vec3(0.035, 0.44, 0.42)', v(lab.water.shallow)], ['vec3(0.006, 0.21, 0.27)', v(lab.water.mid)], ['vec3(0.002, 0.060, 0.115)', v(lab.water.deep)],
  ['vec3(0.95, 0.80, 0.66)', v(lab.water.cap)], ['vec3(0.62, 0.74, 0.84) + uSunColor * 0.30', `${v(lab.water.foam)} + uSunColor * ${lab.skin === 'wet' ? '0.06' : '0.30'}`],
  ['g *= mix(0.42, 0.72, vAmp)', `g *= ${f((lab.water as { calm?: number }).calm ?? 1)} * mix(0.42, 0.72, vAmp)`],
  ['mix(90.0, 420.0, farK)', `mix(${f(lab.water.tight[0])}, ${f(lab.water.tight[1])}, farK)`],
  ['vec3(0.015, 0.34, 0.29) *', `${v(lab.water.shallow)} * 0.75 *`],
  ['pow(rl, tight) * 6.0, 3.2) + pow(rl, 40.0) * 0.10', `pow(rl, tight) * 6.0, 3.2) * ${f(lab.water.spark)} + pow(rl, 40.0) * ${f(lab.water.spark * 0.12)}`],
]);
export const labGrade = (src: string) => !lab ? src : swap(src, [
  ['mix(vec3(l), c, 1.06)', `mix(vec3(l), c, ${f(lab.grade.sat)})`], ['(3.0 - 2.0 * c), 0.22)', `(3.0 - 2.0 * c), ${f(lab.grade.curve)})`],
  ['vec3(-0.004, 0.004, 0.016)', v(lab.grade.dark)], ['vec3(0.018, 0.006, -0.014)', v(lab.grade.light)], ['dot(q, q) * 0.38', `dot(q, q) * ${f(lab.grade.vignette)}`],
]);

// 작물 아래쪽은 서로 가려 어둡다. 만화에서는 단색에 가깝게 둔다
export const labRoot = lab && lab.skin !== 'cel' ? 'diffuseColor.rgb *= mix(0.38, 1.06, smoothstep(0.0, 0.6, vRoot));' : '';
export const labGrass = lab?.grass ? `diffuseColor.rgb *= ${v(lab.grass)};` : '';

// 만화의 먹선: 뒤집은 겉면을 화면에서 같은 굵기로 조금 키워 덧그린다
const ink = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'void main(){ vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); p.xy += normalize(n.xy + 1e-5) * min(p.w, 9.0) * vec2(0.0019, 0.0034); gl_Position = p; }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.16, 0.075, 0.07, 1.0); }' });
export const labInk = (root: THREE.Object3D) => {
  if (lab?.skin !== 'cel') return;
  const list: THREE.Mesh[] = [];
  root.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.castShadow) list.push(o); });
  for (const o of list) o.add(new THREE.Mesh(o.geometry, ink));
};

// 세 방향이 같은 자리에서 같은 쪽을 본다
export const labAt = { at: [0.35, 0, 1.2] as [number, number, number], turn: { yaw: 0.2, pitch: 0.02, zoom: 1 } };
// 화면 글자를 치우고, 이 기기에서 한 장면을 그리는 데 걸리는 시간을 재는 단추만 둔다. 그래픽카드가 다 그릴 때까지 기다려 잰다
export const labStage = (draw: () => void, renderer: THREE.WebGLRenderer) => {
  const css = document.createElement('style'), b = document.createElement('button');
  css.textContent = 'body>*:not(canvas):not(#bench){display:none!important}#bench{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);padding:12px 18px;border:0;border-radius:99px;background:rgba(20,26,34,.72);color:#fff;font:700 15px/1.3 system-ui,sans-serif;white-space:nowrap}';
  b.id = 'bench';
  b.textContent = '한 장면 그리는 시간 재기';
  b.onclick = async () => {
    const gl = renderer.getContext(), px = new Uint8Array(4), ms: number[] = [];
    b.textContent = '재는 중…';
    renderer.shadowMap.autoUpdate = true; // 그림자까지 그리는 무거운 장면으로 잰다
    renderer.info.autoReset = false;
    for (let i = 0, from = performance.now(); i < 40 && (i < 7 || performance.now() - from < 12000); i++) {
      await new Promise((r) => requestAnimationFrame(r));
      renderer.shadowMap.needsUpdate = true;
      renderer.info.reset();
      const t = performance.now();
      draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (i > 1) ms.push(performance.now() - t);
    }
    const { calls, triangles } = renderer.info.render;
    b.title = `${calls} ${triangles}`;
    renderer.info.autoReset = true;
    ms.sort((p, q) => p - q);
    b.textContent = `한 장면 ${ms[ms.length >> 1].toFixed(1)}ms (느린 쪽 ${ms[Math.floor(ms.length * 0.95)].toFixed(1)}ms) · ${gl.drawingBufferWidth}×${gl.drawingBufferHeight} · 다시 재기`;
  };
  document.body.append(css, b);
};

if (lab) {
  Object.assign(look, lab.look);
  const C = THREE.ShaderChunk as Record<string, string>, sun = v(new THREE.Vector3().fromArray(lab.look.sunDir).normalize().toArray());
  // 먼 곳일수록 그쪽 하늘색으로 물든다. 해 쪽은 해의 색으로
  C.fog_fragment = swap(C.fog_fragment, [['gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
    vec3 fogTo = fogColor;
    #ifdef STANDARD
      fogTo = mix(fogColor, ${v(lab.fogSun)}, pow(max(dot(normalize(-vViewPosition), normalize((viewMatrix * vec4(${sun}, 0.0)).xyz)), 0.0), 4.0));
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTo, fogFactor);`]]);
  const P = 'lights_physical_pars_fragment';
  if (lab.skin === 'cel') { // 만화 재질: 밝은 곳과 그늘을 두 단으로 가르고 번들거림을 뺀다
    C[P] = swap(C[P], [
      ['float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float dotNL = dot( geometryNormal, directLight.direction ); dotNL = 0.72 * smoothstep( 0.02, 0.1, dotNL ) + 0.28 * smoothstep( 0.55, 0.63, dotNL );'],
      ['reflectedLight.directSpecular += irradiance * specularBRDF', 'reflectedLight.directSpecular += 0.12 * irradiance * specularBRDF'],
    ]);
  }
  // 윤곽에 맺히는 빛: 노을은 해를 마주 볼 때 솜털처럼, 만화는 얇은 흰 띠로, 밤은 달빛으로
  const rim = { real: 'pow(edge, 2.6) * (0.15 + 1.6 * pow(facing, 2.0)) * 0.85', cel: 'smoothstep(0.66, 0.74, edge) * 0.22', wet: 'pow(edge, 3.0) * (0.1 + 1.4 * pow(facing, 2.0)) * 0.5' }[lab.skin]!;
  C.opaque_fragment = `
    #ifdef STANDARD
    { float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition))), facing = max(dot(normalize(-vViewPosition), normalize((viewMatrix * vec4(${sun}, 0.0)).xyz)), 0.0);
      outgoingLight += (diffuseColor.rgb * 0.8 + 0.05) * ${v(lab.look.sunColor)} * ${rim} * smoothstep(-0.35, 0.35, normalize((vec4(normal, 0.0) * viewMatrix).xyz).y); }
    #endif
    ${C.opaque_fragment}`;
  if (lab.skin === 'wet') C.roughnessmap_fragment += '\nroughnessFactor *= 0.52;'; // 이슬에 젖은 밤
  if (lab.skin === 'real') { // 나뭇결·흙·천의 잔무늬를 더해 가까이서도 밋밋하지 않게
    C.roughnessmap_fragment += `
    { vec3 wp = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
      vec3 i = floor(wp * 90.0); float grain = fract(sin(dot(i, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      diffuseColor.rgb *= 1.0 + (grain - 0.5) * 0.16 * (1.0 - smoothstep(2.0, 9.0, length(vViewPosition)));
      roughnessFactor = clamp(roughnessFactor + (grain - 0.5) * 0.25, 0.05, 1.0); }`;
  }
}
