import * as THREE from 'three';
// 두 점 사이를 물건이 가리는지. three.js의 Raycaster는 맞은 곳을 모두 모으고 앞뒤를 따로 봐야 해서 열 배쯤 느리다
const inv = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), ray = new THREE.Ray(), hit = new THREE.Vector3();
const meets = (mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
  const { geometry: g } = mesh, p = g.attributes.position.array, ix = g.index?.array;
  inv.copy(mesh.matrixWorld).invert();
  a.copy(from).applyMatrix4(inv);
  b.copy(to).applyMatrix4(inv).sub(a);
  if (!g.boundingBox) g.computeBoundingBox();
  const long = b.length();
  ray.set(a, hit.copy(b).divideScalar(long));
  if (!g.boundingBox!.containsPoint(a) && !(ray.intersectBox(g.boundingBox!, hit) && hit.distanceTo(a) <= long)) return false;
  const { x: ax, y: ay, z: az } = a, { x: dx, y: dy, z: dz } = b;
  for (let i = 0, n = ix ? ix.length : p.length / 3; i < n; i += 3) {
    const u = (ix ? ix[i] : i) * 3, v = (ix ? ix[i + 1] : i + 1) * 3, w = (ix ? ix[i + 2] : i + 2) * 3, x = p[u], y = p[u + 1], z = p[u + 2];
    const e1 = p[v] - x, e2 = p[v + 1] - y, e3 = p[v + 2] - z, f1 = p[w] - x, f2 = p[w + 1] - y, f3 = p[w + 2] - z;
    const h1 = dy * f3 - dz * f2, h2 = dz * f1 - dx * f3, h3 = dx * f2 - dy * f1, det = e1 * h1 + e2 * h2 + e3 * h3;
    if (det === 0) continue;
    const sx = ax - x, sy = ay - y, sz = az - z, s = (sx * h1 + sy * h2 + sz * h3) / det;
    if (s < 0 || s > 1) continue;
    const q1 = sy * e3 - sz * e2, q2 = sz * e1 - sx * e3, q3 = sx * e2 - sy * e1, t = (dx * q1 + dy * q2 + dz * q3) / det;
    if (t < 0 || s + t > 1) continue;
    const k = (f1 * q1 + f2 * q2 + f3 * q3) / det;
    if (k >= 0 && k <= 1) return true;
  }
  return false;
};
// raycast를 비워 둔 것(등대의 벽돌과 빛줄기)은 가리지 않는 것으로 본다
export const between = (o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): boolean => (o instanceof THREE.Mesh && o.raycast === THREE.Mesh.prototype.raycast && meets(o, from, to)) || o.children.some((c) => between(c, from, to));
