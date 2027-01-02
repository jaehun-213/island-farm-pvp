import * as THREE from 'three';
import day from '../../../data/day.json';

// three.js의 기본 재질에 네 가지를 얹는다. 모든 재질이 만들어지기 전에 한 번만 고친다(그래서 lite.ts가 먼저 부른다)
const C = THREE.ShaderChunk as Record<string, string>;
const LIT = '#if defined(STANDARD) && NUM_DIR_LIGHTS > 0';
// 해(달)는 그림자를 만드는 빛이라 늘 첫 번째다. 하늘·그림자·안개·윤곽이 모두 이 방향을 읽는다
const facing = 'max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0)';
const mix = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
if (!C.fog_fragment.includes(mix)) throw new Error('three.js의 안개 계산이 바뀌었다');

// 1. 먼 곳은 그쪽 하늘색으로 물든다. 해 쪽은 해의 색으로
C.fog_fragment = C.fog_fragment.replace(mix, `vec3 fogTo = fogColor;
  ${LIT}
    fogTo = mix(fogColor, directionalLights[0].color * 0.139, pow(${facing}, 4.0) * min(1.0, dot(directionalLights[0].color, vec3(1.0))));
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTo, fogFactor);`);

// 2. 빛을 마주 볼 때 윤곽에 솜털처럼 맺히는 빛. 빛이 꺼지면 함께 사라진다
C.opaque_fragment = `${LIT.replace('#if ', '#if !defined(PLAIN) && ')}
  { vec3 key = directionalLights[0].color; key /= max(key.r, max(key.g, key.b)) + 1.3;
    float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
    outgoingLight += (diffuseColor.rgb * 0.8 + 0.05) * key * pow(edge, 2.6) * (0.15 + 1.6 * pow(${facing}, 2.0)) * smoothstep(-0.35, 0.35, (vec4(normal, 0.0) * viewMatrix).y); }
#endif
${C.opaque_fragment}`;

// 3. 둘레를 비추는 등불 여섯 개(자리와 세기). 켜진 것이 없으면 계산하지 않아 낮에는 공짜다
export const lamps = new Float32Array(24);
for (const s of [THREE.ShaderLib.standard, THREE.ShaderLib.physical]) s.uniforms.uLamps = { value: lamps };
C.lights_pars_begin += '\n#ifdef STANDARD\n  uniform vec4 uLamps[6];\n#endif\n';
C.lights_fragment_end += `
#ifdef STANDARD
  for (int i = 0; i < 6; i++) if (uLamps[i].w > 0.0) {
    vec3 to = (viewMatrix * vec4(uLamps[i].xyz, 1.0)).xyz + vViewPosition; float far = length(to), fade = saturate(1.0 - far / ${day.lamp.reach.toFixed(1)});
    reflectedLight.directDiffuse += material.diffuseColor * vec3(1.0, 0.66, 0.3) * uLamps[i].w * fade * fade / (1.0 + far * 0.8) * max(dot(normal, to / far) * 0.75 + 0.25, 0.0);
  }
#endif
`;

// 그림자: 둘레 가까이는 첫 번째 지도(움직이는 것까지), 그 밖은 두 번째 지도(섬에 서 있는 것)로 읽고 끝에서 서서히 섞는다.
// 두 번째 지도는 보조 조명이 들고만 있다(main.ts의 fill). 그 빛 자체에는 그림자가 없다.
// 가장자리는 이웃 칸을 삼각형 무게로 섞어 흐린다(three.js의 점 흩뿌리기는 멈춘 화면에 점무늬가 남는다)
const read = '#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )';
const from = C.lights_fragment_begin.indexOf(read), to = C.lights_fragment_begin.indexOf('#endif', from);
if (from < 0 || !C.shadowmap_pars_fragment.includes('sampler2DShadow directionalShadowMap')) throw new Error('three.js의 그림자 계산이 바뀌었다');
C.lights_fragment_begin = `${C.lights_fragment_begin.slice(0, from)}#if defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 0
    { vec3 a = vDirectionalShadowCoord[0].xyz, dx = dFdx(a), dy = dFdy(a);
      if (directLight.visible && receiveShadow && dot(geometryNormal, directLight.direction) > 0.0) directLight.color *= sunlit(a, dx, dy); } // 빛을 등진 면은 어차피 어두우니 그림자를 읽지 않는다
    ${C.lights_fragment_begin.slice(to)}`;
// 보조 조명은 그늘을 밝히기만 한다. 반짝임까지 만들면 해가 둘로 보인다
const both = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', last = C.lights_fragment_begin.indexOf(both, C.lights_fragment_begin.indexOf('sunlit('));
if (last < 0) throw new Error('three.js의 조명 계산이 바뀌었다');
C.lights_fragment_begin = `${C.lights_fragment_begin.slice(0, last)}
    #if defined( STANDARD ) && UNROLLED_LOOP_INDEX > 0
    reflectedLight.directDiffuse += saturate(dot(geometryNormal, directLight.direction)) * directLight.color * BRDF_Lambert(material.diffuseContribution);
    #else
    ${both}
    #endif${C.lights_fragment_begin.slice(last + both.length)}`;
C.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  // tilt: 면이 빛에 기운 정도. 이웃 칸은 그 칸에서 면이 있을 깊이와 견준다(같은 깊이와 견주면 기운 면이 제 그림자에 줄무늬로 가려진다)
  float tent(sampler2DShadow map, vec2 size, vec3 at, float wide, vec2 tilt) {
    vec2 p = at.xy * size, o = floor(p + 0.5), f = p + 0.5 - o; o = (o - 0.5) / size;
    at.z -= dot(at.xy - o, tilt) + dot(abs(tilt), 0.5 / size); tilt /= size;
    #define LIT(x, y) textureLod(map, vec3(o + vec2(x, y) / size, at.z + dot(vec2(x, y), tilt)), 0.0)
    if (wide < 2.0) {
      vec2 a = 3.0 - 2.0 * f, b = 1.0 + 2.0 * f, u = (2.0 - f) / a - 1.0, v = f / b + 1.0;
      return (a.x * a.y * LIT(u.x, u.y) + b.x * a.y * LIT(v.x, u.y) + a.x * b.y * LIT(u.x, v.y) + b.x * b.y * LIT(v.x, v.y)) / 16.0;
    }
    vec2 a = 4.0 - 3.0 * f, c = 1.0 + 3.0 * f, u = (3.0 - 2.0 * f) / a - 2.0, v = (3.0 + f) / 7.0, w = f / c + 2.0;
    return (a.x * a.y * LIT(u.x, u.y) + 7.0 * a.y * LIT(v.x, u.y) + c.x * a.y * LIT(w.x, u.y)
      + 7.0 * (a.x * LIT(u.x, v.y) + 7.0 * LIT(v.x, v.y) + c.x * LIT(w.x, v.y))
      + a.x * c.y * LIT(u.x, w.y) + 7.0 * c.y * LIT(v.x, w.y) + c.x * c.y * LIT(w.x, w.y)) / 144.0;
  }
  float sunlit(vec3 a, vec3 dx, vec3 dy) {
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 tilt = abs(det) < 1e-14 ? vec2(0.0) : vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det;
    tilt *= min(1.0, 2.3 / max(length(tilt), 1e-6)); // 빛과 거의 나란한 면(80도)부터는 더 기울이지 않는다
    float far = smoothstep(0.42, 0.495, max(abs(a.x - 0.5), abs(a.y - 0.5))), lit = 1.0;
    if (far < 1.0) { a.z = min(a.z + directionalLightShadows[0].shadowBias, 1.0); lit = mix(tent(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, a, directionalLightShadows[0].shadowRadius, tilt), 1.0, far); }
    #if NUM_DIR_LIGHT_SHADOWS > 1
      if (far > 0.0) { vec3 b = vDirectionalShadowCoord[1].xyz; b.z = min(b.z + directionalLightShadows[1].shadowBias, 1.0);
        if (max(abs(b.x - 0.5), abs(b.y - 0.5)) < 0.495) lit -= far * (1.0 - tent(directionalShadowMap[1], directionalLightShadows[1].shadowMapSize, b, 1.0, vec2(0.0))); }
    #endif
    return lit;
  }
#endif
`;

// 4. 나뭇결·흙·천의 잔무늬. 물건에 붙어 함께 움직이고, 화소보다 작아지면 사라져 자글거리지 않는다
const grain = '\n#ifdef STANDARD\n  varying vec3 vGrain;\n#endif\n';
C.uv_pars_vertex += grain;
C.roughnessmap_pars_fragment += `${grain}
#ifdef STANDARD
  vec4 dice(vec4 n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); } // 정수마다 아무렇게나 뽑은 수. sin으로 뽑는 것보다 가볍다
  float mottle(vec3 p) { // 부드러운 얼룩 0~1
    vec3 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f);
    vec4 n = i.x + vec4(0.0, 157.0, 113.0, 270.0) + dot(i.yz, vec2(157.0, 113.0));
    n = mix(dice(n), dice(n + 1.0), f.x);
    n.xy = mix(n.xz, n.yw, f.y); return mix(n.x, n.y, f.z);
  }
  // 결의 높낮이(m)만큼 면을 기울인다(화면에서 이웃한 화소와의 차이로 계산)
  vec3 relief(vec3 n, float high, float side) {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), a = cross(dy, n), b = cross(n, dx); float k = dot(dx, a) * side;
    return normalize(abs(k) * n - sign(k) * (dFdx(high) * a + dFdy(high) * b) + 1e-12);
  }
#endif
`;
C.begin_vertex += '\n#ifdef STANDARD\n  vGrain = position * 90.0;\n#endif\n';
C.roughnessmap_fragment += `
#ifdef STANDARD
  { vec3 w = fwidth(vGrain); float some = 1.0 - smoothstep(0.35, 0.9, max(w.x, max(w.y, w.z)));
    if (some > 0.0) {
      float n = mottle(vGrain) - 0.5;
      diffuseColor.rgb *= 1.0 + n * 0.16 * some;
      roughnessFactor = clamp(roughnessFactor + n * 0.25 * some, 0.05, 1.0);
    } }
#endif
`;
