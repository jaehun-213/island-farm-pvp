import { localFish } from '../../../shared/fish';

// 씨앗 칸 그림(32x32): 글자를 읽지 않아도 무슨 작물인지 알게
export const cropIcon: Record<string, string> = {
  wheat: '<path d="M16 30V10" stroke="#b9862c" stroke-width="2"/><g fill="#f5c84c"><ellipse cx="16" cy="6" rx="3" ry="4.5"/><ellipse cx="11.5" cy="11" rx="2.6" ry="4.4" transform="rotate(-28 11.5 11)"/><ellipse cx="20.5" cy="11" rx="2.6" ry="4.4" transform="rotate(28 20.5 11)"/><ellipse cx="11.5" cy="18" rx="2.6" ry="4.4" transform="rotate(-28 11.5 18)"/><ellipse cx="20.5" cy="18" rx="2.6" ry="4.4" transform="rotate(28 20.5 18)"/></g>',
  carrot: '<path d="M16 11C13 4 9 4 8 5c1 4 5 6 8 6zm0 0c0-6 0-8 1-9 2 2 1 6-1 9zm0 0c3-7 7-7 8-6-1 4-5 6-8 6z" fill="#7cc95a"/><path d="M9 13c2-3 12-3 14 0 1 5-4 14-7 17-3-3-8-12-7-17z" fill="#f08a24"/><path d="M11 17h4M17 21h3" stroke="#c9620f" stroke-width="1.5"/>',
  pumpkin: '<path d="M15 10c0-4 1-6 4-7l1 2c-2 1-2 3-2 5z" fill="#5aa845"/><ellipse cx="9.5" cy="19" rx="7" ry="8.5" fill="#d96f14"/><ellipse cx="22.5" cy="19" rx="7" ry="8.5" fill="#d96f14"/><ellipse cx="16" cy="19" rx="6.5" ry="9.5" fill="#f08a24"/>',
  date: '<path d="M16 4c-1 6-1 10 0 13" stroke="#8a6a3a" stroke-width="2" fill="none"/><path d="M16 5C11 3 6 5 4 9c5-2 9-2 12-4zm0 0c5-2 10 0 12 4-5-2-9-2-12-4z" fill="#5aa845"/><g fill="#a8622c"><ellipse cx="12" cy="20" rx="2.6" ry="3.8"/><ellipse cx="17" cy="22" rx="2.6" ry="3.8"/><ellipse cx="21" cy="19" rx="2.6" ry="3.8"/><ellipse cx="14" cy="26" rx="2.6" ry="3.6"/><ellipse cx="19" cy="27" rx="2.6" ry="3.4"/></g><path d="M16 17l-4 3m4-3l1 5m-1-5l5 2" stroke="#7a5a2a" stroke-width="1"/>',
  cactus: '<ellipse cx="14" cy="21" rx="8" ry="9" fill="#4f9a48"/><ellipse cx="22" cy="12" rx="5.5" ry="6.5" fill="#62b055" transform="rotate(25 22 12)"/><g fill="#e8457a"><ellipse cx="9" cy="11" rx="2.6" ry="3.2"/><ellipse cx="14" cy="10" rx="2.6" ry="3.2"/><ellipse cx="26" cy="6" rx="2.4" ry="3"/></g><g fill="#e9f3c8"><circle cx="11" cy="19" r=".8"/><circle cx="16" cy="23" r=".8"/><circle cx="12" cy="26" r=".8"/><circle cx="17" cy="17" r=".8"/><circle cx="22" cy="12" r=".8"/></g>',
  melon: '<ellipse cx="16" cy="18" rx="13" ry="11" fill="#2f7d32"/><path d="M8 9c2 6 2 12 0 18M13 7c2 7 2 15 0 22M19 7c-2 7-2 15 0 22M24 9c-2 6-2 12 0 18" stroke="#9fd56b" stroke-width="2" fill="none"/><path d="M16 7c0-3 2-4 4-4" stroke="#5a7a2a" stroke-width="2" fill="none"/>',
  pepper: '<path d="M15 9c0-3 1-5 4-6" stroke="#4f8a2a" stroke-width="2.5" fill="none"/><path d="M11 10c3-2 8-1 9 2 1 6-2 14-9 18 2-6 1-12-1-15 0-2 0-4 1-5z" fill="#e8301c"/><path d="M14 13c1 4 1 8-1 12" stroke="#ff8a6a" stroke-width="1.2" fill="none"/>',
  yam: '<path d="M16 9C12 3 7 4 5 6c4 1 7 3 11 3zm0 0c4-6 9-5 11-3-4 1-7 3-11 3z" fill="#5aa845"/><path d="M6 20c2-7 16-9 21-4 3 4-2 11-10 12-6 1-12-2-11-8z" fill="#9a3fc4"/><path d="M10 19c3-2 8-3 12-1M11 24c4 1 8 0 11-2" stroke="#c98af0" stroke-width="1.2" fill="none"/>',
  dragon: '<path d="M16 30V20" stroke="#4f9a48" stroke-width="4"/><ellipse cx="16" cy="15" rx="9" ry="10" fill="#ff4fa8"/><g fill="#7cc95a"><path d="M8 13l-5-3 6 1z"/><path d="M24 13l5-3-6 1z"/><path d="M10 20l-5 1 5-3z"/><path d="M22 20l5 1-5-3z"/><path d="M16 5l-2-4 3 3z"/><path d="M12 7l-4-3 5 2z"/><path d="M20 7l4-3-5 2z"/></g>',
  berry: '<path d="M16 8C12 4 8 5 7 7c3 1 6 2 9 1zm0 0c4-4 8-3 9-1-3 1-6 2-9 1z" fill="#5aa845"/><path d="M8 11c3-3 13-3 16 0 1 8-4 15-8 18-4-3-9-10-8-18z" fill="#ff7b9c"/><g fill="#e8faff"><circle cx="12" cy="14" r="1"/><circle cx="17" cy="13" r="1"/><circle cx="20" cy="17" r="1"/><circle cx="14" cy="19" r="1"/><circle cx="18" cy="22" r="1"/><circle cx="15" cy="25" r="1"/></g><path d="M9 12c2-2 5-3 8-3" stroke="#fff" stroke-width="1.5" opacity=".7" fill="none"/>',
  cabbage: '<ellipse cx="16" cy="19" rx="13" ry="10" fill="#7fbf9a"/><ellipse cx="16" cy="17" rx="9" ry="8" fill="#bfe8d4"/><path d="M16 10v14M10 13c3 3 3 8 0 11M22 13c-3 3-3 8 0 11" stroke="#8fcfae" stroke-width="1.4" fill="none"/><path d="M5 15c3-2 6-2 8 0M19 15c2-2 5-2 8 0" stroke="#fff" stroke-width="1.4" opacity=".8" fill="none"/>',
  iceflower: '<path d="M16 30V17" stroke="#5aa8a0" stroke-width="2"/><g fill="#9fe6ff" stroke="#e8fbff" stroke-width=".8"><path d="M16 15L13 4h6z"/><path d="M16 15L5 9l4-4z"/><path d="M16 15l11-6-4-4z"/><path d="M16 15L6 21l1-5z"/><path d="M16 15l10 6-1-5z"/></g><circle cx="16" cy="14" r="2.5" fill="#fff"/>',
  cotton: '<path d="M16 30V17M16 24l-6-5M16 26l6-5" stroke="#7a5a3c" stroke-width="2" fill="none"/><path d="M15 25c-4-1-7 0-9 3 4 1 7 0 9-3zM17 27c4-1 7 0 8 2-3 1-6 1-8-2z" fill="#5aa845"/><path d="M8 18a5 5 0 0 1 0-9 6 6 0 0 1 11-3 5.5 5.5 0 0 1 6 11 5 5 0 0 1-2 1z" fill="#f7fbff" stroke="#a9bdd8" stroke-width="1.4"/><path d="M9 15c3 2 11 2 15 0" stroke="#c9d8ea" stroke-width="1.6" fill="none"/>',
  corn: '<ellipse cx="16" cy="14" rx="5.5" ry="11.5" fill="#ffd22e"/><path d="M11 9h10M10.6 13h10.8M10.8 17h10.4M13.5 4v18M18.5 4v18" stroke="#e89a12" stroke-width="1"/><path d="M16 31C9 29 7 21 9 14c3 3 6 9 7 17zm0 0c7-2 9-10 7-17-3 3-6 9-7 17z" fill="#6fb34a"/><path d="M28 2l-4 6h3l-2 5 5-7h-3z" fill="#fff27a" stroke="#c98a10" stroke-width=".8"/>',
  grape: '<path d="M16 9V3" stroke="#6b5136" stroke-width="2"/><path d="M16 6c3-4 8-4 11-1-2 4-7 5-11 1z" fill="#5aa845"/><g fill="#6a3fd8" stroke="#3a1f9a" stroke-width=".8"><circle cx="10" cy="12" r="4"/><circle cx="16" cy="12" r="4"/><circle cx="22" cy="12" r="4"/><circle cx="13" cy="18" r="4"/><circle cx="19" cy="18" r="4"/><circle cx="16" cy="24" r="4"/></g><g fill="#d3bfff"><circle cx="9" cy="10.6" r="1.1"/><circle cx="15" cy="10.6" r="1.1"/><circle cx="21" cy="10.6" r="1.1"/><circle cx="12" cy="16.6" r="1.1"/><circle cx="18" cy="16.6" r="1.1"/><circle cx="15" cy="22.6" r="1.1"/></g>',
};

// 물고기 그림: 몸 색·등 색·길이·통통함만 다르고 희귀할수록 크다(캐릭터가 들고 자랑하는 물고기와 같은 색)
const fish = (body: string, back: string, len: number, fat: number, mark = '') => {
  const l = 15 - len, r = 15 + len;
  return `<path d="M${r - 2} 16l7-6c-1 4-1 8 0 12z" fill="${back}"/><path d="M${l} 16Q15 ${16 - fat * 2} ${r} 16Q15 ${16 + fat * 2} ${l} 16z" fill="${body}"/>`
    + `<path d="M${l} 16Q15 ${16 - fat * 2} ${r} 16Q15 ${16 - fat * 0.9} ${l} 16z" fill="${back}"/>${mark}<circle cx="${l + 4}" cy="15.5" r="1.7" fill="#fff"/><circle cx="${l + 3.8}" cy="15.5" r=".9" fill="#22262a"/>`;
};
export const itemIcon: Record<string, string> = {
  ...cropIcon,
  minnow: fish('#cfe4ea', '#5f8fa3', 8, 3.6),
  carp: fish('#d9b36a', '#7d5a2c', 10, 6.5, '<path d="M14 13c2 2 2 4 0 6M18 13c2 2 2 4 0 6" stroke="#7d5a2c" fill="none"/>'),
  bass: fish('#a9c87a', '#3f6b43', 11, 6.5, '<path d="M12 16.5h11" stroke="#2f4f33" stroke-width="2" stroke-dasharray="3 1.5"/>'),
  salmon: fish('#ff9a7a', '#7d8fa0', 12, 5.2, '<g fill="#5a6a78"><circle cx="13" cy="13.8" r=".8"/><circle cx="17" cy="13" r=".8"/><circle cx="20" cy="14.4" r=".8"/></g>'),
  goldfish: fish('#ffd24a', '#ff8a1f', 11, 8, '<path d="M26 4l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" fill="#fff3a8" stroke="#f0b52a" stroke-width=".6"/>'),
};

// 다른 땅의 물고기: 색과 크기는 data/fish.json에서, 무늬(줄·수염·가시)만 덧그린다
for (const f of localFish) {
  const len = Math.min(12, 5.5 + 20 * f.len), l = 15 - len;
  itemIcon[f.id] = (f.mark === 'spike' ? `<path d="M9 14l1-7 3 4 2-6 2 6 3-4 1 7z" fill="${f.back}"/>` : '')
    + fish(f.body, f.back, len, 14 * f.fat, f.mark === 'band' ? `<path d="M12 12.5c2 2 2 5 0 7M16 12c2 2 2 6 0 8M20 13c1.5 2 1.5 4 0 6" stroke="${f.back}" stroke-width="1.6" fill="none"/>`
      : f.mark === 'whisker' ? `<path d="M${l + 1} 17q-1 3-3 4M${l + 3} 18q0 3-1 5" stroke="${f.back}" stroke-width="1.1" fill="none"/>` : '');
}

// 장비 그림: 총은 옆모습, 색은 등급(0 낡은 것, 1 호두나무, 2 올리브, 3 청록과 금. 실제 모델과 같은 색)
for (const [t, [steel, grip, trim]] of [['#77706a', '#5a3f2a', '#8d7a5c'], ['#4b5259', '#7a4a2a', '#a9b1b6'], ['#383e43', '#626b52', '#a9b1b6'], ['#3b4549', '#1f7276', '#d2a24a']].entries()) {
  const gun = (body: string, furniture: string, detail: string) => `<path d="${body}" fill="${steel}"/><path d="${furniture}" fill="${grip}"/><path d="${detail}" stroke="${trim}" stroke-width=".9" fill="none"/>`;
  itemIcon[`rifle${t}`] = gun('M9 12h12v5H9zM21 13.4h10v1.4H21zM29 12.8h2.4v2.6H29zM14 17h3.6c.4 3 1.4 5 3 7l-3.4 1.4c-2-2.4-3-5-3.2-8.4zM13 9h3.5v3H13zM7 13h2v2.6H7z', 'M.5 12.5L7.5 12v3.4l-3.4 1.4L2.5 20H.5zM10 17h3l-1 5.4H9zM20 12h7v4h-7z', 'M10 14.4h9M22 13.9h3.5');
  itemIcon[`smg${t}`] = gun('M8 11h12v5.4H8zM20 12h6v3h-6zM26 12.8h4v1.4h-4zM15 16h3.4l.8 11h-3.4zM2 12.6h6v1H2zM1 10.4h1.6v8H1zM10 9.4h1.4V11H10zM18 9.4h1.4V11H18z', 'M9.4 16.4h3l-1 5.4h-3zM20 15h3v6h-2.4z', 'M10 13.6h7M21 13.4h4');
  itemIcon[`shotgun${t}`] = gun('M9 12h8.5v5.6H9zM17 12.6h14.4v1.8H17zM17 15.2h11v1.7H17zM11 17.6h4v1.6h-4z', 'M.5 14.6L9 12.6v4.8l-2.4 1-6 2.8zM19.5 14.8h6v2.8h-6z', 'M11 14.4h4.6M20.8 15.2v2M22.4 15.2v2M24 15.2v2');
  itemIcon[`sniper${t}`] = gun('M9 13.6h9v2H9zM18 14h13.6v1.2H18zM28.6 13.4H31v2.4h-2.4zM8 9.4h3v-.7h5v-1h3.6v4.6H16v-1h-5v-.6H8zM10.4 11.4h1.4v2.2h-1.4zM14.6 11.4H16v2.2h-1.4zM12.6 18h3v3h-3z', 'M.5 14.2l6.4-.8h13.6V17l-6 1.2h-4.2L9.4 22H6.8l-.4-4.2L.5 19.8z', 'M2.4 16.4h3M12 15.8h6.4');
  itemIcon[`pistol${t}`] = gun('M6 9h20v5.4H6zM8 14.4h15.4v2H8zM13 16.4h7c0 3.4-1.4 5-4.4 5v-1.2c2 0 2.8-1 3-2.8H13zM4.6 10h1.4v3H4.6zM7 7.8h1.8V9H7zM23 7.8h1.6V9H23z', 'M7 16.4h6.4L12 27H4.6z', 'M8 11v2.4M9.8 11v2.4M11.6 11v2.4M15 11.6h7');
  itemIcon[`knife${t}`] = `<g transform="rotate(-28 16 16)"><path d="M12 13.4h14.4q3.4.8 5 3-4 1.8-8 1.8H12z" fill="#d5dce0"/><path d="M12 17h17.6q-2.6 1.2-6.2 1.2H12z" fill="#8f999f"/><path d="M10.4 11.4H12v9h-1.6z" fill="${trim}"/><path d="M1.4 13.6q4.4-1 9 0v5q-4.6 1.2-9 0z" fill="${grip}"/><path d="M3.6 13.4v5.4M6 13.2v5.8M8.4 13.4v5.4" stroke="#0005" stroke-width=".9"/></g>`;
}
for (const [t, [main, edge]] of [['#b98a52', '#7a5230'], ['#c3ced8', '#66727f'], ['#3cc2b0', '#1d6f74']].entries())
  itemIcon[`armor${t + 1}`] = `<path d="M10 4l6 3 6-3 7 5-3 6-3-1v14H9V14l-3 1-3-6z" fill="${main}" stroke="${edge}" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 7v21M9 20h14" stroke="${edge}" stroke-width="1.4"/>`;

// 인챈트: 조각과 효과 그림(e_ 뒤가 효과 이름), 잠긴 칸
const ink = (d: string, more = '') => `<path d="${d}" stroke="#5a3f86" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${more}`;
const red = (d: string, more = '') => `<path d="${d}" stroke="#c23a24" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${more}`;
Object.assign(itemIcon, {
  shard: '<path d="M16 2l7 9-3 17-6 2-5-8 1-12z" fill="#8f6be0"/><path d="M16 2l1 12-3 16-5-8 1-12z" fill="#b79bf5"/><path d="M16 2l7 9-6 3z" fill="#e4d8ff"/><path d="M25 17l4 4-3 7-4-3z" fill="#6f4cc4"/><path d="M27 4l.9 2.1L30 7l-2.1.9L27 10l-.9-2.1L24 7l2.1-.9z" fill="#ffe9a0"/>',
  e_lock: '<rect x="8" y="14" width="16" height="12" rx="3" fill="#a08c6a"/><path d="M11.5 14v-3.5a4.5 4.5 0 0 1 9 0V14" stroke="#a08c6a" stroke-width="2.6" fill="none"/>',
  e_reload: ink('M25 16a9 9 0 1 1-3-6.7M23 4v6h-6'),
  e_mag: ink('M10 5h10l3 22H12z', '<path d="M13 11h7M13.6 16h7M14.2 21h7" stroke="#d2a24a" stroke-width="2.4"/>'),
  e_kick: ink('M16 27V8M10 14l6-6 6 6', '<path d="M7 27h18" stroke="#d2a24a" stroke-width="3" stroke-linecap="round"/>'),
  e_barrel: ink('M3 16h20M18 11l5 5-5 5', '<circle cx="28" cy="16" r="2" fill="#d2a24a"/>'),
  e_quick: ink('M5 12h17l-4-5M27 20H10l4 5'),
  e_might: red('M16 4v7M16 21v7M4 16h7M21 16h7M8 8l4 4M24 24l-4-4M24 8l-4 4M8 24l4-4', '<circle cx="16" cy="16" r="3" fill="#ffb02e"/>'),
  e_vital: red('M16 3v6M16 23v6M3 16h6M23 16h6', '<circle cx="16" cy="16" r="8" stroke="#c23a24" stroke-width="2.4" fill="none"/><circle cx="16" cy="16" r="2.6" fill="#ffb02e"/>'),
  e_rapid: red('M5 7l8 9-8 9M12 7l8 9-8 9M19 7l8 9-8 9'),
  e_run: ink('M9 25C9 13 15 6 27 5c0 11-6 17-15 17M9 25L18 14'),
  e_hush: ink('M10 5c5 0 6 5 5 10 0 4 0 5-3 5s-4-3-4-7c0-4 0-8 2-8zM10 24h4M4 28L28 5'),
  e_sharp: red('M6 26l4-4M8 19l5 5M12 20L26 5l-1 6-9 12z'),
  e_roll: ink('M7 20a9 9 0 1 1 9 7M7 20l-3-4M7 20l4-3'),
  e_pack: '<rect x="4" y="9" width="24" height="17" rx="3" fill="#e9ecea" stroke="#5a3f86" stroke-width="2.2"/><path d="M16 12.5v10M11 17.5h10" stroke="#2f9e5b" stroke-width="3.4"/><path d="M12 9V6h8v3" stroke="#5a3f86" stroke-width="2.2" fill="none"/>',
  e_kill: ink('M16 27C4 18 5 8 11 7c3 0 4 2 5 4 1-2 2-4 5-4 6 1 7 11-5 20z', '<path d="M16 13v7M12.5 16.5h7" stroke="#2f9e5b" stroke-width="2.6"/>'),
  e_rare: ink('M3 22c4-4 7-4 10 0s7 4 10 0 5-3 6-2M7 13c5-6 11-6 15 0-4 5-10 5-15 0zM22 13l5-4v8z'),
  e_hp: red('M16 27C4 18 5 8 11 7c3 0 4 2 5 4 1-2 2-4 5-4 6 1 7 11-5 20z'),
  e_reach: ink('M4 28l4-4M6 21l5 5M10 22L26 4l-2 9-11 12z', '<path d="M20 28h9M26 25l3 3-3 3" stroke="#d2a24a" stroke-width="2.2" fill="none"/>'),
  e_swift: ink('M12 21L27 5l-1 7-9 12zM8 20l5 5', '<path d="M3 8h9M3 13h6M3 18h3" stroke="#d2a24a" stroke-width="2.4" stroke-linecap="round"/>'),
  e_helm: ink('M5 21C5 10 10 5 16 5s11 5 11 16zM5 21v4h7l4-5 4 5h7v-4M16 5v9'),
  e_ward: ink('M8 5l8 3 8-3 3 8c0 8-5 12-11 15C10 25 5 21 5 13z', '<path d="M10 15l12 5" stroke="#d2a24a" stroke-width="2.6" stroke-linecap="round"/>'),
  e_brace: ink('M11 3v8M21 3v8M11 21v8M21 21v8M8 11h16v10H8z', '<circle cx="16" cy="16" r="2.8" fill="#d2a24a"/>'),
  e_knee: ink('M3 12h26v8H3z', '<path d="M12 10h8v12h-8z" stroke="#d2a24a" stroke-width="2.6" fill="none"/>'),
  e_harvest: ink('M16 28V12M16 20c-5 0-7-3-7-6 4 0 7 2 7 6zM16 20c5 0 7-3 7-6-4 0-7 2-7 6zM16 12c-3-3-3-6 0-9 3 3 3 6 0 9z'),
  e_sell: ink('M4 14l2-8h20l2 8M6 14v13h20V14M4 14c2 3 6 3 8 0 2 3 6 3 8 0 2 3 6 3 8 0', '<circle cx="16" cy="22" r="2.6" fill="#d2a24a"/>'),
  e_order: ink('M7 4h18v24l-4-3-5 3-5-3-4 3z', '<path d="M11 11h10M11 16h7" stroke="#d2a24a" stroke-width="2.6" stroke-linecap="round"/>'),
  e_stride: ink('M9 4h8v12l9 4c2 1 2 3 2 6H9z', '<path d="M3 10h4M2 16h5M3 22h4" stroke="#d2a24a" stroke-width="2.4" stroke-linecap="round"/>'),
  e_wait: ink('M7 4c14 0 18 6 18 13M25 17v3a4 4 0 0 1-8 0', '<circle cx="8" cy="20" r="6" stroke="#d2a24a" stroke-width="2.4" fill="none"/><path d="M8 17v3l2 1" stroke="#d2a24a" stroke-width="2" fill="none"/>'),
  e_gold: ink('M4 11h24v10H4z', '<path d="M14 9h4v14h-4z" fill="#ffb02e"/>'),
  e_catch: ink('M3 14c5-6 12-6 17 0-5 6-12 6-17 0zM20 14l6-4v8z', '<circle cx="23" cy="25" r="4.500" fill="#ffb02e"/>'),
  e_solid: red('M16 4l10 4c0 9-3 16-10 20C9 24 6 17 6 8z'),
});

// 은행의 돈, 상점의 낚싯대와 땅 확장
// 금화: 아래로 비치는 두께, 밝은 테두리와 오목한 바탕, 도드라진 ₩, 비스듬한 반사
itemIcon.coin = '<circle cx="16" cy="17.6" r="13.6" fill="#8a5312"/><circle cx="16" cy="15.2" r="13.6" fill="#a8681a"/><circle cx="16" cy="15" r="12.6" fill="#ffd75e"/><path d="M16 27.6A12.6 12.6 0 0 0 28.6 15h-2.4A10.2 10.2 0 0 1 16 25.2z" fill="#e79a22"/><circle cx="16" cy="15" r="10.2" fill="#d98c1f"/><circle cx="16" cy="15.7" r="9.6" fill="#f6b435"/><g fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.2 11.4l2.7 8.6 3.1-8 3.1 8 2.7-8.6M8.8 15.7h14.4" stroke="#fff0a8"/><path d="M10.2 10.6l2.7 8.6 3.1-8 3.1 8 2.7-8.6M8.8 14.9h14.4" stroke="#8a5312"/></g><path d="M5.6 11.4A11.2 11.2 0 0 1 12.6 4.5" stroke="#fffbe0" stroke-width="1.8" stroke-linecap="round" fill="none"/>';
itemIcon.rod = '<path d="M5 29L23 5" stroke="#8a5a2c" stroke-width="2.8" stroke-linecap="round"/><path d="M5 29l5-6.7" stroke="#4a2e1a" stroke-width="4.4" stroke-linecap="round"/><circle cx="12.5" cy="22.5" r="2.6" fill="#c3ced8" stroke="#66727f"/><path d="M23 5c5 1 5 9 4 15" stroke="#66727f" stroke-width="1" fill="none"/><circle cx="27" cy="22" r="3" fill="#f5f1e8"/><path d="M24 22a3 3 0 0 1 6 0z" fill="#e8301c"/>';
itemIcon.tractor = '<rect x="5" y="25" width="22" height="2.4" rx="1.2" fill="#00000022"/><path d="M12 12h12l3 3v6H12z" fill="#c8402f"/><path d="M13 13.2h10.5l1.8 1.8H13z" fill="#e87a63"/><path d="M6 9.5h1.8v7H13V21H6z" fill="#a83324"/><path d="M12.8 12l-1.6-5" stroke="#4c5359" stroke-width="1.5"/><circle cx="10.6" cy="6.6" r="2" fill="none" stroke="#2b2725" stroke-width="1.4"/><rect x="21" y="5.6" width="2" height="6.6" rx="1" fill="#4c5359"/><circle cx="10" cy="20.6" r="6.4" fill="#2b2725"/><circle cx="10" cy="20.6" r="3.2" fill="#f1dfb8"/><circle cx="10" cy="20.6" r="1.1" fill="#d9a441"/><circle cx="24" cy="23" r="4" fill="#2b2725"/><circle cx="24" cy="23" r="1.9" fill="#f1dfb8"/>';
itemIcon.barn = '<path d="M16 9V3" stroke="#7a5230" stroke-width="1.6"/><g stroke="#f1dfb8" stroke-width="2" stroke-linecap="round"><path d="M16 4l5-2.4M16 4l4.6 3M16 4l-5-2.4M16 4l-4.6 3" /></g><circle cx="16" cy="4" r="1.4" fill="#d9a441"/><path d="M6 15l10-7 10 7z" fill="#c8402f"/><path d="M8 15h16v14H8z" fill="#9a6a3f"/><path d="M11 15v14M21 15v14" stroke="#7a5230" stroke-width="1"/><path d="M8 18.5h16M8 25.5h16" stroke="#4c5359" stroke-width="1.4"/><rect x="13.4" y="16.6" width="5.2" height="10.6" rx="1.2" fill="#2b211a" stroke="#f1dfb8" stroke-width="1.2"/><rect x="14.4" y="21" width="3.2" height="5.4" rx=".6" fill="#f2b632"/>';
itemIcon.tower = '<path d="M19 9l12-4v7zM13 9L1 5v7z" fill="#ffe08a" opacity=".75"/><path d="M12 13h8l2.4 16H9.6z" fill="#f1dfb8"/><path d="M11.6 16h8.8l.6 4h-10zM10.7 24h10.6l.5 3H10.2z" fill="#c8402f"/><path d="M12.6 6.5h6.8V12h-6.8z" fill="#ffcf5a"/><path d="M11 7l5-5 5 5z" fill="#c8402f"/><path d="M10.4 11.6h11.2v1.8H10.4z" fill="#4c5359"/><path d="M14.6 25.5h2.8V29h-2.8z" fill="#6b4226"/><path d="M7 29h18v1.6H7z" fill="#9b9488"/>'
itemIcon.field = '<path d="M16 10l14 8-14 8L2 18z" fill="#6b4226"/><path d="M2 18v4l14 8 14-8v-4l-14 8z" fill="#4a2e1a"/><path d="M8.5 14.3l14 8M12.2 12.2l14 8M4.8 16.4l14 8" stroke="#8a5a36" stroke-width="1.4"/><path d="M16 17V9" stroke="#4f8a2a" stroke-width="2"/><path d="M16 10c-1-5-5-6-8-5 1 4 4 6 8 5zm0 0c1-5 5-6 8-5-1 4-4 6-8 5z" fill="#7cc95a"/>';

// 창 머리의 문장: 가판대, 모루와 망치, 금고, 나침반, 등대, 책, 톱니, 등짐, 옷걸이
itemIcon.w_shop = '<path d="M5 14h22v14H5z" fill="#a9713f"/><path d="M5 20h22" stroke="#7b4a28" stroke-width="2"/><path d="M8 22h16v6H8z" fill="#7b4a28"/><path d="M4 5h24l2 8a3.5 3.5 0 0 1-7 0 3.5 3.5 0 0 1-7 0 3.5 3.5 0 0 1-7 0 3.5 3.5 0 0 1-7 0z" fill="#cf4632"/><path d="M9.5 5H15l1 8a3.5 3.5 0 0 1-7 0zM21 5h-.5l2.5 8a3.5 3.5 0 0 0 7 0L28 5z" fill="#fff3dc"/>';
itemIcon.w_smith = '<path d="M3 15h21c0 4-3 5-6 6v3h4v4H8v-4h4v-3c-5 0-8-2-9-6z" fill="#3c444b"/><path d="M3 15h21v2.4H4z" fill="#7d8890"/><path d="M12 11L25 3" stroke="#8a5530" stroke-width="3" stroke-linecap="round"/><path d="M6.5 9.5l5.5-3 3.4 6-5.5 3z" fill="#59636b"/><path d="M25 13l3-2M26 17h4M24 9l1-3" stroke="#ff8a2a" stroke-width="1.8" stroke-linecap="round"/>';
itemIcon.w_bank = '<rect x="3" y="4" width="26" height="22" rx="4" fill="#23614f"/><rect x="6" y="7" width="20" height="16" rx="2" fill="#317c66" stroke="#d7a84a" stroke-width="1.4"/><circle cx="16" cy="15" r="5.4" fill="#d7a84a"/><circle cx="16" cy="15" r="2.2" fill="#6b4a14"/><path d="M16 8.6v12.8M9.6 15h12.8" stroke="#6b4a14" stroke-width="1.5"/><path d="M6 26h4v3H6zM22 26h4v3h-4z" fill="#174439"/>';
itemIcon.w_lands = '<circle cx="16" cy="16" r="13" fill="#b9862c"/><circle cx="16" cy="16" r="10.5" fill="#fff6e0"/><path d="M16 6.5l3 9.5h-6z" fill="#cf4632"/><path d="M16 25.5l3-9.5h-6z" fill="#3a6f8f"/><circle cx="16" cy="16" r="1.6" fill="#4c2b16"/>';
itemIcon.w_tower = itemIcon.tower;
itemIcon.w_book = '<path d="M3 7c5-2 9-2 13 1 4-3 8-3 13-1v19c-5-2-9-2-13 1-4-3-8-3-13-1z" fill="#7b4a28"/><path d="M5 7.6c4-1.4 7.6-1 10.4 1.4v15.6C12.400 22.600 9 22.400 5 23.600zM27 7.600c-4-1.400-7.600-1-10.400 1.400v15.600c3-2 6.400-2.200 10.400-1z" fill="#fff6e0"/><path d="M7.500 12c2-.6 4-.4 5.600.5M7.500 16c2-.6 4-.4 5.600.5M19 12.500c1.600-.9 3.600-1.100 5.600-.5M19 16.500c1.600-.9 3.600-1.100 5.600-.5" stroke="#a9814f" stroke-width="1.300" fill="none"/>';
itemIcon.w_set = '<path d="M14 3h4l1 4 3 1.300 3.500-2.200 2.900 2.900L26.200 12.500l1.300 3 4 .5v0l-4 1-1.300 3.200 2.200 3.500-2.900 2.900-3.500-2.200-3 1.300-1 4h-4l-1-4-3-1.300-3.500 2.200-2.900-2.900 2.200-3.500L4.500 17l-4-1 4-1 1.300-3L3.600 8.500l2.900-2.900L10 7.800 13 6.500z" fill="#5a6670"/><circle cx="16" cy="16" r="5" fill="#fff2d2"/>';
itemIcon.w_hero = '<path d="M5 30c0-7 4-10 11-10s11 3 11 10z" fill="#d9563f"/><circle cx="16" cy="14" r="8.500" fill="#f2b184"/><path d="M7 14C6 6 10 3 16 3s11 3 9 11c-1-3-3-4-5-5-3 2-8 2-10 1-2 1-2 2-3 4z" fill="#6b3f22"/><circle cx="13" cy="15" r="1.300" fill="#2c1810"/><circle cx="19" cy="15" r="1.300" fill="#2c1810"/>';
itemIcon.w_skill = '<path d="M16 8v6M16 14c0 4-9 2-9 8M16 14c0 4 9 2 9 8M16 14v8" stroke="#4c2b16" stroke-width="2.4" fill="none"/><circle cx="16" cy="6.500" r="4.500" fill="#ffc23d" stroke="#4c2b16" stroke-width="1.600"/><circle cx="7" cy="25" r="3.800" fill="#4f8f3a" stroke="#4c2b16" stroke-width="1.600"/><circle cx="16" cy="25" r="3.800" fill="#2b7fa8" stroke="#4c2b16" stroke-width="1.600"/><circle cx="25" cy="25" r="3.800" fill="#c4482f" stroke="#4c2b16" stroke-width="1.600"/>';
itemIcon.w_bag = '<path d="M11 8V6a5 5 0 0 1 10 0v2" stroke="#4c2b16" stroke-width="2.400" fill="none"/><path d="M6 14c0-5 3-7 10-7s10 2 10 7v12c0 2-1 3-3 3H9c-2 0-3-1-3-3z" fill="#a9713f"/><path d="M6 14c0-5 3-7 10-7s10 2 10 7c-3 4-17 4-20 0z" fill="#7b4a28"/><rect x="9" y="19" width="14" height="7" rx="2" fill="#8d5a33" stroke="#d7a84a" stroke-width="1.200"/><rect x="14" y="15" width="4" height="5" rx="1" fill="#d7a84a"/>';
itemIcon.w_skin = '<path d="M16 9V7a2.500 2.500 0 1 0-2.500-2.500" stroke="#4c2b16" stroke-width="1.800" fill="none"/><path d="M11 9l-8 5 3 5 3-1.500V29h14V17.500L26 19l3-5-8-5c-2 3-8 3-10 0z" fill="#cf4632"/><path d="M9 22h14v3H9z" fill="#ffd76a"/>';

// 땅 목록의 그림엽서: 그 땅에서 가장 먼저 눈에 띄는 것
itemIcon.home = '<path d="M0 0h32v32H0z" fill="#8fd6f2"/><circle cx="25" cy="7" r="3.5" fill="#fff0b8"/><path d="M0 19h32v13H0z" fill="#23a5b5"/><path d="M0 22q4-2 8 0t8 0 8 0 8 0v2q-4-2-8 0t-8 0-8 0-8 0z" fill="#d8f6f4"/><ellipse cx="15" cy="27" rx="13" ry="5" fill="#f0d79a"/><ellipse cx="15" cy="25.5" rx="10.5" ry="3.6" fill="#6fb84a"/><path d="M14 25c-1-6 0-10 3-14" stroke="#8a5a36" stroke-width="2" fill="none"/><path d="M17 11c-5-4-9-2-11 2 4-1 7-1 11-2zm0 0c-3-6-7-6-9-5 3 1 6 2 9 5zm0 0c1-6 6-6 8-5-3 1-6 2-8 5zm0 0c5-2 9 0 10 4-3-2-6-3-10-4z" fill="#3f9a45"/>';
itemIcon.desert = '<path d="M0 0h32v32H0z" fill="#f9d48f"/><circle cx="9" cy="8" r="4" fill="#fff4cf"/><path d="M17 18V9l3-1h7l3 2v8z" fill="#c4703a"/><path d="M17 12h13M17 15h13" stroke="#e39a5c" stroke-width="1"/><path d="M0 19q8-6 17-1t15-1v15H0z" fill="#e8b061"/><path d="M0 26q10-7 20-2t12 0v8H0z" fill="#d1903f"/><path d="M10 28V15M10 23H6v-4M10 21h4v-3.5" stroke="#4f9a48" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
itemIcon.volcano = '<path d="M0 0h32v32H0z" fill="#8a4a58"/><path d="M15 9c-4-2-2-5 1-5 0-3 5-4 6-1 4 0 4 4 1 5z" fill="#d8a7a0"/><path d="M2 28L12 10h8l10 18z" fill="#332a33"/><path d="M20 10l10 18H19z" fill="#241d26"/><path d="M12 10h8l-1.5 2.5-1.5-1-2 2-1.5-1.5z" fill="#ffb03a"/><path d="M15 12c-2 5 2 6 0 10s-2 4-2 7h4c0-4 3-5 2-9s-2-4-2-8z" fill="#ff5a1f"/><path d="M0 27q8-3 16 0t16 0v5H0z" fill="#ff7a2a"/><path d="M0 29.5q8-2 16 0t16 0V32H0z" fill="#ffc04a"/>';
itemIcon.polar = '<path d="M0 0h32v32H0z" fill="#b9e1f5"/><path d="M0 18l7-9 5 5 6-10 7 9 7-4v9z" fill="#8fbfe0"/><path d="M4 23l5-10 4 3 5-9 5 8 5 8z" fill="#f4fbff"/><path d="M18 7l5 8 5 8h-9l-3-8z" fill="#a9d4ee"/><path d="M0 22h32v10H0z" fill="#1f6fa5"/><path d="M4 23h24l-6 5H9z" fill="#5fb0d8"/><path d="M1 28h7l-1.5 2h-4zM22 29h8l-1.5 2h-5z" fill="#eaf8ff"/>';
itemIcon.storm = '<path d="M0 0h32v32H0z" fill="#5b6b80"/><path d="M0 11c3-5 8-5 10-2 2-4 9-4 11 0 3-3 8-2 11 1V0H0z" fill="#323d4e"/><path d="M19 9l-5 8h4l-3 8 9-11h-4l3-5z" fill="#ffe36a"/><path d="M0 24l3-9h7l3 9zM24 24l2-7h6v7z" fill="#3b4246"/><path d="M3 15h7l.6 2H2.4zM26 17h6v1.6h-6.4z" fill="#6f8f4a"/><path d="M0 23q4-2 8 0t8 0 8 0 8 0v9H0z" fill="#2c4f66"/><path d="M0 27q4-2 8 0t8 0 8 0 8 0" stroke="#a9c4d4" stroke-width="1.2" fill="none"/><path d="M5 12l-2 5M28 11l-2 4M14 13l-1 3" stroke="#b9cde0" stroke-width="1"/>';
