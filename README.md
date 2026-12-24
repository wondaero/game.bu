# 부: 100원으로 어디까지?

**[새 세션 인수인계 · 남은 작업과 배포 순서](docs/handoff.md)**

100원으로 시작하는 모바일 투자 시뮬레이션 게임입니다. 앱이 화면에 보이는 동안 모든 투자가 1배속으로 진행됩니다. 투자 상세에서 시간 조작을 시작하면 5~30초마다 두 버튼이 나타납니다. 일반 단축 50%, 필수 대기 35%, 쿠폰 전용 15%로 구성됩니다.

## 로컬 실행

Node.js 24와 npm 환경에서 실행합니다.

```sh
npm ci
npm run dev
```

- `npm test`로 게임 규칙을 검사합니다.
- `npm run lint`로 코드를 검사합니다.
- `npm run build`로 타입 검사 후 배포용 파일을 `dist/`에 생성합니다.

게임 설정은 `src/config.ts`, 규칙은 `src/engine.ts`, 저장 및 시간 관리는 `src/session.ts`에 있습니다. 로그인하면 Supabase에 자동 저장합니다.

## 개발 문서

- [현재 게임 규칙과 테스트 방법](docs/gameplay.md)
- [개발 계획과 다음 작업](docs/roadmap.md)

## 공유 시장과 쿠폰

로그인한 계정은 Supabase 공유 시장을 이용합니다. 별도 Node 서버의 SQLite 시장은 로컬 테스트용이며 Cloudflare 정적 배포에서는 실행되지 않습니다. 현재 자산과 투자 결과는 브라우저에서 계산하므로 공개 랭킹에는 서버 검증이 필요합니다.

광고 단위가 없는 개발 모드에서는 5초 테스트 광고를 제공합니다. 실제 광고에는 지원되는 모바일 환경과 Google Ad Manager 보상형 웹 광고 단위가 필요합니다. 빌드 시 `VITE_AD_UNIT_PATH`에 광고 단위 경로를 지정하세요. 미설정 운영 빌드는 광고를 비활성화합니다. 실제 송출 전 동의 처리와 매체 정책을 확인하세요.

## 배포

[게임 실행](https://game-bu.eofhdnjs.workers.dev) · [GitHub 저장소](https://github.com/wondaero/game.bu)

Cloudflare Workers 프로젝트 `game-bu`는 GitHub의 `main` 브랜치에 연결되어 있습니다. 프로젝트 루트에서 `npm run build`를 실행하고 `dist/`의 정적 파일을 배포합니다. 푸시 후 Cloudflare의 Deployments에서 해당 커밋과 배포 성공 여부를 확인합니다.

현재 배포 명령은 다음과 같습니다.

```sh
npx wrangler deploy --name game-bu --assets=./dist --compatibility-date=2025-12-01
```

## Supabase 설정

운영 빌드는 `.env.production`의 공개 URL과 publishable key를 사용합니다. 개발 시 별도 테스트 프로젝트의 값을 `.env.local`에 넣으세요. 관리자 키와 OAuth 시크릿은 VITE 변수에 넣지 마세요. 로그인 제공자와 DB 적용 현황은 [인수인계](docs/handoff.md)를 참고하세요.
