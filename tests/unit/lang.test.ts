import { expect, test } from 'vitest';
import ko from '../../lang/ko.json';

test('화면 글자 파일에 제목과 버전 글자가 있다', () => {
  expect(ko.title).toBeTruthy();
  expect(ko.version).toBeTruthy();
});
