# 음성 용어 로그 설정

현재 WoZ 파일럿에서는 마이크 연결, 음성 인식·출력과 자동 용어 로그를 사용하지 않습니다. 대화 시작과 단계 이동 시에는 AI가 말하는 상태로 표시합니다. 마이크 버튼을 누르면 AI가 ‘듣는 중’, 다시 누르면 ‘말하는 중’으로 표시와 원형 모션만 전환하는 화면 목업입니다. 마이크 권한을 요청하지 않으며, 이 전환을 발화나 응답으로 저장하지 않습니다. 브라우저는 아래 API를 호출하지 않습니다. 직접 입력한 전후 평가와 수동 단계 이동만 활동 결과로 저장하며, 발화 응답은 수집하지 않았음을 표시합니다. 이전 버전의 전송 대기 로그는 실험 기록에서 내려받을 수 있습니다.

아래는 추후 고도화를 위해 남겨둔 음성 기능의 구성 문서입니다. 환경변수를 설정하는 것만으로 현재 WoZ 화면의 음성 기능이 활성화되지는 않습니다.

## 향후 배포 서버 연결
현재 코드는 Vercel Functions + Upstash Redis를 지원합니다. 저장소/환경변수가 없으면 API는 503을 반환하며 저장 성공으로 표시하지 않습니다. Vercel 함수의 임시 파일 시스템에는 데이터를 쓰지 않습니다.

1. Vercel의 coffee-language-pilot 프로젝트에 Upstash Redis를 연결합니다.
2. 서버 환경변수를 설정합니다.
   - UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN (KV_REST_API_URL / KV_REST_API_TOKEN도 지원)
   - FW_STUDY_CODE: 실험자가 홈에 입력할 공통 기록 코드
   - FW_SESSION_SECRET: 최소 32자의 충분히 긴 무작위 서명 키
   - FW_ADMIN_KEY: 로그 조회 전용 키. 기록 코드와 별도로 설정합니다.
3. 다시 배포합니다. GET /api/research?action=status 응답의 ready가 true인지 확인합니다.
4. 향후 음성 기능을 다시 연결할 때 실험 코드 입력, 마이크 동의와 인식 시작·종료 흐름을 함께 구현하고 검증합니다.

키는 Vercel 환경변수에만 설정합니다. 공개 자바스크립트나 데이터 파일에 넣지 않습니다. Redis는 서비스 이용 조건에 따라 직접 연결하며, 이 변경 자체는 유료 저장소를 자동 생성하지 않습니다.

## 보관된 음성 모듈의 기록 방식
- 현재 WoZ 결과의 inputMode와 facilitation은 wizard-of-oz이며, speechEngine은 null, audioStored·transcriptStored·automaticTermLogging은 false입니다. 아래 음성 이벤트는 새로 생성하지 않습니다.
- 로그의 prompt는 화면 단계에 대응하는 참고 대본이며, 진행자가 실제로 말한 질문의 녹취가 아닙니다.
- 연습 모드와 단어장은 로그를 전송하거나 저장하지 않습니다.
- 실험 모드는 인식된 최종 사용자 발화마다 이벤트를 만듭니다. 용어가 없는 발화도 matches가 빈 배열로 남아 전체 발화 수를 확인할 수 있습니다.
- 한국어·영어 전문용어, 대·중분류, 명시적으로 등록한 표기 변형을 탐지합니다. 일상어 전체를 의미적으로 해석하는 모델은 아닙니다.
- 중간 인식 결과에서 최초 발견한 시점을 보관하되, 최종 문장에 남은 용어만 확정합니다. 같은 발화 안의 긴 용어와 짧은 부분 용어가 겹치면 긴 표현을 우선합니다.
- 질문 음성, 아직 확정되지 않은 인식 결과, 건너뛴 질문은 발화 이벤트에 포함하지 않습니다.
- 부정·인용 문장도 원문 그대로 기록합니다. 탐지 결과는 선호나 동의를 뜻하지 않습니다. '배' 같은 동음이의어는 ambiguous 표시를 남기므로 문맥을 검토해야 합니다.
- 다시 답한 발화는 다른 이벤트 ID로 남습니다. turnId가 같다고 덮어쓰지 않습니다. 분석 시 재응답을 구분하세요.
- 원본 음성은 저장하지 않습니다.

## 필드
- sessionId, participant, coffeeId, turnId, turnLabel, prompt
- id: 인식 시도별 식별자. 재전송에도 같은 ID를 사용해 서버가 중복을 막습니다.
- transcript: 인식된 최종 문장
- recognizedAt: 발화 종료/확정 콜백 시각
- matches: 용어 ID, 영문·한글, 분류 단계, 일치 구간, 최초 관찰 시각
- matches[].observedAt / sessionElapsedMs: 브라우저에서 인식 결과에 처음 나타난 시각과 세션 시작 후 경과 시간
- timingSource: first-recognition-observation 또는 final-recognition-only
- receivedAt: 서버 수신 시각
- detectorVersion, audioStored:false

브라우저 Web Speech API는 단어별 음원 타임코드를 제공하지 않습니다. 위 시각은 기기 시계에 따른 인식 관찰 시각이며 실제 단어를 발음한 시각이 아닙니다. 음성 인식 오류가 있을 수 있으므로 원문과 함께 검토해야 합니다.

## 장애 복구와 조회
연결 실패 시 브라우저의 전송 대기열에 남깁니다. '실험 기록'에서 대기 로그를 내려받거나 다시 전송할 수 있습니다. 새로고침한 뒤에는 기록 코드를 다시 입력해야 합니다. 인증 토큰과 코드는 영구 보관하지 않습니다.

POST /api/research?action=export
Authorization: Bearer <FW_ADMIN_KEY>
Content-Type: application/json

본문 {}는 세션 목록, {"sessionId":"..."}는 해당 세션의 이벤트를 반환합니다. 조회 키 없는 접근은 허용하지 않습니다. 클라이언트가 보낸 용어 ID는 신뢰하지 않고 서버가 발화 원문에서 다시 탐지합니다.

전체 자료 내려받기:
FW_API_URL과 FW_ADMIN_KEY를 환경변수로 설정한 뒤 실행합니다.
    node scripts/export-fw.mjs
결과는 Git에서 제외한 research-exports/에 저장됩니다.

## 로컬 개발
.env.example을 .env로 복사하고 FW_LOCAL_DIR=.local-research 및 테스트용 코드/서명 키/관리 키를 설정합니다. Redis 변수는 비워 둡니다.
    node --env-file=.env server.mjs
로컬에서는 .local-research에 이벤트별 JSON 파일을 배타적으로 생성합니다. 배포 환경에서 이 파일 저장 방식은 활성화되지 않습니다.

## 휠 참고
원본 팀 시트의 82개 용어는 보존하며, 웹의 향미휠 표시는 사용자가 제공한 기준 이미지에 맞춰 별도로 보완했습니다. 현재 9개 대분류 아래 85개 말단 향미를 표시합니다. 중간 고리에서 끝나는 12개 향미와 바깥 고리의 73개 향미를 구분합니다. 구조·색상은 `src/wheel-reference.js`에서 관리하며, 색은 기준 이미지의 계열을 참고한 화면용 근사값입니다. 자세한 수정 내역은 `docs/wheel-reference-audit.md`에 있습니다.
참고: https://sca.coffee/store/p/the-coffee-tasters-flavor-wheel-poster-english-dkx89
