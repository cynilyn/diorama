# 홍콩형 도감 · 완호이 灣海

[완호이 설계도](../examples/wanhoi/plan.mjs)는 산과 부두 사이에 2020년대 구룡의 상점가와 주거단지를 배치한 가상 도시다.
저장소에서 `npm run make -- skills/town-diorama/examples/wanhoi`를 실행하고 폴더에 생긴 `wanhoi.html`을 연다.

## 자동 배치

설계도에 `cityStyle: "hong-kong"`을 넣는다. 지정하지 않은 설계도는 한국형으로 생성된다.
두 테마는 지형과 큰길, 공통 시설을 공유하며 이면도로와 건물은 각자 생성한다.

| 구역 | 그려지는 모습 | 완호이에서 볼 곳 |
|---|---|---|
| `centre` | 긴 상가 전면, 교차로 쪽으로 휘는 수평 창띠, 깊게 파인 날개형 타워 | 灣海站 일대 |
| `old` | 폭이 좁은 필지, 층수가 낮은 상가주택과 작은 점포 | 서쪽 등대 북편 |
| `waterfront` | 상점가 사이로 솟는 탑과 유리 외벽 | 渡輪碼頭 뒤편 |
| `villa`, `hill` | 주거 중심의 중층 건물과 경사에 맞춘 작은 필지 | 다른 설계도에서 선택 |
| 도로 | 좌측통행, 은색 지붕의 빨간 택시, 2층 버스, 황색 횡단보도 | 중앙 간선도로 |
| 미니버스 | 크림색 차체에 초록이나 빨간 지붕. 폭 9m가 안 되는 길에 `stops`가 있으면 다닌다 | 서쪽 남북로 |
| 연석 난간 | 큰길 연석을 따라 선 철제 난간. 횡단보도, 골목 어귀, 정류장, 차량 출입구 앞은 비운다 | 중앙 간선도로 |
| 상가 | 번체자 벽면 간판, 한 집 걸러 튀어나온 철제 간판. 셋까지 위아래로 겹쳐 걸린다. 노랗고 흰 판은 밤에 판이 빛나고 글씨는 어둡게 남는다 | 青榕街 |

### 낡은 벽에 붙는 것

[walls.js](../engine/hong-kong/walls.js)가 40m 아래의 건물에 붙인다. 휴대전화에서는 뺀다.

| 이름 | 모습 |
|---|---|
| 실외기, 양철 차양, 빨래 | 창마다 다르게 걸린 상자형 실외기, 창 위의 색 바랜 양철판, 창밖 빨래 걸이. 40m가 넘는 타워에는 실외기와 빨래만 줄 맞춰 걸린다 |
| 철창과 증축방 | 화분을 놓은 돌출 철창, 유리창을 두른 증축방 |
| 1층 뒷벽 | 가게가 없는 벽의 철문과 번지등, 벽보, 셔터 |
| 배수관 | 뒷벽을 타고 내려오는 굵은 관과 부엌 가지관 |
| 대나무 비계 | 12m가 넘는 건물 열에 하나꼴. 간판 위층부터 옥상까지 초록 그물을 두른다 |
| 외벽 | 이어진 띠창, 기둥 사이의 창, 타일판 사이의 쌍창 가운데 하나. 창턱 아래에 빗물 자국 |

### 옥상

[roofs.js](../engine/hong-kong/roofs.js)가 평지붕마다 다르게 채운다. 양철 판잣집이 여럿인 옥상도 있고 하나도 없는 옥상도 있다.
물탱크, 물통, 안테나, 접시 안테나, 그늘막, 빨래, 배관이 함께 놓인다. 40m부터는 물탱크와 경고등이 달린 붉고 흰 철탑이 선다.

## 자리를 지정하는 시설

아래는 완호이의 `plan.mjs`에서 `sites`를 만드는 예다. 좌표는 미터 단위다.

```js
import { estateSite, bridgeLandings } from "#maker/themes/hong-kong-catalogue.mjs";

const sites = [estateSite(171, -85), ...bridgeLandings(-31, 22)];
```

- **翠峰邨 주거단지**는 126×66m를 비우고 108×48m 상가 기단 위에 23·29·25층 주거동과 옥상 운동장을 만든다. 지정한 기단에만 탑이 생긴다.
- **야시장**은 남북으로 뻗은 `minor` 길 위에 줄무늬 천막 노점 두 줄, 홍등, 양 끝의 문을 놓는다. `places.js`에 `nightMarket("이름표", x, z0, z1, "青榕夜市")`를 넣는다. 가로지르는 길의 6m 앞에서 끊는다. 길가 집은 그대로 남는다.
- **항구**에는 `ferryPier("이름표", x, z, "灣海渡輪碼頭")`로 시계탑이 있는 부두를, `ferry("이름표", x, z)`로 초록 연락선을, `junk("이름표", x, z)`로 붉은 돛배를 띄운다. 연락선은 마지막 인자에 `1`을 주면 남북으로 선다. 부두는 안벽 남쪽 11m에 중심을 둔다. 배는 움직이지 않는다.
- **역 앞 보행교**는 동서로 뻗은 폭 13m 차도를 남북으로 건넌다. 도로 중심을 지정하면 양쪽에 계단 자리를 남긴다. [places.js](../examples/wanhoi/places.js)의 `footbridge`에도 같은 좌표를 넣는다. 직선 도로의 경사가 완만한 구간에 두고 교차로와 정류장은 피한다.
- 주거단지 위층과 보행교는 관람용 모형이다. 거리 걷기는 지상에서만 가능하다. 다른 테마로 바꾸려면 홍콩 전용 시설과 자리 예약도 함께 뺀다.

## 파일 구조

| 역할 | 한국형 | 홍콩형 |
|---|---|---|
| 도감과 구역별 수치 | [korea-catalogue.mjs](../maker/themes/korea-catalogue.mjs) | [hong-kong-catalogue.mjs](../maker/themes/hong-kong-catalogue.mjs) |
| 필지 안 건물 생성 | [korea.mjs](../maker/themes/korea.mjs) | [hong-kong.mjs](../maker/themes/hong-kong.mjs) |

홍콩형의 전용 모형은 [외벽](../engine/hong-kong/facades.js), [상점](../engine/hong-kong/shops.js), [주거단지](../engine/hong-kong/estate.js), [보행교](../engine/hong-kong/footbridge.js), [벽](../engine/hong-kong/walls.js), [옥상](../engine/hong-kong/roofs.js), [난간](../engine/hong-kong/railings.js), [야시장](../engine/hong-kong/market.js), [항구](../engine/hong-kong/harbour.js)로 나뉜다.
도로 분할과 건물 생성은 [town.mjs](../maker/town.mjs)가 선택한 테마의 도감과 규칙을 읽는다.
