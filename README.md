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

현재 버전은 로그인 없이 기기에 저장하는 MVP입니다. 다음 개발 목표는 Supabase를 이용한 계정 저장과 전체 자산 랭킹입니다. 아직 서버에 동기화되는 데이터는 없습니다.

## 배포

[머니포켓 실행](https://game-bu.eofhdnjs.workers.dev) · [GitHub 저장소](https://github.com/wondaero/game.bu)

Cloudflare Workers 프로젝트 `game-bu`는 GitHub의 `main` 브랜치에 연결되어 있습니다. 프로젝트 루트에서 `npm run build`를 실행하고 `dist/`의 정적 파일을 배포합니다. 푸시 후 Cloudflare의 Deployments에서 해당 커밋과 배포 성공 여부를 확인합니다.

현재 배포 명령은 다음과 같습니다.

```sh
npx wrangler deploy --name game-bu --assets=./dist --compatibility-date=2025-12-01
```
