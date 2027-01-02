// S1~S6을 1920x1080, 높음 화질로 똑같이 찍고 성능을 한 명령으로 잰다. 먼저 `npx vite build`
// 쓰는 법: node tools/quality/run.mjs <폴더> [견줄 폴더]
import { spawn } from 'child_process';
import { createServer } from 'http';
import { mkdirSync, readFileSync, readdirSync, statSync } from 'fs';
import { extname, join } from 'path';
const [dir, before] = process.argv.slice(2), here = new URL('.', import.meta.url).pathname, dist = process.env.DIST ?? join(here, '../../dist');
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer((q, a) => {
  let f = join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); a.writeHead(200, { 'content-type': type[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f)); } catch { a.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
mkdirSync(dir, { recursive: true });
const env = { ...process.env, PORT: server.address().port, SIZE: process.env.SIZE ?? '1920x1080', EXT: 'jpg' };
const tool = (name, ...args) => new Promise((ok, no) => spawn(process.execPath, [join(here, name + '.mjs'), ...args], { env, stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error(name + ' ' + args)) : ok())));
// 브라우저는 한꺼번에 셋까지만 켠다. 시간을 재는 것은 사진을 다 찍은 뒤 따로 한다
await Promise.all([
  tool('stills', dir, 'S1-day', 'S1-sunset', 'S1-night', 'S4-sunset').then(() => tool('fx', dir, 'land:0')),
  tool('stills', dir, 'S2-day', 'S2-sunset', 'S3-day', 'S3-sunset', 'S4-night'),
  tool('fx', dir, 'fight').then(() => tool('fx', dir, 'land:1')),
]);
await tool('perf', join(dir, 'perf.json'));
server.close();
if (before) {
  // 같은 장면이 나왔는지: 파일이 한 글자도 다르지 않은지 본다
  const list = readdirSync(dir).filter((f) => f.endsWith('.jpg')), other = list.filter((f) => { try { return !readFileSync(join(dir, f)).equals(readFileSync(join(before, f))); } catch { return true; } });
  console.log(`똑같은 사진 ${list.length - other.length}/${list.length}`, other.join(' '));
}
