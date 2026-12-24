// 가상 핸드폰에서 설치 앱 확인: 메뉴바를 꺼내도 화면 크기가 그대로인지, 진행 옮기기, 뒤로 가기. app.yml이 돌린다
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const pkg = 'io.github.jaehun213.islandstakes';
const adb = (c) => execSync(`adb ${c}`, { maxBuffer: 1e8 });
const text = (c) => adb(c).toString();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, s = 90) => {
  for (let i = 0; i < s; i++) {
    try { const v = await f(); if (v) return v; } catch {}
    await wait(1000);
  }
  shot('fail');
  throw new Error(`${what}: ${s}초 안에 되지 않음`);
};
const shot = (name) => writeFileSync(`app/build/shots/${name}.png`, adb('exec-out screencap -p'));
let wrong = 0; // 틀린 것이 있어도 끝까지 보고 마지막에 실패로 끝낸다
const same = (what, a, b) => { if (a !== b) wrong++; console.log(`확인 ${what}: ${a}${a === b ? '' : ` ← 틀림, 기대 ${b}`}`); };
// 앱 안의 게임 페이지에서 코드를 돌린다
const run = async (code) => {
  const pid = text(`shell pidof ${pkg}`).trim();
  adb(`forward tcp:9333 localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch('http://localhost:9333/json')).json()).find((p) => p.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const got = new Promise((ok) => { ws.onmessage = (e) => ok(JSON.parse(e.data)); });
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, returnByValue: true } }));
  const { result } = await got;
  ws.close();
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description);
  return result.result.value;
};
const bars = () => /type=navigationBars frame=\S+ visible=true/.test(text('shell dumpsys window')); // 메뉴바가 화면에 나와 있는지

mkdirSync('app/build/shots', { recursive: true });
adb(`shell am start -W -n ${pkg}/.MainActivity`);
await until('게임 열림', () => run('!!window.game && window.game.ready()'), 180);
await wait(5000);
shot('1-game');
same('화면 크기', await run('Math.round(screen.width * devicePixelRatio)'), 2340); // 아래 밀기·누르기 자리가 이 크기 기준이다
same('앱에서 열린 것을 게임이 안다', await run("document.getElementById('full').hidden && !document.fullscreenElement"), true);

const size = 'innerWidth + "x" + innerHeight';
const before = await run(size);
await run('window.sizes = []; addEventListener("resize", () => sizes.push(innerWidth + "x" + innerHeight))');
same('메뉴바가 숨어 있다', bars(), false);
console.log('화면', before, await run('devicePixelRatio + " " + screen.width + "x" + screen.height'));
for (let i = 0; i < 3; i++) {
  adb('shell input swipe 2335 540 1700 540 250'); // 오른쪽 끝에서 안으로 밀어 메뉴바를 꺼낸다
  same('메뉴바가 나왔다', bars(), true);
  shot(`2-bars-${i}`);
  same('메뉴바가 나와 있을 때 크기', await run(size), before);
  await wait(6000);
  same('메뉴바가 다시 숨었다', bars(), false);
}
same('크기가 바뀐 횟수', await run('sizes.length'), 0);
shot('3-after');

const farm = JSON.parse(await run("localStorage.getItem('island-farm')"));
farm.farm.money = 12345;
const link = `islandstakes://save?d=${encodeURIComponent(JSON.stringify(farm))}`;
const send = () => adb(`shell "am start -W -a android.intent.action.VIEW -d '${link}'"`);
const press = async (label) => {
  const [x1, y1, x2, y2] = await until(`${label} 버튼`, () => {
    adb('shell uiautomator dump /sdcard/ui.xml');
    return text('shell cat /sdcard/ui.xml').match(new RegExp(`text="${label}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`))?.slice(1).map(Number);
  }, 30);
  adb(`shell input tap ${(x1 + x2) >> 1} ${(y1 + y2) >> 1}`);
};
const money = 'JSON.parse(localStorage.getItem("island-farm")).farm.money';
send();
await wait(2000);
shot('4-ask');
await press('취소');
await wait(3000);
same('취소하면 진행이 그대로다', await run(money) !== 12345, true);
send();
await press('가져오기');
await until('진행 옮겨짐', () => run(`window.game?.ready() && ${money} === 12345 && !location.hash && !location.search`), 180);
console.log('확인 진행 옮기기');
await wait(4000);
shot('5-moved');

// 1분 넘게 계속 저장하다가 홈으로 나가 앱을 바로 꺼도 마지막 진행이 남아 있는지
await run("window.n = 0; window.t = setInterval(() => localStorage.setItem('probe', ++window.n), 500)");
await wait(75000);
const last = await run("clearInterval(window.t); localStorage.setItem('probe', ++window.n); String(window.n)");
adb('shell input keyevent 3');
await wait(1500);
adb(`shell am force-stop ${pkg}`);
adb(`shell am start -W -n ${pkg}/.MainActivity`);
await until('다시 열림', () => run('!!window.game && window.game.ready()'), 180);
same('바로 꺼도 마지막 저장이 남는다', await run("localStorage.getItem('probe')"), last);

const front = () => text('shell dumpsys activity activities').match(/ResumedActivity[^\n]*/)?.[0].includes(pkg) ?? false;
adb('shell input tap 1100 300'); // 한 번 만지면 뒤로 가기를 한 번 받아 줄 준비가 된다
await wait(1500);
adb('shell input keyevent 4');
await wait(700);
shot('6-back');
same('뒤로 가기 한 번은 남아 있다', front(), true);
adb('shell input keyevent 4');
await until('뒤로 가기 두 번이면 나감', () => !front(), 15);
console.log('확인 뒤로 가기');
if (wrong) process.exit(1);
