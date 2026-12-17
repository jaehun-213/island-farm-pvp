import { defineConfig } from '@playwright/test';

// 빌드 결과(dist)를 미리보기 서버로 띄워 Pages와 같은 파일을 검사한다
export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:4173' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
});
