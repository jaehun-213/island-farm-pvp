// 한 구역(밭·주인공·풍차·오두막·물가)을 정해진 카메라와 빛으로 보는 시험 페이지를 짓는다. 게임 코드는 그대로 두고 짓는 동안만 단추를 끼워 넣는다
// 지을 소스 폴더에서: npx vite build -c <이 파일> --outDir <나올 폴더>
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
const here = dirname(fileURLToPath(import.meta.url)), src = process.cwd();
const swap = (code, from, to) => { if (!code.includes(from)) throw new Error(`끼워 넣을 곳이 없음: ${from}`); return code.replace(from, to); };
export default defineConfig({
  root: resolve(src, 'client'), base: './', define: { __VERSION__: '"zone"' },
  resolve: { alias: { '@day': resolve(src, 'data/day.json') } },
  build: { emptyOutDir: true, rolldownOptions: { input: [resolve(src, 'client/index.html')] } },
  plugins: [{ name: 'zone', enforce: 'pre', transform(code, id) {
    if (!id.endsWith('/client/src/main.ts')) return;
    code = swap(code, 'renderer.setAnimationLoop((t) => {', `zoneStart({ view, farm, options: typeof options === 'undefined' ? null : options, layout });\nrenderer.setAnimationLoop((t) => {\n  if (zoneHold()) return;`);
    code = swap(code, '  shared.uClear.value.set(', '  if (zoneFixed()) shared.uClear.value.set(0.05, 0.1); else shared.uClear.value.set('); // 정해진 카메라로 볼 때는 카메라 앞을 솎지 않는다
    return `import '${here}/pre.ts';\nimport { zoneStart, zoneHold, zoneFixed } from '${here}/zone.ts';\n${code}`;
  } }],
});
