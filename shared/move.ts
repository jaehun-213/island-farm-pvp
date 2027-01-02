import type { Block } from './place';

// 막힌 곳(기둥·상자)에서 반지름 rad만큼 밀어낸다
export function pushOut(p: { x: number; z: number }, blocks: Block[], rad: number) {
  for (const b of blocks) {
    if (b.r !== undefined) {
      const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), min = b.r + rad;
      if (d < min) {
        const [ux, uz] = d > 1e-6 ? [dx / d, dz / d] : [1, 0];
        p = { x: b.x + ux * min, z: b.z + uz * min };
      }
      continue;
    }
    const cx = Math.max(b.x - b.w!, Math.min(b.x + b.w!, p.x)), cz = Math.max(b.z - b.d!, Math.min(b.z + b.d!, p.z));
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d >= rad) continue;
    if (d > 1e-6) p = { x: cx + (dx / d) * rad, z: cz + (dz / d) * rad };
    else {
      // 상자 안쪽: 가장 가까운 면으로 내보낸다
      const ex = b.w! - Math.abs(p.x - b.x), ez = b.d! - Math.abs(p.z - b.z);
      p = ex < ez ? { x: b.x + Math.sign(p.x - b.x || 1) * (b.w! + rad), z: p.z } : { x: p.x, z: b.z + Math.sign(p.z - b.z || 1) * (b.d! + rad) };
    }
  }
  return p;
}

// 입력(-1~1)을 받아 한 프레임 이동한 위치를 돌려준다. 섬 밖으로는 못 나가고 막힌 곳은 비켜 간다
export function step(
  pos: { x: number; z: number },
  input: { x: number; z: number },
  dt: number,
  speed: number,
  limit: number,
  blocks: Block[] = [],
  rad = 0,
) {
  const len = Math.hypot(input.x, input.z) || 1;
  const clamp = (v: number) => Math.max(-limit, Math.min(limit, v));
  const p = pushOut({ x: pos.x + (input.x / len) * speed * dt, z: pos.z + (input.z / len) * speed * dt }, blocks, rad);
  return { x: clamp(p.x), z: clamp(p.z) };
}

// 두 점 사이를 막힌 곳이 가리는지(벽 너머는 보이지 않는다)
export function seeThrough(a: { x: number; z: number }, b: { x: number; z: number }, blocks: Block[]) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  for (const k of blocks) {
    if (k.r !== undefined) {
      const L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((k.x - a.x) * dx + (k.z - a.z) * dz) / L));
      if (Math.hypot(a.x + dx * t - k.x, a.z + dz * t - k.z) < k.r * 0.85) return false;
      continue;
    }
    // 선분과 상자: 기울기 자르기
    const flatX = Math.abs(dx) < 1e-9, flatZ = Math.abs(dz) < 1e-9;
    if ((flatX && Math.abs(a.x - k.x) > k.w!) || (flatZ && Math.abs(a.z - k.z) > k.d!)) continue;
    const x0 = (k.x - k.w! - a.x) / dx, x1 = (k.x + k.w! - a.x) / dx, z0 = (k.z - k.d! - a.z) / dz, z1 = (k.z + k.d! - a.z) / dz;
    const t0 = Math.max(0, flatX ? 0 : Math.min(x0, x1), flatZ ? 0 : Math.min(z0, z1)), t1 = Math.min(1, flatX ? 1 : Math.max(x0, x1), flatZ ? 1 : Math.max(z0, z1));
    if (t0 <= t1) return false;
  }
  return true;
}

// 점이 막힌 곳 안에 있는지(화살이 벽에 박히는지)
export const inside = (p: { x: number; z: number }, blocks: Block[]) =>
  blocks.some((b) => (b.r !== undefined ? Math.hypot(p.x - b.x, p.z - b.z) < b.r : Math.abs(p.x - b.x) < b.w! && Math.abs(p.z - b.z) < b.d!));
