import * as THREE from 'three';

// 같은 모양을 한 번에 여럿 찍는 것(작물·흙)에서 화면에 들어오는 것만 그린다. 그림자에는 해 쪽에서 보이는 것까지 쓴다
const see = new THREE.Frustum(), lit = new THREE.Frustum(), view = new THREE.Matrix4(), place = new THREE.Matrix4(), ball = new THREE.Sphere();
export class Crowd extends THREE.InstancedMesh {
  private all: Float32Array; // 원래 자리. 실제로 그리는 목록은 보이는 것부터 줄을 세워 앞에서부터 옮겨 적는다
  private order: number[] = [];
  private seen = 0;
  range = 0; // 가까운 칸과 먼 칸을 따로 그릴 때: 음수면 이 거리(m)보다 가까운 것만, 양수면 먼 것만(그림자는 먼 것의 단순한 모양이 가까운 칸 것까지 맡는다)
  constructor(g: THREE.BufferGeometry, m: THREE.Material, public total: number, private spare = 0.3) { // spare: 흔들리거나 한 장면 늦어도 잘리지 않게 두는 여유(m)
    super(g, m, total);
    this.all = new Float32Array(total * 16);
    this.frustumCulled = false;
    this.onBeforeShadow = () => void (this.count = this.order.length);
    this.onAfterShadow = () => void (this.count = this.seen);
  }
  override setMatrixAt(i: number, m: THREE.Matrix4) {
    if (!this.all) return this; // 만들어지는 중에 three.js가 스스로 부른다
    m.toArray(this.all, i * 16);
    this.order = []; // 자리가 바뀌었으니 다시 옮겨 적는다
    return this;
  }
  cull(camera: THREE.Camera, sun: THREE.DirectionalLight) {
    if (!this.visible) return;
    if (!this.geometry.boundingSphere) this.geometry.computeBoundingSphere();
    const g = this.geometry.boundingSphere!, { all } = this, eye = camera.matrixWorld.elements, front: number[] = [], back: number[] = [], dark = this.castShadow && sun.castShadow;
    see.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (dark) lit.setFromProjectionMatrix(view.multiplyMatrices(sun.shadow.camera.projectionMatrix, sun.shadow.camera.matrixWorldInverse));
    for (let i = 0; i < this.total; i++) {
      const k = i * 16, big = Math.max(Math.hypot(all[k], all[k + 2]), all[k + 5]); // 세워 둔 채 돌리고 늘이기만 한다
      const other = this.range !== 0 && Math.hypot(all[k + 12] - eye[12], all[k + 14] - eye[14]) < Math.abs(this.range) !== this.range < 0;
      if (other && !dark) continue;
      ball.center.copy(g.center).applyMatrix4(place.fromArray(all, k));
      ball.radius = g.radius * big + this.spare;
      if (!other && see.intersectsSphere(ball)) front.push(i); else if (dark && lit.intersectsSphere(ball)) back.push(i);
    }
    this.count = this.seen = front.length;
    front.push(...back);
    if (front.length === this.order.length && front.every((v, i) => v === this.order[i])) return;
    const to = this.instanceMatrix.array;
    front.forEach((from, i) => to.set(all.subarray(from * 16, from * 16 + 16), i * 16));
    this.order = front;
    this.instanceMatrix.needsUpdate = true;
  }
}
