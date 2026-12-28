// 쪽마다 장소(at), 밭 상태(farm), 카메라(cam → look), 세울 사람(actors: 자리 p, 방향 r, 동작 act와 그 시각 t)
const cap = { color: '#ef7d34', keeper: { hair: ['#9a9896', '#f4f1ea'], vest: ['#27405f', '#4a6c92'] } };
export const scenes = {
  wake: { at: 'home', cam: [2.6, 1.5, 6.3], look: [2.2, 0.35, 3.2], fov: 40, actors: [{ p: [3.0, 0, 3.4], r: 1.35, act: 'die', t: 0.9 }] },
  harvest: { at: 'home', cam: [0.6, 1.5, 4.6], look: [0, 1.05, 0], actors: [{ p: [0, 0, 0.6], r: 0.1, act: 'harvest', t: 0.38 }] },
  fish: { at: 'home', cam: [1.2, 1.35, 5.6], look: [0.2, 1.0, 1.8], actors: [{ p: [0, 0, 2.3], r: 0.35, act: 'catch', fish: 'goldfish', t: 0.8 }] },
  lobby: { at: 'lobby', cam: [-6.3, 1.5, 0.2], look: [-5.2, 1.2, -4], actors: [{ p: [-4.7, 0, -3.0], r: 3.7, t: 1 }] },
  ship: { at: 'home', cam: [0.2, 1.9, 5.4], look: [3.8, 1.2, 0.9], fov: 38, actors: [{ p: [2.3, 0, 2.7], r: 2.2, t: 1 }] },
  desert: { at: 'desert', farm: { wild: 1 }, cam: [0.8, 1.9, 6.6], look: [1.2, 1.5, -3], fov: 46, actors: [{ p: [0.4, 0, 2.4], r: 2.9, t: 1 }] },
  desertDone: { at: 'desert', farm: { empty: 1 }, cam: [0.2, 1.7, 2.8], look: [1.3, 1.1, -2.4], fov: 42, actors: [{ p: [0.2, 0, -0.9], r: 2.4, act: 'catch', t: 0.7 }] },
  volcano: { at: 'volcano', farm: { wild: 1 }, cam: [-1.5, 1.5, 6.2], look: [1.4, 2.4, -4], fov: 50, actors: [{ p: [0.0, 0, 2.6], r: 2.8, t: 1 }] },
  volcanoDone: { at: 'volcano', farm: { crop: 'dragon' }, cam: [1.8, 1.5, 4.4], look: [0, 0.8, 0], actors: [{ p: [0.4, 0, 1.2], r: 0.4, act: 'plant', t: 0.32 }] },
  polar: { at: 'polar', farm: { wild: 1 }, cam: [-1.5, 1.7, 6.0], look: [1.2, 1.7, -4], fov: 48, actors: [{ p: [0, 0, 2.6], r: 2.8, t: 1 }] },
  polarDone: { at: 'polar', farm: { empty: 1 }, cam: [-0.4, 1.4, 1.8], look: [1.9, 1.0, -2.6], fov: 46, actors: [{ p: [0.3, 0, -1.2], r: 2.2, t: 1 }] },
  end: { at: 'polar', cam: [-1.6, 1.5, 2.9], look: [2.4, 1.05, 1.5], fov: 42, actors: [{ p: [0.9, 0, 1.6], r: 1.6, t: 1 }, { p: [2.6, 0, 1.6], r: -1.4, opts: cap, act: 'catch', t: 0.7 }] },
  storm: { at: 'storm', farm: { wild: 1 }, cam: [-0.6, 1.6, 5.2], look: [1.1, 1.5, -3], fov: 48, actors: [{ p: [0.0, 0, 1.9], r: 2.5, t: 1 }, { p: [1.5, 0, 0.8], r: -0.6, opts: cap, t: 1 }] },
  stormDone: { at: 'storm', cam: [-1.3, 1.5, 4.6], look: [0.9, 1.75, -2], fov: 50, actors: [{ p: [-0.2, 0, 2.3], r: 2.7, act: 'catch', t: 0.7 }, { p: [1.05, 0, 1.9], r: -0.7, opts: cap, t: 1 }] },
  easy: { at: 'easy', cam: [0, 2.4, 13], look: [0.4, 1.9, 0], actors: [{ p: [0.5, 0, 8.4], r: 2.5, t: 1, opts: { arms: [{ kind: 'rifle', tier: 2 }, { kind: 'pistol', tier: 1 }] } }] },
  kill: { at: 'easy', cam: [3.2, 1.4, 10.5], look: [0.6, 1.0, 6.6], actors: [{ p: [0, 0, 7], r: 1.4, t: 1, opts: { arms: [{ kind: 'rifle', tier: 2 }, { kind: 'pistol', tier: 1 }] } }, { p: [1.3, 0, 6.4], r: -1.0, opts: { color: '#3f8fd0', armor: 1, arms: [{ kind: 'pistol', tier: 1 }] }, act: 'catch', t: 0.7 }] },
  down: { at: 'easy', cam: [-2.4, 0.9, 10.6], look: [0.4, 0.8, 5.6], actors: [{ p: [-0.7, 0, 8], r: 0.4, act: 'die', t: 0.9 }, { p: [1.3, 0, 4.6], r: 2.9, opts: cap, walk: 1, t: 1.25 }] },
  normal: { at: 'normal', cam: [2.6, 1.7, 11.8], look: [0.6, 1.7, 4], actors: [{ p: [1.7, 0, 7.6], r: 2.4, t: 1, opts: { arms: [{ kind: 'rifle', tier: 2 }, { kind: 'pistol', tier: 1 }], armor: 1 } }] },
  hard: { at: 'hard', cam: [3, 1.5, 13], look: [-1, 2.0, 0], actors: [{ p: [1.4, 0, 8.6], r: 2.4, t: 1, opts: { arms: [{ kind: 'rifle', tier: 2 }, { kind: 'pistol', tier: 1 }], armor: 2 } }] },
  champion: { at: 'hard', cam: [2, 1.2, 11], look: [0, 1.4, 5], actors: [{ p: [0.5, 0, 7.6], r: 0.4, t: 1, opts: { arms: [{ kind: 'rifle', tier: 2 }, { kind: 'pistol', tier: 1 }], armor: 3 } }] },
};
