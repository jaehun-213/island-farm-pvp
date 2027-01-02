import * as THREE from 'three';

// 한 몸으로 그리기: 팔다리·머리·총처럼 따로 움직이는 조각들을 재질마다 한 덩어리로 묶고, 꼭짓점이 저마다 어느 관절을 따를지 적어 둔다
// (캐릭터 하나를 스무 번 가까이 나눠 그리던 것을 몇 번으로 줄인다. 조각을 따로 그릴 때와 화면은 같다)
export type BodyMat = { body: THREE.MeshStandardMaterial; look: number[] }; // look: 꼭짓점마다 싣는 재질 값(거칠기, 쇠 느낌, 가장자리 빛)
export type Piece = { bone: THREE.Object3D; g: THREE.BufferGeometry; m: THREE.MeshStandardMaterial | BodyMat; tail?: THREE.Object3D }; // tail: 늦게 따라오는 관절. 꼭짓점의 sway(0~1)만큼 그쪽을 따른다(머리카락 끝)
const hook = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float bone; attribute vec2 soft;')
    .replace('#include <skinbase_vertex>', 'mat4 bm = getBoneMatrix(bone); if (soft.y > 0.0) bm = bm * (1.0 - soft.y) + getBoneMatrix(soft.x) * soft.y;')
    // 늘이거나 뒤집은 관절에서도 면의 방향이 맞게 한다
    .replace('#include <skinnormal_vertex>', `vec3 bx = cross(bm[1].xyz, bm[2].xyz);
      objectNormal = (bx * objectNormal.x + cross(bm[2].xyz, bm[0].xyz) * objectNormal.y + cross(bm[0].xyz, bm[1].xyz) * objectNormal.z) * sign(dot(bm[0].xyz, bx));`)
    .replace('#include <skinning_vertex>', 'transformed = (bm * vec4(transformed, 1.0)).xyz;');
};
const rigged = new Map<THREE.Material, THREE.MeshStandardMaterial>();
const rigOf = (m: THREE.MeshStandardMaterial) => rigged.get(m) ?? rigged.set(m, Object.assign(m.clone(), {
  onBeforeCompile: (s: THREE.WebGLProgramParametersWithUniforms, r: THREE.WebGLRenderer) => (m.onBeforeCompile(s, r), hook(s)),
  customProgramCacheKey: () => `${m.customProgramCacheKey()}rig`,
})).get(m)!;
const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
depth.onBeforeCompile = hook;
depth.customProgramCacheKey = () => 'rigDepth';

// 관절 행렬. 감춘 관절은 0으로 채워 그 조각이 사라지게 한다
class Bones extends THREE.Skeleton {
  override update() {
    const to = this.boneMatrices!;
    let moved = false;
    this.bones.forEach((b, i) => {
      let on = true;
      for (let o: THREE.Object3D | null = b; o && on; o = o.parent) on = o.visible;
      for (let k = 0; k < 16; k++) {
        const v = on ? Math.fround(b.matrixWorld.elements[k]) : 0;
        if (to[i * 16 + k] !== v) (to[i * 16 + k] = v), (moved = true);
      }
    });
    if (moved && this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}

export const fuse = (root: THREE.Object3D, pieces: Piece[], size = 2.4) => {
  root.updateMatrixWorld(true);
  const bones = [...new Set(pieces.flatMap((p) => (p.tail ? [p.bone, p.tail] : [p.bone])))], skeleton = new Bones(bones as THREE.Bone[]), ball = new THREE.Sphere(new THREE.Vector3(), size);
  const kinds = new Map<THREE.MeshStandardMaterial, { p: Piece; look?: number[] }[]>();
  for (const p of pieces) {
    const [m, look] = 'body' in p.m ? [p.m.body, p.m.look] : [p.m];
    kinds.set(m, [...(kinds.get(m) ?? []), { p, look }]);
  }
  const meshes = [...kinds].map(([m, list]) => {
    const total = list.reduce((n, { p }) => n + p.g.attributes.position.count, 0), geo = new THREE.BufferGeometry(), idx: number[] = [];
    const sizes = { position: 3, normal: 3, color: 3, sway: 1, stuff: 1, bone: 1, soft: 2, ...(list[0].look && { look: 3 }) } as Record<string, number>;
    const data = Object.fromEntries(Object.entries(sizes).map(([k, n]) => [k, new Float32Array(total * n)]));
    let at = 0;
    for (const { p: { bone, g, tail }, look } of list) {
      const n = g.attributes.position.count, flip = bone.matrixWorld.determinant() < 0; // 뒤집은 관절에서는 면을 거꾸로 감아야 바깥이 앞면이다
      for (const k of ['position', 'normal', 'color', 'sway', 'stuff']) if (g.attributes[k]) data[k].set(g.attributes[k].array, at * sizes[k]);
      data.bone.fill(bones.indexOf(bone), at, at + n);
      if (tail) for (let i = at; i < at + n; i++) data.soft.set([bones.indexOf(tail), data.sway[i]], i * 2), (data.sway[i] *= 0.02);
      if (look) for (let i = at; i < at + n; i++) data.look.set(look, i * 3);
      const tri = g.index!.array;
      for (let i = 0; i < tri.length; i += 3) idx.push(at + tri[i], at + tri[i + (flip ? 2 : 1)], at + tri[i + (flip ? 1 : 2)]);
      at += n;
    }
    for (const k in sizes) geo.setAttribute(k, new THREE.BufferAttribute(data[k], sizes[k]));
    geo.setIndex(idx);
    const o = new THREE.SkinnedMesh(geo, rigOf(m));
    o.bind(skeleton, new THREE.Matrix4());
    o.boundingSphere = ball;
    o.castShadow = o.receiveShadow = true;
    o.customDepthMaterial = depth;
    return o;
  });
  return { meshes, follow: () => void ball.center.setFromMatrixPosition(root.matrixWorld).setY(ball.center.y + 1), free: () => skeleton.dispose() };
};
