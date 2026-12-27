# 코드를 고치려면

## 들어 있는 것

| 폴더 | 내용 |
|---|---|
| `skills/town-diorama/SKILL.md` | AI가 따르는 순서 |
| `skills/town-diorama/docs/` | [설계도 쓰는 법](skills/town-diorama/docs/plan.md), [검수표](skills/town-diorama/docs/checklist.md), [교훈](skills/town-diorama/docs/lessons.md) |
| `skills/town-diorama/maker/` | 설계도에서 블록, 필지, 집을 만드는 규칙 |
| `skills/town-diorama/engine/` | Three.js로 그리는 코드 |
| `skills/town-diorama/examples/` | 예제 도시. 노을포, 솔여울, 들마루, 펠렌브루크, 완호이 |
| `site/` | 데모 페이지(한국어 `index.html`, 영어 `en.html`). `npm run site`가 `.site/`에 만들고, `npm run site -- --publish`가 `gh-pages` 브랜치에 올린다. 예제나 엔진을 고친 뒤에 다시 올린다 |
| `bench/` | 모델마다 얼마나 빨리, 얼마나 잘 만드는지 재는 도구 |
| `tests/` | `npm test`. `tests/towns/`의 `moeum`과 `markenau`(유럽풍)는 예제에 없는 것을 모두 담은 확인용 도시다. 새로 그릴 수 있게 된 것은 여기에 더한다 |

같은 설계도는 언제나 같은 도시가 된다.

## 예제 만들어 보기

```sh
cd skills/town-diorama
node tools/make.mjs examples/noeulpo      # 만들고, 사진 찍고, 동작까지 확인한다. 30초쯤
```

`make.mjs`는 처음 한 번 필요한 것을 설치하고, 바뀐 것이 없으면 사진과 확인을 건너뛴다. 하나씩 하려면 `build.mjs`, `shoot.mjs`, `check.mjs`를 쓴다.

| 하려는 일 | 명령(`skills/town-diorama`에서) |
|---|---|
| 도시 전체를 가까이서 훑어 사진첩으로 만들기 | `node tools/shoot.mjs <도시> --round` |
| 한 곳만 찍기 | `node tools/shoot.mjs <도시> 이름=x,y,z,size,az,el` |
| 그 자리에 왜 그것이 있는지 보기 | `node tools/probe.mjs <도시> x,z` |
| 넣을 수 있는 것을 모두 사진으로 보기(1분 30초쯤) | `node tools/catalogue.mjs` |

## 고친 뒤 확인하기

```sh
npm run setup                             # 처음 한 번
npm run verify -- --no-pages              # 고치는 동안
npm run verify -- --all                   # 커밋하기 전
npm run mutants -- <목록.mjs>             # 규칙을 일부러 망가뜨려 테스트가 알아채는지 본다
```

`verify`는 세 가지를 차례로 하고 결과만 몇 줄로 말한다. 도시 28곳을 고치기 전과 지금의 규칙으로 지어 어디가 달라졌는지 비교하고, 고친 파일에 닿는 테스트만 돌리고(`--all`이면 전부), 완호이를 뺀 예제와 확인용 도시를 `make.mjs`로 만든다. 홍콩풍을 고쳤다면 완호이도 `make.mjs`로 따로 만들어 본다. 코드를 옮기기만 했다면 28곳이 모두 그대로여야 한다.

새 규칙에는 테스트를 하나 붙이고, 그 규칙을 망가뜨려 테스트가 알아채는지 본다. 리뷰는 작성자가 아닌 사람이나 에이전트가 한 번 하고, 고친 뒤에는 고친 부분만 다시 본다.

`README.md`를 고치면 `README.en.md`도 함께 고친다. 링크, 모델, 시간과 비용이 서로 다르면 테스트가 알려 준다.

그림과 데이터 파일, 실제 큰 도시나 상표, 지도 서비스의 이름은 넣지 않는다. 섞여 들어오면 `tests/clean.test.js`가 알려 준다.

## AI에게 맡길 때

1. 도시를 만들거나 고치는 일이면 [SKILL.md](skills/town-diorama/SKILL.md)의 순서를 따른다. 스킬로 설치되어 있지 않아도 된다. 엔진의 코드는 읽지 않아도 된다.
2. 쓰는 파일은 `<도시>/plan.mjs` 하나다. `<도시>/map/`은 만들 때마다 새로 쓰이므로 고치지 않는다.
3. `make.mjs`가 설계도의 잘못을 좌표와 함께 한꺼번에 알려 준다. 모두 고치고 다시 실행한다. `--anyway`로 넘기지 않는다.
4. 마지막 줄의 `Done in …`은 자동 검사를 통과했다는 뜻이다. 보기 좋은지는 사진을 열어 보고, `--round`로 가까이서도 보고 정한다.
5. 같은 흠이 여러 도시에서 되풀이되면 그 도시가 아니라 규칙을 고친다.
