import { defineConfig } from 'vite';

// 배포 버전 표시용: Actions에서는 커밋 앞 7자리, 로컬에서는 "dev"
const version = (process.env.GITHUB_SHA ?? 'dev').slice(0, 7);

export default defineConfig({
  root: 'client',
  base: './',
  define: { __VERSION__: JSON.stringify(version) },
  build: { outDir: '../dist', emptyOutDir: true, rolldownOptions: { input: ['client/index.html', 'client/app.html'] } },
  test: { root: '.', include: ['shared/**/*.test.ts', 'tests/unit/**/*.test.ts'] },
});
