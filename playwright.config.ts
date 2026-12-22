import { defineConfig } from '@playwright/test';

// 빌드 결과(dist)를 미리보기 서버로 띄워 Pages와 같은 파일을 검사한다
export default defineConfig({
  testDir: 'tests/e2e',
  expect: { timeout: 20_000 }, // 걸어가서 안내가 뜨기까지도 검사 서버에선 5초를 넘길 때가 있다
  timeout: 90_000, // 그래픽카드 없는 검사 서버는 아주 느려서 기본 30초로는 버튼을 여러 번 누르는 테스트가 끝나지 않는다
  use: { baseURL: 'http://localhost:4173' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
});
