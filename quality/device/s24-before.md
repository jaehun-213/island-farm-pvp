# 진짜 기기에서 잰 값: 고치기 전 (2027-01-02 22:22 받음)

- 재는 곳: 배포된 `measure.html`(2027-01-02 배포본, 퀄리티 작업을 합치기 전). 10초 준비 뒤 30초씩(중간·낮음은 5초, 10초) 세 번, 가운데 값.
- 기기: Samsung Xclipse 940(Vulkan 1.3.304, OpenGL ES 3.2), CPU 10개, 화면 384x832 x2.8125, 크롬 159
- 값은 1000분의 1초, 중간/p95/p99. 간격은 화면에 나온 간격(60Hz에 맞춰짐), CPU는 한 장면의 자바스크립트 시간. 그래픽카드 시간은 이 기기가 알려 주지 않는다.
- "끝까지 기다린" 값은 단계마다 그래픽카드가 끝나기를 기다려 실제보다 크고, 나눈 값의 합은 전체와 맞지 않는다. 무엇이 무거운지 순서만 본다.

| 화질·장면 | 크기 | 간격 | CPU | 가장 긴 간격 | 끝까지 기다린 한 장면 | 나눈 값 |
|---|---|---|---|---|---|---|
| 높음 S1 | 1920x1080 | 16.7/16.8/16.9 | 5.7/6.8/7.2 | 17.4 | 33.8 | 번짐·빛줄기 83.4, 그림자 54.0, 본 장면 45.9, 물에 비친 모습 11.2, 마무리 10.0 |
| 높음 S6 | 1920x1080 | 16.7/16.8/16.9 | 6.9/8.5/9.7 | 33.6 | 39.4 | 번짐·빛줄기 93.9, 그림자 58.6, 본 장면 39.8, 물에 비친 모습 9.6, 마무리 9.1 |
| 중간 S1 | 1920x1080 | 16.7/16.8/16.9 | 5.4/6.8/7.3 | 17.0 | 37.1 | 번짐·빛줄기 89.3, 그림자 56.2, 본 장면 42.6, 물에 비친 모습 12.0, 마무리 11.9 |
| 중간 S6 | 1920x1080 | 16.7/16.8/16.9 | 6.9/8.3/9.3 | 33.4 | 39.9 | 번짐·빛줄기 95.7, 그림자 58.9, 본 장면 35.1, 물에 비친 모습 10.3, 마무리 9.6 |
| 낮음 S1 | 1280x720 | 16.7/16.8/16.9 | 5.2/6.4/6.9 | 28.1 | 26.7 | 본 장면 32.0, 그림자 7.6 |
| 낮음 S6 | 1280x720 | 16.7/16.8/16.9 | 6.9/8.7/9.6 | 18.0 | 35.9 | 본 장면 29.2, 그림자 6.6 |

숨기면 줄어드는 시간(높음):
- S1: Group·MeshStandardMaterial#48 5.9, Mesh·MeshBasicMaterial#36 5.3, Group·MeshStandardMaterial#46 4.7, SkinnedMesh·MeshStandardMaterial#7 4.4, Mesh·MeshStandardMaterial#47 4.4, Mesh·MeshStandardMaterial#8 3.7, Mesh·MeshStandardMaterial#5 3.5, Group·MeshStandardMaterial#75 3.3
- S6: SkinnedMesh·MeshStandardMaterial#7 7.8, Mesh·MeshStandardMaterial#3 7.5, Mesh·MeshStandardMaterial#86 5.8, SkinnedMesh·MeshStandardMaterial#91 5.3, PerspectiveCamera#39 5.1, Mesh·MeshStandardMaterial#4 4.9, Mesh·MeshBasicMaterial#36 4.9, Object3D#38 4.2
