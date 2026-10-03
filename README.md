# 커피 언어 실험

시음 대화 → 내 취향 정리 → 메뉴 만들기를 체험하는 파일럿입니다. 82개 표현의 카드 단어장을 함께 제공하며, 모바일·태블릿·컴퓨터에서 사용할 수 있습니다.

[웹사이트 열기](https://coffee-language-pilot.vercel.app/) · `main` 변경 시 Vercel 자동 배포

```sh
npm start       # http://localhost:4173
npm test
npm run build   # dist/
```

Node.js 20 이상. 시음 대화는 실시간 AI가 아닌 예시 대본입니다.

- 대본·예시 원두·메뉴 문항: [data/pilot.json](data/pilot.json)
- 단어장: [data/terms.json](data/terms.json)
- 콘텐츠 변경 시 해당 파일의 `version`도 갱신합니다.

연습과 단어장은 기록하지 않습니다. 실험 모드는 참여 번호를 입력하고, 완료 후 직접 저장한 결과만 브라우저에 보관합니다. 실험 종료 후 상단 **실험 기록**에서 전체 자료(JSON) 또는 분석용 표(CSV)를 내려받으세요. 이전 연결하기 기록도 별도로 내려받을 수 있습니다.
