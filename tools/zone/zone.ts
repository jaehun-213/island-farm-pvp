import day from '../../data/day.json';
// 시험 페이지의 손잡이: 빛 바꾸기, 정해진 카메라 다섯, 멈추기, 한 장면 그리는 시간 재기. 바깥 페이지(index.html)가 window.zone으로 부른다
type V = [number, number, number];
export const views: Record<string, { at: V; to: V; hero?: V; face?: number }> = {
  field: { at: [-0.75, 0.95, 3.9], to: [-0.75, 0.42, 0.6] },
  hero: { at: [3.2, 1.45, 6.2], to: [3.0, 0.98, 4.15] },
  house: { at: [1.35, 1.75, 0.6], to: [2.9, 1.5, -6.2] },
  shore: { at: [-2.2, 1.5, 8.6], to: [-6.8, -0.3, 3.4] },
  young: { at: [2.2, 1.05, 2.9], to: [2.35, 0.1, 0.6] }, // 어린 작물만 가까이(고칠 때만 본다)
  whole: { at: [1.6, 3.4, 11.6], to: [1.9, 0.7, -2.5] },
};
const moods = { sunset: 0.55, night: 0.83, white: 0.24 };
const lit = day.looks.night.lamp;
let held = false;
export const zoneHold = () => held;
let fixed = true;
export const zoneFixed = () => fixed;
export const zoneStart = (o: { view: { render(): void } }) => {
  const game = () => (window as any).game, g = game();
  let now: keyof typeof views | null = 'whole', fov = 0;
  const look = Object.getPrototypeOf(Object.getPrototypeOf(g.camera)).lookAt, P = g.camera.position.constructor;
  g.camera.lookAt = function (...a: any[]) {
    const v = now && views[now];
    if (!v) return look.apply(this, a);
    fov = this.fov;
    const wide = this.aspect < 1.5 ? 1.5 / this.aspect : 1, to = new P(...v.to);
    this.position.set(...v.at).sub(to).multiplyScalar(wide).add(to);
    look.call(this, to);
  };
  const stand = () => { g.player.position.set(3, 0, 4.1); g.player.rotation.y = 0.55; };
  (window as any).zone = {
    views, ready: () => game().ready(),
    mood(id: keyof typeof moods) { g.daytime.stop(moods[id]); while (g.daytime.load() < 1); g.daytime.place?.(null, false); },
    at(id: string | null) { now = id as keyof typeof views; fixed = !!id; if (id) stand(); },
    hold(v: boolean) { held = v; },
    lamps(on: boolean) { day.looks.night.lamp = on ? lit : 0; }, // 등불을 끄고 비교한다
    stand,
    // 그래픽카드가 다 그릴 때까지 기다려 한 장면의 시간을 잰다
    async measure(n = 40) {
      const gl = g.renderer.getContext(), px = new Uint8Array(4), times: number[] = [];
      held = true;
      for (let i = 0; i < n + 5; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const t = performance.now();
        o.view.render();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (i >= 5) times.push(performance.now() - t);
      }
      held = false;
      return times.sort((a, b) => a - b)[Math.floor(n / 2)];
    },
  };
  g.daytime.stop(moods.sunset);
};
