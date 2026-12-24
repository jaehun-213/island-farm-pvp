// 설치 앱을 받고, 이 브라우저에서 하던 진행을 앱으로 넘기는 페이지(app.html). 게임과 같은 주소라 저장을 그대로 읽는다
import ko from '../../lang/ko.json';

for (const id of ['title', 'about', 'get', 'getHelp', 'move', 'web'] as const) document.getElementById(id)!.textContent = ko.app[id];
let save: string | null = null, money = 0;
try {
  save = localStorage.getItem('island-farm');
  money = JSON.parse(save!).farm.money;
} catch {
  save = null;
}
const move = document.getElementById('move') as HTMLButtonElement;
move.disabled = !save;
document.getElementById('moveHelp')!.textContent = save ? ko.app.moveHelp.replace('{n}', money.toLocaleString()) : ko.app.noSave;
move.onclick = () => { location.href = `islandstakes://save?d=${encodeURIComponent(save!)}`; };
