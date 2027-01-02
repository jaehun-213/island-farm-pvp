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
C.opaque_fragment = `${LIT}
  { vec3 key = directionalLights[0].color; key /= max(key.r, max(key.g, key.b)) + 1.3;
    float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
    outgoingLight += (diffuseColor.rgb * 0.8 + 0.05) * key * pow(edge, 2.6) * (0.15 + 1.6 * pow(${facing}, 2.0)) * smoothstep(-0.35, 0.35, (vec4(normal, 0.0) * viewMatrix).y); }
#endif
${C.opaque_fragment}`;

// 3. 둘레를 비추는 등불 네 개(자리와 세기). 켜진 것이 없으면 계산하지 않아 낮에는 공짜다
export const lamps = new Float32Array(16);
for (const s of [THREE.ShaderLib.standard, THREE.ShaderLib.physical]) s.uniforms.uLamps = { value: lamps };
C.lights_pars_begin += '\n#ifdef STANDARD\n  uniform vec4 uLamps[4];\n#endif\n';
C.lights_fragment_end += `
#ifdef STANDARD
  for (int i = 0; i < 4; i++) if (uLamps[i].w > 0.0) {
    vec3 to = (viewMatrix * vec4(uLamps[i].xyz, 1.0)).xyz + vViewPosition; float far = length(to), fade = saturate(1.0 - far / ${day.lamp.reach.toFixed(1)});
    reflectedLight.directDiffuse += material.diffuseColor * vec3(1.0, 0.66, 0.3) * uLamps[i].w * fade * fade / (1.0 + far * 0.8) * max(dot(normal, to / far) * 0.75 + 0.25, 0.0);
  }
#endif
`;

// 그림자를 그리는 둘레 끝에서 뚝 끊기지 않고 서서히 사라진다
const faded = 'mix( 1.0, shadow, shadowIntensity )';
if (!C.shadowmap_pars_fragment.includes(faded)) throw new Error('three.js의 그림자 계산이 바뀌었다');
C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replaceAll(faded, 'mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.42, 0.5, max( abs( shadowCoord.x - 0.5 ), abs( shadowCoord.y - 0.5 ) ) ) ) )');

// 4. 나뭇결·흙·천의 잔무늬. 물건에 붙어 함께 움직이고, 화소보다 작아지면 사라져 자글거리지 않는다
const grain = '\n#ifdef STANDARD\n  varying vec3 vGrain;\n#endif\n';
C.uv_pars_vertex += grain;
C.roughnessmap_pars_fragment += grain;
C.begin_vertex += '\n#ifdef STANDARD\n  vGrain = position * 90.0;\n#endif\n';
C.roughnessmap_fragment += `
#ifdef STANDARD
  { vec3 w = fwidth(vGrain); float some = 1.0 - smoothstep(0.35, 0.9, max(w.x, max(w.y, w.z)));
    if (some > 0.0) {
      float n = fract(sin(dot(floor(vGrain), vec3(12.9898, 78.233, 37.719))) * 43758.5453) - 0.5;
      diffuseColor.rgb *= 1.0 + n * 0.16 * some;
      roughnessFactor = clamp(roughnessFactor + n * 0.25 * some, 0.05, 1.0);
    } }
#endif
`;
