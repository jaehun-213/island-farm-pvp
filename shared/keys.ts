// 조작 키 바꾸기: 바꾼 것만 { 원래 키: 새 키 }로 적는다. 게임은 늘 원래 키로 움직이고, 들어올 때(키 → 동작)와 보여 줄 때(동작 → 키)만 옮긴다
export type Keys = Record<string, string>;
export const actions = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyF', 'KeyR', 'Space', 'ShiftLeft', 'KeyQ', 'KeyV', 'Tab', 'KeyJ', 'KeyP'];

export const keyOf = (keys: Keys, action: string) => keys[action] ?? action;
// 누른 키가 하는 일. 다른 키로 옮겨 간 일의 옛 키는 아무 일도 하지 않는다. Shift는 왼쪽·오른쪽이 같다
export const actionOf = (keys: Keys, code: string) => {
  const key = code === 'ShiftRight' ? 'ShiftLeft' : code;
  return actions.find((a) => keyOf(keys, a) === key) ?? (actions.includes(key) ? '' : key);
};
// Esc·씨앗과 무기 숫자·방향키와 브라우저가 쓰는 키로는 바꿀 수 없다
export const canBind = (code: string) => !!code && !/^(Escape|Enter|Digit[1-3]|Arrow.*|F\d+|Meta.*|Alt.*|ContextMenu|Control.*)$/.test(code);
// 이미 다른 일에 쓰는 키를 고르면 두 키를 서로 바꾼다
export const rebind = (keys: Keys, action: string, code: string): Keys => {
  const key = code === 'ShiftRight' ? 'ShiftLeft' : code;
  if (!canBind(key)) return keys;
  const next = { ...keys }, other = actions.find((a) => a !== action && keyOf(keys, a) === key);
  if (other) next[other] = keyOf(keys, action);
  next[action] = key;
  for (const a of actions) if (next[a] === a) delete next[a];
  return next;
};
export const keyName = (code: string) => ({ Space: 'Space', ShiftLeft: 'Shift', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' } as Keys)[code] ?? code.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ');
// 안내 글 속의 키 이름을 바꾼 키로 고쳐 보여 준다
const short: Keys = { W: 'KeyW', A: 'KeyA', S: 'KeyS', D: 'KeyD', E: 'KeyE', F: 'KeyF', R: 'KeyR', Q: 'KeyQ', V: 'KeyV', J: 'KeyJ', P: 'KeyP', Space: 'Space', Shift: 'ShiftLeft', Tab: 'Tab' };
export const keyed = (keys: Keys, text: string) => !Object.keys(keys).length ? text : text.replace(/\b(WASD|Space|Shift|Tab|[EFRQVJP])\b/g, (k) =>
  k !== 'WASD' ? keyName(keyOf(keys, short[k])) : ['W', 'A', 'S', 'D'].some((c) => keys[short[c]]) ? ['W', 'A', 'S', 'D'].map((c) => keyName(keyOf(keys, short[c]))).join('·') : k);
