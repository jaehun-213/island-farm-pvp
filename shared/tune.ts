import look from '../data/look.json';

// 기기에 맞춰 화면을 스스로 조절하는 규칙. 느리면 해상도(scale)부터 조금씩 줄이고, 그래도 느리면 화질(level)을 한 단계 내린다.
// 오래 넉넉하면 거꾸로 되돌린다. bottom은 스스로는 더 내리지 않는 화질
export const createTune = (start: number, bottom: number) => {
  const last = look.scales.length - 1;
  const now = { level: start, scale: 0, fixed: false, cap: 60 }; // cap: 기기가 1초에 그리게 해 주는 횟수
  let slow = 0, calm = 0, wait = 0, sinceUp = Infinity, enough = false, checked = false;
  return {
    now,
    hold() { [slow, wait] = [0, look.holdSeconds]; }, // 장소를 옮긴 직후는 섬을 짓느라 잠깐 느리므로 세지 않는다
    // 화면을 그리지 않고 잰 기기의 빠르기. 저전력 모드 아이폰은 30번뿐이라, 이때 화질을 내려 봐야 깨지기만 한다
    settle(hz: number) {
      now.cap = Math.min(60, hz);
      if (now.cap < look.saverFps) slow = 0; // 묶여 있을 뿐 느린 것이 아니다
      checked = true;
    },
    // 1초마다. 'probe'면 기기 빠르기를 재 달라는 뜻, 'step'이면 now가 바뀌었다
    report(fps: number): 'probe' | 'step' | undefined {
      if (wait > 0) return void wait--;
      if (fps > now.cap * 1.2) now.cap = 60; // 저전력 모드를 껐다
      sinceUp++;
      const k = now.cap / 60;
      slow = fps < look.minFps * k ? slow + 1 : 0;
      calm = fps > look.easyFps * k ? calm + 1 : 0;
      if (now.fixed) return;
      if (slow >= 3 && (now.scale < last || now.level > bottom)) {
        if (!checked) return 'probe';
        checked = false;
        slow = calm = 0;
        if (sinceUp < look.calmSeconds) enough = true; // 되돌리자마자 느려졌으면 이 기기에는 여기까지다
        if (now.scale < last) now.scale++;
        else now.level--, (now.scale = 0);
        return 'step';
      }
      if (calm >= look.calmSeconds && !enough && (now.scale > 0 || now.level < start)) {
        calm = sinceUp = 0;
        if (now.scale > 0) now.scale--;
        else now.level++, (now.scale = last);
        return 'step';
      }
    },
  };
};
