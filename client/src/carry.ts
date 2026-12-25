// 진행 옮기기: 저장을 눌러 담은 주소(#load=)를 만들고, 그 주소로 열리면 물어본 뒤 이어서 한다. 서버가 생기면 없앤다
import ko from '../../lang/ko.json';

const KEY = 'island-farm', MARK = '#load=';
const through = async (data: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(by)).arrayBuffer());

export const saveLink = async () => {
  const bytes = await through(new TextEncoder().encode(localStorage.getItem(KEY) ?? ''), new CompressionStream('deflate-raw'));
  const text = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  return location.origin + location.pathname + MARK + text;
};

const wealth = (save: string | null) => {
  const { money, bank = 0 } = JSON.parse(save!).farm;
  if (!Number.isFinite(money + bank)) throw 0;
  return (money + bank).toLocaleString();
};
const unpack = async () => {
  try {
    const bytes = Uint8Array.from(atob(location.hash.slice(MARK.length).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const save = new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw')));
    // 진행에는 태그가 들어갈 일이 없다. 남이 만든 주소로 화면에 다른 것을 끼워 넣지 못하게 한다
    return save.includes('<') ? null : { save, wealth: wealth(save) };
  } catch {
    return null; // 메신저가 주소를 자른 경우 등
  }
};
const ask = async () => {
  const got = await unpack(), box = document.getElementById('carry')!;
  const line = (tag: string, text: string) => box.appendChild(Object.assign(document.createElement(tag), { textContent: text }));
  line('b', got ? ko.carry.ask : ko.carry.broken);
  if (got) {
    line('p', `${ko.carry.there} ${got.wealth}${ko.won}`);
    try { line('p', `${ko.carry.here} ${wealth(localStorage.getItem(KEY))}${ko.won} · ${ko.carry.lost}`); } catch {} // 이 기기에서 처음 하는 경우
  }
  box.hidden = false;
  await new Promise<void>((done) => {
    if (got) line('button', ko.carry.yes).onclick = () => { localStorage.setItem(KEY, got.save); done(); };
    line('button', got ? ko.carry.no : ko.carry.ok).onclick = () => done();
  });
  box.remove();
  history.replaceState(null, '', location.pathname);
};
if (location.hash.startsWith(MARK)) await ask();
addEventListener('hashchange', () => location.hash.startsWith(MARK) && location.reload()); // 게임이 열린 탭에 주소를 붙여 넣은 경우
