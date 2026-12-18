// 입력(-1~1)을 받아 한 프레임 이동한 위치를 돌려준다. 섬 밖으로는 못 나간다.
export function step(
  pos: { x: number; z: number },
  input: { x: number; z: number },
  dt: number,
  speed: number,
  limit: number,
) {
  const len = Math.hypot(input.x, input.z) || 1;
  const clamp = (v: number) => Math.max(-limit, Math.min(limit, v));
  return {
    x: clamp(pos.x + (input.x / len) * speed * dt),
    z: clamp(pos.z + (input.z / len) * speed * dt),
  };
}
