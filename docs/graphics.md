# 그래픽 안내 (client/src/look/)

외부 에셋 없이 모양은 코드로, 표면은 셰이더(그래픽카드에서 화소마다 색을 계산하는 코드)로 만든다.

| 파일 | 하는 일 |
|---|---|
| common.ts | 해 방향·시간 같은 공용 값, 하늘색 계산식, 무늬 그림, 바람, 조각을 합치는 `join()`, 재질 `paint()` |
| sky.ts | 입체 구름을 시간대마다 한 번 그려 저장하고(그림 두 장: 지금 것과 다음 것), 이후 천천히 돌려 쓴다. 해·달·별, 물체를 비추는 하늘빛도 여기서 만든다 |
| daytime.ts | 시각(shared/day.ts, 수치는 data/day.json)과 장소 분위기를 합쳐 하늘·해·안개·바다·등불에 넣는다. 결투장은 늘 노을 |
| surface.ts | three.js 기본 재질에 얹는 것: 해 쪽으로 물드는 안개, 윤곽에 맺히는 빛, 둘레를 비추는 등불 여섯 개, 잔무늬 |
| water.ts | 큰 물결, 해안에서 부서지는 파도, 거품, 해 반짝임, 물에 비친 섬 |
| land.ts | 섬 모양, 모래·풀, 야자수, 바위, 먼 섬. 장소를 옮기거나 땅을 넓힐 때 `rebuild(크기, 풀 비울 곳, 소품 함수)`로 다시 만들고(내 섬 소품은 `homeDecor`), `stretch()`로 예전 크기에서 새 크기까지 늘리는 장면을 만든다 |
| props.ts | 오두막, 덤불, 해변 소품, 나무배, 돛단배 |
| models.ts | 흙칸, 작물 12종(땅마다 3종, `createCropField`가 같은 모양을 한 번에 그린다), 가판대, 갈매기 |
| biomes.ts | 다른 땅(사막·화산섬·남극·폭풍섬) 소품(선인장·천막·우물·화산·용암·얼음·이글루·피뢰침·난파선), 비와 번개, 밭 섬 공용 나룻배·탐험선, 개간 덮개 재질. 땅 색·먼 섬 색·분위기는 data/places.json `moods` |
| `wilds.ts` | 다른 땅의 뒤편 풍경: 모래 언덕·사암 절벽산, 용암 벌판, 얼음 절벽·얼음판 |
| icons.ts | 화면 단추·인챈트·창 문장 그림(SVG). 창 안의 작물·물고기·장비는 client/public/items·guns의 사진(tools/item-pictures.mjs, tools/gun-pictures.mjs로 다시 찍는다) |
| ../../window.css | 상점·은행·대장간 등 창의 꾸밈. 장소마다 색과 재질이 다르다(`#shop[data-win=…]`) |
| lobby.ts | 로비 건물 4채(상점·대장간·은행·스킨샵), 부두(깃발·등불·매어 둔 배), 분수, 등불 기둥, 의자, 글자 간판, PvP 폐허(무너진 벽·기둥·화로·마른 나무) |
| places.ts | 장소별 소품 배치: 로비(`lobbyDecor`), PvP 섬(`arenaDecor`). 자리는 shared/place.ts에서 받는다 |
| character.ts | 주인공, 갑옷 3등급, 총 드는 자세, 스카프 흔들림, 동작, 물고기 5종 |
| rig.ts | 캐릭터의 조각들을 재질마다 한 덩어리로 묶는 `fuse()`. 조각은 저마다 뼈 하나를 따라 움직인다 |
| crowd.ts | 화면 밖 작물·흙칸을 빼고 그리는 `Crowd` |
| hair.ts | 머리 모양 16가지(`hairOf`, 남자 8·여자 8. 나누는 목록은 data/heroes.json `sexes`). 주소 뒤에 `?lineup=hair`를 붙이면 나란히 보인다. 고르는 칸의 그림은 `node tools/item-pictures.mjs hair`로 다시 찍는다 |
| headshot.ts | 캐릭터 목록에 넣을 얼굴 사진을 게임 안에서 찍는다 |
| hands.ts | 1인칭에서 보이는 두 팔과 무기, 반동·재장전·칼질 동작 |
| guns.ts | 총 5종과 칼의 모델(3등급씩)과 쇠·나무 재질 |
| machines.ts | 트랙터(바퀴·수확대가 돈다)와 창고(모든 밭 섬에 처음부터 있다. 풍차가 돌고 든 만큼 창에 차오른다), 등대(층마다 하나의 모양에서 필요한 만큼만 그리고, 새 층은 따로 솟는다) |
| skins.ts | 스킨 6종의 옷 색·모자·등짐. 가게 그림은 tools/skin-pictures.mjs(갑옷 없이 한 장, 등급마다 한 장) |
| suits.ts | 스킨이 갑옷 위에 보이는 모습: 스킨 6종 × 갑옷 3등급(`suitOf`). 주소 뒤에 `?lineup=pirate`처럼 스킨 이름을 붙이면 등급별로 나란히 보인다 |
| keepers.ts | 로비 가게 주인 넷(다가가면 이쪽을 보고, 대장장이는 망치질을 한다) |
| critters.ts | 물가를 돌아다니는 작은 동물(게·사막여우·도롱뇽·펭귄·바다거북) |
| fx.ts | 알갱이 효과, 떠다니는 꽃가루 |
| sound.ts | 효과음과 바탕 소리 틀기. 소리는 tools/sounds.py가 진짜 녹음(CC0)을 겹쳐 client/public/sounds에 굽는다(장소별 바람·발소리는 data/music.json) |
| music.ts | 배경 음악 연주(곡은 data/music.json) |
| sight.ts | 두 점 사이를 물건이 가리는지 빠르게 본다(카메라를 가리는 것 비쳐 보이기) |
| lite.ts | 그래픽카드 없는 PC를 알아내 가벼운 재질·모양을 쓰게 한다. 재질은 `std()`, 모양의 잘게 나눈 정도는 `seg()`로 만든다 |
| view.ts | 화질 4단계(스스로 조절하는 규칙은 shared/tune.ts), 셰이더 미리 준비(`warm`), 빛 번짐·빛줄기·색 보정 |

분위기 수치는 `data/look.json`, 카메라 수치는 `data/scene.json`에 있다.

## 고친 뒤 확인하는 법
1. `npm run build` 후 `npx vite preview --port 4173`
   - QUALITY_CHECK.md의 항목을 잴 때는 `tools/quality/`를 쓴다(파일마다 첫 줄에 무엇을 재는지와 쓰는 법이 있다. 기본 포트 4199, `PORT=`로 바꾼다).
   - 고정 장면 S1~S6과 성능은 `npx vite build` 뒤 `node tools/quality/run.mjs <폴더> [견줄 폴더]` 한 줄이면 된다(1920x1080, 높음. 두 번 돌리면 사진이 한 글자도 다르지 않다). 고치기 전 것은 `quality/before/`에 있고 덮어쓰지 않는다.
   - 게임 전체를 진짜 입력으로 끝까지 해 보는 것은 `tools/quality/whole.mjs`.
   - 그래픽카드가 있는 진짜 기기의 속도는 배포된 주소의 `measure.html`에서 잰다(약 7분. 내 저장은 읽지도 바꾸지도 않는다). 이 컨테이너에서 잰 시간은 그래픽카드의 빠르기가 아니다.
2. `node tools/shot.mjs high` → `shots/`에 네 방향 화면이 저장된다. 직접 보고 가장 어색한 3가지를 고친다.
3. `npm test`, `npm run e2e`

주소 뒤에 `?q=high|mid|low|min`을 붙이면 화질이 고정된다. 그래픽카드가 없는 환경(GitHub Actions 등)은 자동으로 최저 화질이 되며, 그곳의 FPS는 실제 속도와 상관없다.

주소 뒤에 `?lineup`을 붙이면 장비별 캐릭터가 나란히 선다.

## 겪은 문제
- GitHub 자동 테스트는 그래픽카드가 없다. 최저 화질이 10프레임 아래로 떨어지면 시간 초과로 실패하므로, 무거운 것을 더한 뒤에는 `?q=min` 속도를 확인한다.
- 물 셰이더에서 경계선이 보이면 물 아래 바닥이 끝나 하늘이 비치는 것이다. `water.ts`의 바다 바닥 판(`bed`)을 지우지 않는다.
- 새 물체를 물에 비치게 하려면 `layers.enable(1)`을 켠다. 풀처럼 수가 많은 것은 켜지 않는다.
- 소품은 `rebuild` 끝에서 같은 재질끼리 구역(look.json `batch.cell`)별로 한 덩어리로 합쳐 그린다. 움직이거나 따로 찾아야 하는 것(blockers·boats·flames)만 따로 둔다. 풀은 `grass.cell` 구역으로 나눠 화면 밖은 그리지 않는다. 지름이 `batch.mirrorSize`보다 크고 물가에서 `batch.mirrorInland` 안쪽인 것만 물에 비치고(캐릭터는 places.json `arena.shore` 안쪽일 때만), `batch.shadowSize`보다 작은 것은 그림자를 드리우지 않는다. 로비·이지 섬 그리기 횟수 상한은 tests/e2e/perf.spec.ts가 지킨다.
- 속도 규칙(2026-12-29 최적화):
  - 캐릭터에 붙이는 조각은 `put()`으로만 더한다. 끝에서 `fuse()`가 재질마다 한 덩어리로 묶는다. 조각을 감추려면 그 뼈(Object3D)의 `visible`을 끈다.
  - 소품의 색·재질은 되도록 common.ts의 `main`을 함께 쓴다. 재질이 다르면 따로 그린다.
  - blockers도 평소에는 한 덩어리로 그리고, 카메라를 가려 비쳐 보일 때만 `split()`이 조각으로 되돌린다.
  - 자리 계산은 `view.render()`가 장면마다 한 번만 한다(`matrixWorldAutoUpdate`를 껐다). 지은 뒤에 움직이는 소품은 boats·flames에 넣거나 이름을 'moving'으로 한다. 아니면 움직여도 제자리에 그려진다.
  - 셰이더를 바꾸면 그리기 횟수와 계산 시간만 보지 말고 `tools/quality/versus.mjs`로 바꾸기 전 빌드와 견준다. 바닥처럼 화면을 많이 덮는 재질에서 그림을 여러 번 읽으면(특히 textureGrad) 장면 전체가 두세 배 느려진다(2027-01-02에 그랬다).
  - 마무리 효과는 절반 크기로 그리고 화면 전체는 마지막에 한 번만 칠한다(`createFinish`). 화면 전체를 다시 칠하는 단계를 더하지 않는다.
  - 한 장면 걸러 그리기(반사·그림자)는 바로 앞 장면이 아니라 평균(`gap`)을 보고 정한다. 한 번 늦었다고 더 무겁게 그리면 계속 늦어진다.
  - 섬을 지을 때 도는 큰 반복문(풀 심기 등) 안에서 Color·Vector3·글자를 새로 만들지 않는다. 섬에 닿을 때 멈칫한다. 주변광을 굽는 PMREMGenerator는 하나를 계속 쓴다.
  - 불러오는 동안은 하늘 굽기(한 번에 `bakeTiles`칸)와 셰이더 준비(`view.warm()`, compileAsync)만 하고, 다 되면 가려진 채 한 장면을 그려 본 뒤 연다. 연 뒤에 새로 준비되는 셰이더가 없어야 한다. 주변광은 처음부터 있어야 셰이더를 두 번 준비하지 않는다(sky.ts의 첫 `relight()`). 그 뒤에는 같은 판에 다시 그린다. 판을 새로 만들면 모든 재질을 다시 확인하느라 멈칫한다.
  - 섬은 `land.build()`(나눠 짓는 것, yield마다 쉰다)가 짓는다. 화면이 어두운 장소 이동은 `rebuild()`로 한 번에, 땅 넓히기와 개간 끝은 main.ts `buildStep()`이 한 장면에 scene.json `grow.build`초씩 짓는다. 다 지은 뒤에야 `coords`·`n`·`docks`를 바꾼다. 긴 반복문을 더하면 그 안에도 yield를 둔다.
  - 물건이 두 점 사이를 가리는지는 sight.ts의 `between()`으로 본다(Raycaster보다 2~10배 빠르고 답은 같다). 가리지 않을 것은 `raycast`를 빈 함수로 둔다.
  - 장면마다 도는 함수(스카프, 충돌, 가림)에서 배열·벡터를 새로 만들지 않는다. 결투장에서 한 장면에 만드는 메모리는 약 450KB다(`tools/quality/cost.mjs`).
  - 섬을 떠날 때 `Mesh`뿐 아니라 `LineSegments`(폭풍섬의 비)도 그래픽 메모리에서 내린다. 새 종류의 물건을 더하면 `tools/quality/long.mjs`로 오갈 때마다 모델 수가 늘지 않는지 본다.
  - 장소에 닿으면 `view.warm()`이 등 뒤의 것까지 셰이더를 준비하고, 첫 섬에서는 가려진 첫 장면에 낚싯대와 물고기 하나(`sample`)를 함께 그려 둔다. 비쳐 보일 때의 재질과 1인칭 팔도 이때 만든다(main.ts `warmUp`, `enter`). 플레이 도중 처음 나오는 재질을 더하면 여기에도 더하고 `tools/quality/play.mjs`로 본다.
  - 단추와 키를 누르는 순간도 한 장면이다. 몸 만들기(`dress`, 약 20ms)와 창 만들기를 한 장면에 함께 하지 않는다(`soon`, `welcome`). `dress`는 모습이 그대로면 몸을 새로 만들지 않고, 얼굴 사진(headshot.ts)은 창을 연 뒤 하나씩 그린다.
  - 화면 글자는 `showHud()`가 look.json `hudGap`(1000분의 60초)마다 다시 셈한다. 장면마다 `clientWidth` 같은 크기를 묻지 않고 `full`을 쓴다.
- 그림자: 그림자 그림은 보는 쪽으로 `shadowAhead`m 앞을 중심으로 사방 `shadowExtent`m를 담고, 자기 칸에 맞춰 옮겨야 떨리지 않는다. 가장자리는 surface.ts에서 흐려진다. 번짐 너비(`shadowSoft`)와 `normalBias`는 그림자 그림 크기에 맞춰 main.ts에서 계산한다. 따로 고치면 낮은 화질에서 줄무늬가 생긴다.
- 겉과 속이 뒤집힌 면은 그림자가 반대로 밀려 검게 보인다. 선반(Lathe)의 점은 아래에서 위로, 배 같은 껍데기는 바깥 면이 밖을 보게 만든다.
- 재질은 조각마다 `of`(나무·쇠·돌·윤나는 것·천, common.ts `stuff`)로 거칠기와 금속성을 나눈다. 색만 다르고 반사가 같으면 모두 플라스틱처럼 보인다.
- 땅 무늬는 큰 얼룩을 따라 자리를 휘고(`bent`) 작은 무늬를 돌려 되풀이를 없앴다. 너무 세게 휘면 나뭇결처럼 늘어져 보인다. 먼 풀은 `vFar`로 밑동과 끝의 밝기 차이를 줄이고, 마지막 단계에서 가장자리를 다듬어(FXAA, 최저 화질 제외) 천천히 돌릴 때 자글거리지 않는다.
- 물 높이: 셰이더와 `water.ts`의 `rise()`가 같은 표(`WAVES`)를 쓴다. 물에 뜨는 것은 main.ts의 `sea(x, z)`로 높이를 정한다. 매어 둔 배는 `Kit.moored`에 들어가고 바위(`kit.rock`)가 비켜 놓인다.
- 센 번쩍임과 화면 흔들림은 common.ts `safe`를 보고 낸다(설정에서 끈다).
- 결투장 상대(봇)는 `data/look.json`의 `botDetail`만큼 곡면을 덜 쪼개 만든다(한 명 약 5.6만 → 2.6만 삼각형). 내 캐릭터는 그대로다.
- 카메라를 가리는 큰 물체는 `land.ts`의 `blockers`에 넣는다. 카메라는 그 물체의 실제 모양에 굵은 광선 5줄을 쏴 보고, 막히면 위로 들어 넘겨 본다(`main.ts`의 `clearAt`, 수치는 scene.json camera의 `radius`·`liftStep`·`liftSpeed`).
- 최저 화질은 그림자 지도를 끄는 대신 캐릭터 발밑에 둥근 그림자를 깐다(look.json `blob`). 작게 그린 화면을 직접 부드럽게 늘리는 방법(FXAA 등)은 그래픽카드 없는 PC에서 FPS가 절반 이하로 떨어져 쓰지 않는다.
- 땅 확장 장면은 `main.ts`의 `growIsland()`와 `showGrow()`다. 섬을 늘릴 때 물이 쓰는 해안 그림(`water.setLand`)도 같은 비율로 늘려야 거품이 해안과 어긋나지 않는다.
- 장식은 걷는 땅(n x n) 바깥에만 둔다. 낚시찌는 물이 나올 때까지 멀리 던져지므로 모래사장이 넓어져도 된다.
- 아주 밝은 반사는 하얗게 타 버리기 쉽다. `water.ts`에서 최댓값을 눌러 두었다.
- 로고(client/public/logo.svg)는 `tools/logo.py`로 그린다. 타이틀 모습을 크게 바꾸면 불러오는 화면의 흐린 그림(client/index.html `#loading::before`, 낮·노을·밤 세 장)과 링크 미리보기(client/public/share.jpg)도 다시 찍는다.
- 항해일지 삽화(client/public/story/)는 `tools/story-pictures/`로 만든다. `scenes.mjs`에 쪽마다 장소·카메라·세울 사람을 적고, `stage.mjs`가 게임 안에서 찍고, `paint.py`가 채색화로 바꾼다. 장소나 캐릭터 모습을 크게 바꾸면 다시 찍는다.

## 아직 확인하지 못한 것
- 사지방 PC의 실제 FPS, 중간 화질 선명도를 1.5로 올린 뒤의 핸드폰 FPS(올리기 전에는 120)
- 소리 크기와 느낌
- 시간의 흐름: 셰이더는 시각에 따라 바뀌는 색을 common.ts의 `shared`(값은 `now`)에서 읽는다. 셰이더 글에 색을 직접 적지 않는다. 다음 시간대의 하늘은 보이지 않는 동안 한 칸씩 그려 두고, 주변광은 눈에 띄게 달라졌을 때만 다시 만든다(`sky.step`·`turn`).
- 시각을 멈춰 볼 때는 주소 뒤에 `?time=day`(sunset, night, dawn, 또는 0~1)를 붙인다. 기준 그림은 TARGET.md.
- 장소 분위기(data/places.json `moods`): 다른 땅은 시간의 빛에 곱해서 겹치고, PvP 섬은 하늘·바다 색(`uTint`), 햇빛 색·세기, 안개, 풀 마름(`uDry`)을 바꾸고 주변광을 다시 굽는다(`sky.relight()`). 이지 → 노멀 → 하드로 갈수록 어둡고 붉다.
