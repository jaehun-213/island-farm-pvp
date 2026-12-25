import { defineConfig } from '@playwright/test';

// 빌드 결과(dist)를 미리보기 서버로 띄워 Pages와 같은 파일을 검사한다
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true, // 파일이 아니라 테스트 하나씩 나눠 묶음마다 고르게 돈다
  expect: { timeout: 20_000 }, // 걸어가서 안내가 뜨기까지도 검사 서버에선 5초를 넘길 때가 있다
  timeout: 90_000, // 그래픽카드 없는 검사 서버는 아주 느려서 기본 30초로는 버튼을 여러 번 누르는 테스트가 끝나지 않는다
  // 타이틀을 건너뛰고(타이틀 테스트는 스스로 켠다), 항해일지가 저절로 펼쳐져 조작 테스트를 막지 않게 끈다(이야기 테스트는 스스로 켠다)
  use: { baseURL: 'http://localhost:4173', storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'island-story', value: 'off' }, { name: 'island-title', value: 'off' }] }] } },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
});
