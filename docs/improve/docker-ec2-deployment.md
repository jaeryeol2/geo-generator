# EC2/Docker 배포용 Dockerfile + docker-compose 볼륨 구성

> 실제 서버 세팅 절차는 `lightsail-deploy-guide.md` (배포 대상은 EC2가 아니라 Lightsail 서울). 아래 "스코프 밖"의 TLS·리버스 프록시·영속 디스크 항목은 그 문서에서 해결됨.

## 배경
아이디어 검증 단계 프로토타입을 EC2에 Docker로 올려 도메인을 붙이기로 하면서, 관리자가 `/admin/users`에서 추가한 계정이 재배포(컨테이너 재생성) 후에도 살아남는지가 쟁점이 됐다. `prisma/schema.prisma`의 datasource가 `sqlite`이고 기본 `DATABASE_URL="file:./prisma/dev.db"`(`.env`)라 파일이 컨테이너 안에 있으면, 볼륨 없이 재배포 시 그 파일이 컨테이너 쓰기 레이어와 함께 사라진다. `prisma/seed.ts`가 매 `dev`/`start`마다 고정 이메일 2개(`admin@example.com`, `admin2@example.com`)를 upsert하는 최소 안전망은 있었지만, UI로 추가한 다른 관리자 계정은 이 시드 범위 밖이었다.

## 결정: `/app/prisma`가 아니라 별도 `/data` 경로에 볼륨 마운트
`prisma/` 디렉터리 자체를 볼륨으로 잡지 않았다 - 그 안에는 이미지가 갖고 있어야 할 `schema.prisma`/`migrations/`/`seed.ts`가 같이 있어서, 거기에 볼륨을 걸면 첫 배포 이후 이미지가 새 마이그레이션을 추가해도 이미 채워진 볼륨이 구버전 내용에 멈춰있는 문제가 생긴다. 대신:
- `docker-compose.yml`에서 `DATABASE_URL=file:/data/dev.db`로 오버라이드(`.env`의 기본값보다 우선), 이름 붙은 볼륨 `db-data`를 `/data`에만 마운트.
- `Dockerfile`은 `output: "standalone"` 트레이싱을 쓰지 않고 builder 스테이지의 `/app` 전체(풀 `node_modules` + `.next` + `prisma/` + `src/`)를 runner 스테이지로 복사. `npm start`가 `prisma migrate deploy && prisma db seed && dotenvx run -- next start`를 순서대로 실행하는데, 시드는 `tsx`로 `prisma/seed.ts`를 직접 실행(컴파일된 `.next` 산출물이 아니라 원본 TS 소스가 런타임에 필요)해서 standalone 트레이싱과는 안 맞는다.
- `better-sqlite3`(→ `@prisma/adapter-better-sqlite3`) 네이티브 모듈은 builder 스테이지에서 `npm ci`로 Linux용으로 새로 빌드되므로 호스트(Windows)의 `node_modules`를 복사해오는 문제는 없다.
- `src/lib/scraper/url-scraper.ts`의 헤드리스 스크래핑 경로가 `CHROME_BIN`/`/usr/bin/chromium` 등을 찾으므로, runner 스테이지에 Debian `chromium` 패키지를 설치하고 `CHROME_BIN=/usr/bin/chromium`을 지정.
- `dotenvx`로 암호화된 `.env`는 그대로 이미지에 포함(공개키만 있어 안전), 복호화에 필요한 `DOTENV_PRIVATE_KEY`는 이미지/레포에 절대 넣지 않고 호스트/CI 시크릿으로 주입(`docker-compose.yml`의 `${DOTENV_PRIVATE_KEY}` 치환).

## 검증
로컬 Docker(버전 29.7.2)로 실제 빌드 + 재배포 시나리오 재현:
1. `docker build` 성공 (better-sqlite3 네이티브 빌드 포함, `next build` 정상 완료 - 빌드 시점엔 `DOTENV_PRIVATE_KEY` 없어서 시크릿 복호화는 실패하지만 빌드 자체엔 영향 없음, 예상대로).
2. 격리된 테스트 볼륨으로 컨테이너 최초 기동 → 마이그레이션 5개 전부 적용, 시드 2계정 생성, `next start`가 `/login`에 200 응답.
3. Prisma 클라이언트로 관리자 추가 계정 1개를 직접 생성(UI로 만든 계정을 시뮬레이션).
4. 컨테이너를 삭제하고 **같은 볼륨**으로 재생성(재배포 재현) → "No pending migrations to apply", 시드는 그대로 2계정 upsert, 그리고 3번에서 만든 추가 계정까지 3개 전부 조회 확인 - 재배포로 데이터 유실 없음을 직접 검증.
5. 테스트 컨테이너/볼륨/이미지 정리 완료.

## 의도적 단순화: 컨테이너 root 유저 그대로 둠
Docker 린터가 "`node` 베이스 이미지가 root로 돈다"고 경고하지만, 여기선 무시했다 - `USER` 전환 + 볼륨(`/data`) 소유권 정리용 entrypoint 스크립트까지 넣는 건 이 단계(아이디어 검증용 B2B 내부 관리자 툴, 임의 사용자 코드 실행 경로 없음, 스크래퍼도 이미 `--no-sandbox`로 컨테이너 자체를 신뢰 경계로 안 쓰고 있음)에 비해 과한 하드닝이라고 판단. (ponytail: 실제 다중 테넌트/공개 서비스로 갈 때는 `USER node` + `gosu`로 볼륨 소유권만 넘기는 엔트리포인트 추가가 업그레이드 경로.)

## 스코프 밖 (건드리지 않음)
- 실제 EC2 인스턴스 프로비저닝, 도메인/TLS, nginx 등 리버스 프록시 설정 - Next.js 자체 self-hosting 가이드가 프로덕션에 리버스 프록시를 권장하지만 이번 스코프는 컨테이너 이미지와 볼륨 구성까지.
- EC2 인스턴스 자체가 아니라 EBS 같은 인스턴스 밖 영속 디스크에 Docker 볼륨이 있는지는 실제 인프라 구성 시점에 별도 확인 필요(인스턴스 로컬 디스크에만 있으면 인스턴스 교체 시 볼륨도 함께 사라짐).
- `package.json`의 `dev`/`start`/`build` 스크립트는 무변경 - 기존 `db:deploy && db:seed && next start` 흐름 그대로 이미지에 얹었다.
