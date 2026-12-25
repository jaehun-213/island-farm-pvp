import { expect, test } from 'vitest';
import { actionOf, actions, keyed, keyName, keyOf, rebind } from './keys';

test('바꾼 키가 그 일을 하고, 옛 키는 아무 일도 하지 않는다', () => {
  const k = rebind({}, 'KeyE', 'KeyG');
  expect([actionOf(k, 'KeyG'), actionOf(k, 'KeyE'), actionOf(k, 'KeyF'), actionOf(k, 'Digit1'), actionOf(k, 'KeyC')]).toEqual(['KeyE', '', 'KeyF', 'Digit1', 'KeyC']);
  expect(actionOf({}, 'ShiftRight')).toBe('ShiftLeft');
});

test('쓰고 있는 키를 고르면 서로 바뀌어 할 수 없게 되는 일이 없다', () => {
  let k = rebind({}, 'KeyE', 'KeyF');
  expect([keyOf(k, 'KeyE'), keyOf(k, 'KeyF')]).toEqual(['KeyF', 'KeyE']);
  k = rebind(k, 'KeyE', 'KeyE');
  expect(k).toEqual({}); // 원래대로 돌아오면 적어 두지 않는다
  // 아무렇게나 200번 바꿔도 모든 일에 서로 다른 키가 있다
  const pool = [...actions, 'KeyG', 'KeyH', 'KeyC', 'Digit5', 'Comma'];
  for (let i = 0; i < 200; i++) {
    k = rebind(k, actions[(i * 7) % actions.length], pool[(i * 11) % pool.length]);
    expect(new Set(actions.map((a) => keyOf(k, a))).size).toBe(actions.length);
  }
});

test('Esc와 씨앗 숫자, 방향키로는 바꿀 수 없다', () => {
  for (const c of ['Escape', 'Digit2', 'ArrowUp', 'F5']) expect(rebind({}, 'KeyE', c)).toEqual({});
});

test('안내 글의 키 이름도 바뀐다', () => {
  const k = rebind(rebind({}, 'KeyE', 'KeyG'), 'KeyW', 'KeyT');
  expect(keyed(k, 'E: 수확 · WASD 이동 · Shift나 C 구르기 · FPS')).toBe('G: 수확 · T·A·S·D 이동 · Shift나 C 구르기 · FPS');
  expect(keyed({}, 'E: 수확')).toBe('E: 수확');
  expect(keyName('Semicolon')).toBe(';');
});
