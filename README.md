# 커피 언어 실험

스페셜티 커피의 전문용어와 일상어를 **선 연결**과 **카드 단어장**으로 살펴보는 파일럿입니다.
컴퓨터·태블릿 전용이며, 화면 너비 1,024px 이상에서 사용할 수 있습니다.

## 실행

Node.js 20 이상에서 실행합니다.

```sh
npm start
```

[로컬 미리보기](http://localhost:4173) · 빌드: `npm run build` → `dist/`

## 문항 교체

현재는 예시 데이터입니다. 용어가 확정되면 [data/terms.json](data/terms.json)의 전문용어(`expert`)와 일상어(`everyday`)를 정답 쌍으로 교체하고, `version`을 갱신한 뒤 `isDemo`를 `false`로 바꿉니다.
