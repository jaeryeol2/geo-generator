# public 전환: `.env`를 git에서 제외

## 배경
회사 소속 프로젝트에서 개인 프로젝트로 전환하면서 레포를 public으로 바꾸기로 했다. 그전까지는 dotenvx로 암호화한 `.env`를 커밋하고, 복호화 키(`.env.keys` / `DOTENV_PRIVATE_KEY`)만 레포 밖에 두는 방식이었다.

## 결정
- `.env`는 암호화돼 있어도 커밋하지 않는다(`.gitignore`에 추가). 키 이름 템플릿은 `.env.example`.
- 이유: 암호문은 한 번 public에 올라가면 회수할 수 없다. 나중에 `.env.keys`가 한 번이라도 새면(서버, 백업, 다른 PC) 그 시점의 키가 전부 복호화된다. 공유할 팀원이 없는 개인 레포에서는 암호화 `.env`를 커밋할 이점이 없다.
- 기존 히스토리(암호화 `.env` 2개 버전, 회사명 언급 포함)는 public 전환 시 단일 커밋으로 새로 시작해 제거했다. 이전 히스토리는 로컬 git bundle로만 보관한다.

## 배포 영향
서버는 `git pull`로 `.env`를 받던 구조였다. 이제는 `scp`로 직접 복사한다(`lightsail-deploy-guide.md` 7장). `.dockerignore`는 `.env.keys`만 제외하므로 서버에 놓인 `.env`는 이미지 빌드에 그대로 들어가고, 런타임 복호화(`DOTENV_PRIVATE_KEY`)는 이전과 같다.

주의: 이 변경을 받는 첫 `git pull`/`reset`은 서버의 `.env`를 지운다(추적 중이던 파일이 추적 해제되기 때문). 이후 `scp`로 다시 복사해야 한다.
