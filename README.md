# 커피 언어 실험

스페셜티 커피의 전문용어와 일상어를 **선 연결**과 **카드 단어장**으로 살펴보는 파일럿입니다.
컴퓨터·태블릿 전용이며, 화면 너비 1,024px 이상에서 사용할 수 있습니다.

[웹사이트 열기](https://coffee-language-pilot.vercel.app/) · Vercel에서 `main` 변경 사항을 자동 배포합니다.

## 실행

Node.js 20 이상에서 실행합니다.

```sh
npm start
```

[로컬 미리보기](http://localhost:4173) · 빌드: `npm run build` → `dist/`

## 문항 교체

[원본 시트](https://docs.google.com/spreadsheets/d/1OIjBk8CFBUalBe5jabPWOWUe48Yyuxa6/edit?gid=567838450#gid=567838450)의 **Flavor Wheel Data(pilot)** 82쌍을 사용합니다. 단어장은 대·중·소분류에 한국어와 영어 원문을 함께 표시하고, 카드 뒷면에 일상어·구어체를 보여줍니다. 연결하기는 전문용어와 구어체 대사 8·10·12쌍을 표시합니다.

문항은 [data/terms.json](data/terms.json)의 `expert`·`expertOriginal`·`everyday`·`conversational`을 수정하고 `version`을 갱신한 뒤 다시 빌드합니다.
