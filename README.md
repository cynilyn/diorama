# 도시 디오라마

**한국어** | [English](README.en.md)

한 문장으로 작은 3D 도시를 만드는 Claude Code·Codex용 스킬이다.

- 이미지 생성 모델은 쓰지 않는다. 결과는 HTML 파일 하나로 나온다.
- AI가 산, 강, 큰길의 좌표를 정하면 코드가 골목과 집을 채워 Three.js로 그린다.
- 3D라서 돌려 보고 골목까지 걸어 들어갈 수 있다. 어색한 곳은 거기만 고칠 수 있다.

[![노을포, 산과 철길과 항구가 있는 도시](https://cynilyn.github.io/diorama/noeulpo.jpg)](https://cynilyn.github.io/diorama/)

설치하지 않아도 [데모](https://cynilyn.github.io/diorama/)에서 도시 여섯 개를 열어 볼 수 있다.

| [![솔여울](https://cynilyn.github.io/diorama/solyeoul.jpg)](https://cynilyn.github.io/diorama/solyeoul.html) | [![들마루](https://cynilyn.github.io/diorama/deulmaru.jpg)](https://cynilyn.github.io/diorama/deulmaru.html) |
|---|---|
| 솔여울, 강이 휘감은 산골 | 들마루, 들 가운데의 장터 |
| [![펠렌브루크](https://cynilyn.github.io/diorama/fellenbruck.jpg)](https://cynilyn.github.io/diorama/fellenbruck.html) | [![포르톨루메](https://cynilyn.github.io/diorama/portolume.jpg)](https://cynilyn.github.io/diorama/portolume.html) |
| 펠렌브루크, 유럽풍 마을 | 포르톨루메, 남유럽풍 항구 |
| [![완호이](https://cynilyn.github.io/diorama/wanhoi.jpg)](https://cynilyn.github.io/diorama/wanhoi.html) | |
| 완호이, 홍콩풍 도심 | |

## 설치

Node 22.20 이상과 Chrome 또는 Edge가 있어야 한다.

```sh
npx skills add cynilyn/diorama
```

어느 도구에 넣을지, 이 프로젝트에만 넣을지 묻는다.

- 묻지 않게 하려면 `-a claude-code -y`를 붙인다. Codex는 `-a codex`로 바꾼다.
- 모든 프로젝트에서 쓰려면 `-g`도 붙인다.
- 업데이트는 `npx skills update`로 한다.
- 처음 도시를 만들 때 Three.js 등을 내려받으므로 그때는 인터넷이 필요하다.

손으로 넣으려면 `skills/town-diorama` 폴더를 `~/.claude/skills/`에 복사한다.\
Codex에서는 `~/.agents/skills/`에 복사한다.

## 쓰는 법

만들고 싶은 곳을 한 문장으로 적는다. Codex에서는 `/` 대신 `$`를 쓴다.

```text
/town-diorama 뒤에 산이 있고 앞에 항구가 있는 도시
```

땅, 분위기, 크기, 꼭 있어야 할 것을 더 적으면 그대로 따른다.\
적지 않은 것은 알아서 정하고, 아무것도 적지 않으면 몇 가지를 묻는다.

```text
/town-diorama 강가의 오래된 읍내, 600m. 기차역 앞에 장터가 있고 강 건너는 논이면 좋겠어.
```

크기는 300m에서 1500m까지 된다. 400m면 마을, 600m면 소도시쯤이다.

만드는 동안 `node …/tools/make.mjs`를 실행해도 되는지 물으면 허용하면 된다.\
헤드리스 Chrome으로 스크린샷을 찍어 결과를 확인하는 단계다.\
Windows의 Codex에서 `spawn EPERM`이 나오면 그 명령만 샌드박스 밖에서 실행하게 한다.

끝나면 HTML 파일 하나가 나온다. 600m 도시가 1.8MB쯤이다.\
더블클릭하면 인터넷 없이도 열리고, 이 파일만 보내면 받은 사람도 볼 수 있다.

### 고치기

어색한 곳을 화면에 띄우고 주소창의 주소를 붙여 넣는다.\
주소에 보고 있는 자리와 각도가 들어 있어서 AI가 같은 곳을 찾아간다.

```text
…/deulmaru.html?at=0.41,0.05,-0.62,0.3,30,35  이 집 담이 끊겼어. 고쳐 줘
들마루에 기차역 넣어 줘
길은 그대로 두고 집만 다르게 해 줘
```

한 곳을 고치면 그 블록만 달라지고 나머지는 그대로다.

## 넣을 수 있는 것

- 자연: 산, 바다, 강, 논밭
- 길: 큰길과 골목, 고가도로, 철길과 지하철역
- 집: 아파트, 빌라, 한옥
- 시설: 시장, 학교, 병원, 공장, 항구, 골프연습장, 목욕탕

전체 목록은 [도감](skills/town-diorama/docs/catalogue.md)에 있다. 도감에 없는 것은 AI가 그 도시에만 쓰는 모형으로 만든다.

낮과 밤, 네 계절, 비와 눈을 바꿔 볼 수 있다. 차는 신호를 지키고 버스는 정류장에 선다.\
휴대폰에서는 멈춘 채로 열리니 위쪽의 재생 단추를 누른다.\
한국어 브라우저가 아니면 단추와 장소 이름이 영어로 나온다. 환경 단추 안에서 바꿀 수 있고, 주소 끝에 `?lang=en`을 붙이면 받은 사람에게 늘 영어로 열린다.

기본은 한국 소도시다. 유럽풍과 홍콩풍도 만들 수 있다.

- "유럽풍 마을"이라고 하면 광장과 목골조 집이 있는 옛 마을을 만든다.
- "홍콩풍"이라고 하면 좁은 상가에 간판이 겹쳐 걸린 도심을 만든다([홍콩형 도감](skills/town-diorama/docs/hong-kong.md)).

## 모델과 비용

이미지 입력을 지원하는 모델이어야 한다.

| 모델 | 시간 | 비용 | 평 |
|---|---|---|---|
| Sonnet 5.6 | 4~5분 | $0.6 | 추천 |
| Opus 5.6 | 6~12분 | $1.7~2.0 | 요구가 많을 때 추천 |
| Fable 5.2 | 4~6분 | $1.8~2.1 | Opus와 비슷 |
| Haiku 5.5 | 1~5분 | $0.1 미만 | 초안용 |
| GPT-6.3 Astra (Codex) | 2~3분 | $0.65 | Codex라면 추천 |

시간은 한 문장으로 부탁한 뒤 끝날 때까지 걸린 시간이고, 처음 한 번의 설치는 뺐다.\
비용은 도시 하나에 쓴 토큰을 API 정가로 계산했다.\
모델마다 세 번씩만 잰 값이라 참고만 하면 된다. 잰 방법과 전체 표는 [bench/README.md](bench/README.md)에 있다.

- Sonnet은 더 비싼 모델과 결과가 비슷하다.
- Opus는 스킬의 순서를 빠짐없이 지켰다.
- Fable은 결과와 비용이 Opus와 비슷하지만, 순서를 한 단계씩 빠뜨렸다.
- Haiku는 요구가 늘면 골프연습장을 집들 한가운데 놓기도 한다.
- Astra는 가까이서 확인하는 단계를 건너뛸 때가 있다. "끝까지 순서대로 확인해 줘"라고 덧붙이면 좋다.
- GPT-6 Luna는 열한 번 가운데 네 번만 끝까지 가서 권하지 않는다.

## 알아 둘 것

- 실제 장소는 만들지 못한다. 지도 자료를 쓰지 않고 모두 지어낸다.
- 고속도로 나들목은 아직 못 만든다.
- 위의 도시는 여러 번 고친 예제다. 처음 나온 결과에는 어색한 곳이 있을 수 있다.
- 900m가 넘는 도시는 만드는 것도 여는 것도 더 오래 걸린다.
- 느린 휴대폰에서는 도시가 보이기까지 8초쯤, 나무와 사람까지 다 그려지는 데 20초 넘게 걸릴 수 있다.

## 코드를 고치려면

[CONTRIBUTING.md](CONTRIBUTING.md)에 폴더 설명과 테스트 돌리는 법이 있다.\
이 저장소를 통째로 받아 AI에게 도시를 부탁할 때는 [SKILL.md](skills/town-diorama/SKILL.md)를 읽으라고 하면 된다.

## 라이선스

[MIT](LICENSE). 만든 도시도 자유롭게 쓸 수 있다. HTML 안에 든 Three.js의 라이선스 글은 지우지 않는다.\
다른 사람이 만든 것은 [THIRD-PARTY.md](THIRD-PARTY.md)에 적었다.
