import { test as base } from '@playwright/test';
export * from '@playwright/test';

// 헤드리스 크롬은 마우스를 고정하면 빈 화면도 1초에 1~3장밖에 못 그린다(게임과 상관없음. 2027-01-02에 잼). 시험에서는 고정된 척만 한다
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript(() => {
      let at: Element | null = null;
      const turn = (to: Element | null) => { at = to; document.dispatchEvent(new Event('pointerlockchange')); };
      Object.defineProperty(document, 'pointerLockElement', { get: () => at, configurable: true });
      Element.prototype.requestPointerLock = async function () { turn(this); };
      document.exitPointerLock = () => { if (at) turn(null); };
    });
    await use(context);
  },
});
