# Gemini 보조 분류

## API 키 설정

1. [Google AI Studio](https://aistudio.google.com/apikey)에서 Gemini API 키를 발급합니다.
2. [Vercel 환경 변수](https://vercel.com/000203s-projects/coffee-language-pilot/settings/environment-variables)에서 `GEMINI_API_KEY`를 추가하고 값을 입력합니다. 대상은 `Production`입니다. 미리보기에서도 쓰려면 `Preview`를 추가합니다.
3. 저장 후 `Deployments`에서 최신 배포를 `Redeploy`합니다. 환경 변수 변경은 이미 실행 중인 배포에 소급 적용되지 않습니다.
4. 사이트를 새로고침하고 TEST 코드로 확인합니다. 키를 채팅·공개 저장소·브라우저 코드에 넣지 않습니다.

로컬에서는 `.env.example`을 `.env`로 복사해 기존 채팅 저장소·인증 설정과 키를 채운 뒤 `node --env-file=.env server.mjs`로 실행합니다. `.env`는 Git에서 제외됩니다.

키가 없거나 `GEMINI_CLASSIFIER_ENABLED=false`이면 기존 규칙만 사용합니다. 모델은 `gemini-decision-1`로 고정하며 생성형 응답 모델로 자동 전환하지 않습니다. 해당 모델 접근 권한과 무료 한도는 본인의 Google 프로젝트에서 확인해야 합니다. 무료 한도 초과 시 유료 모델로 우회하지 않습니다. 결제를 연결한 프로젝트의 키는 해당 계정의 과금 정책이 적용됩니다.

## 바뀌는 범위

- Gemini는 **첫 시음 답변과 이어지는 계열 보충 답변**만 해석합니다. 사전 예상·냉각 설명·사후 테스트 전체를 생성형 대화로 바꾸지 않습니다.
- 한 번의 요청에서 여섯 계열별로 `없음 / 넓은 표현 / PDF에 있는 구체어`를 판별하고, 처음 언급된 긍정적 계열을 고릅니다. 한국어·영어 동의어, 부정과 회고 표현을 구별하도록 지시합니다.
- 이후 프로그램이 기존 규칙으로 판정합니다. **한 계열 + 허용 구체어 → Super. 여러 계열 / 넓은 표현 / 해당 계열 없음 → Poor.** 목록 밖 구체어는 맞는 계열의 넓은 표현으로만 보강하며 새 Super 기준을 만들지 않습니다.
- 출력은 `src/branch-rules.js`의 PDF 응답을 그대로 선택합니다. 모델이 응답 문구·질문·출처를 작성하지 않습니다. 최초 Poor/Super 그룹은 후속 답변으로 바꾸지 않습니다.
- 모델 결과가 불완전하거나 서로 모순되거나, 질문별 확신의 최솟값이 0.80 미만이면 기존 키워드 규칙으로 돌아갑니다. 요청은 최대 4.5초이며 연결 실패·인증 오류·한도 초과에도 기존 대화가 진행됩니다.
- 구버전 규칙이 보관된 대화는 소급 변경하지 않습니다. 현재 규칙을 사용하는 대화의 아직 처리하지 않은 답변부터 적용합니다.

## 기록과 확인

실험 대화의 관리자 JSON에는 참가자 메시지의 `classification`, 분기 메시지의 `branchDecision.classifier` 또는 `guidanceDecision.classifier`가 남습니다. `status: applied`는 Gemini 분류 사용, `fallback`은 규칙 사용입니다. `reason`에는 `disabled`, `quota`, `authentication`, `timeout`, `low-confidence` 등 사유가 기록됩니다. 기존 문자열 감지 결과 `matches`와 의미 해석 결과 `semanticMatches`를 구분합니다. AI 해석을 참가자가 실제 사용한 단어 수로 세지 않습니다.

TEST 대화는 계속 화면 메모리에만 존재하며 관리자 목록·내보내기에 쌓이지 않습니다. 키가 설정된 경우 해당 시음 답변만 일회성 분류 요청으로 서버와 Google에 전송합니다. 서버는 TEST 대화·답변을 저장하지 않으며, 남기는 사용량 제한 카운터에는 답변 내용이 없습니다. 전체 대화, 참여코드, 이름, PDF 응답은 모델 요청에 넣지 않습니다. 다만 사용자가 답변 본문에 직접 적은 정보는 전송되므로 실제 실험 답변에는 개인 식별 정보를 넣지 않습니다. 무료 API의 데이터 처리는 [Google 약관](https://aistudio.google.com/terms)을 확인합니다.

요청은 서버 인증·동일 출처 검사와 호출 횟수 제한을 거칩니다. TEST는 4시간 유효한 분류 전용 토큰으로 처리하며, 만료되면 규칙으로 진행하고 새 TEST 입장에서 갱신됩니다. API 키는 클라이언트에 전달되지 않습니다.

## 한계와 검증 범위

확신 점수는 실제 정확도를 보장하지 않습니다. 은유·반어·복잡한 부정·짧은 답변은 여전히 오분류할 수 있고, fallback은 기존 키워드 방식의 한계를 그대로 가집니다. 판단은 현재 답변에 한정되므로 앞선 발화를 가리키는 “그거요”를 새 구체어로 추측하지 않습니다. 최초 분류를 바꿀 만큼의 후속 대화 추론도 수행하지 않습니다.

자동 시험은 모의 Gemini 응답으로 API 계약, 기존 Poor/Super 조합, PDF 문구 동일성, 부정·한영 대응 결과 적용, 실패 복귀, TEST 무저장, 재요청·입력 검증을 확인합니다. 이는 실제 모델의 한국어 분류 정확도 검증과 다릅니다. 키 설정 후 별도의 실제 발화 평가가 필요합니다.

API 구현 기준: [Google Decisions API](https://aistudio.google.com/docs/decisions-api). 환경 변수 반영: [Vercel 안내](https://vercel.com/docs/environment-variables/managing-environment-variables).
