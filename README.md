# game.bu · 머니포켓

100원으로 시작하는 모바일 투자 시뮬레이션 게임입니다. 앱이 화면에 보이는 동안 모든 투자가 1배속으로 진행됩니다. 투자 상세에서 시간 조작을 시작하면 5~30초마다 두 버튼이 나타납니다. 마지막 20%는 자동으로 진행됩니다.

## 로컬 실행

Node.js 24와 npm 환경에서 실행합니다.

```sh
npm ci
npm run dev
```

- `npm test`로 게임 규칙을 검사합니다.
- `npm run lint`로 코드를 검사합니다.
- `npm run build`로 타입 검사 후 배포용 파일을 `dist/`에 생성합니다.

게임 설정은 `src/config.ts`, 규칙은 `src/engine.ts`, 저장 및 시간 관리는 `src/session.ts`에 있습니다. 진행 상황은 브라우저의 localStorage에 저장되므로 접속 주소가 달라지면 자동으로 이전되지 않습니다.

## 개발 문서

- [현재 게임 규칙과 테스트 방법](docs/gameplay.md)
- [개발 계획과 다음 작업](docs/roadmap.md)

## 공유 시장과 쿠폰

Node.js 24에서 개발 서버와 미리보기 서버 모두 SQLite 시장을 제공합니다. 운영용으로는 `npm run build` 후 `npm start`로 빌드 결과와 API를 함께 실행합니다. 기본 포트는 3000이며 `PORT`로 바꿀 수 있습니다. 단일 서버에서 `POCKET_DB`를 쓰기 가능한 영구 경로로 지정하세요. 기본값은 `pocket.db.local`입니다. 정적 파일만 올리면 개인 시장으로 실행됩니다.

시장은 서버에서 공유하고 플레이어의 현금과 투자, 쿠폰은 브라우저에 저장합니다. 쿠키 삭제나 다른 브라우저 사용을 계정 단위로 막지 못합니다. 서버 승인 후 응답 유실 시 자리가 소진될 수 있습니다. 공개 경쟁 서비스로 운영하려면 인증과 서버 측 잔액·보상 검증이 필요합니다.

광고 단위가 없는 개발 모드에서는 5초 테스트 광고를 제공합니다. 실제 광고에는 지원되는 모바일 환경과 Google Ad Manager 보상형 웹 광고 단위가 필요합니다. 빌드 시 `VITE_AD_UNIT_PATH`에 광고 단위 경로를 지정하세요. 미설정 운영 빌드는 광고를 비활성화합니다. 실제 송출 전 동의 처리와 매체 정책을 확인하세요.

## 배포

[머니포켓 실행](https://game-bu.eofhdnjs.workers.dev) · [GitHub 저장소](https://github.com/wondaero/game.bu)

Cloudflare Workers 프로젝트 `game-bu`는 GitHub의 `main` 브랜치에 연결되어 있습니다. 프로젝트 루트에서 `npm run build`를 실행하고 `dist/`의 정적 파일을 배포합니다. 푸시 후 Cloudflare의 Deployments에서 해당 커밋과 배포 성공 여부를 확인합니다.

현재 배포 명령은 다음과 같습니다.

```sh
npx wrangler deploy --name game-bu --assets=./dist --compatibility-date=2025-12-01
```
