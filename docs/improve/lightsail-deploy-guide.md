# Lightsail 배포 가이드 (서울, Docker Compose + Caddy)

이 문서는 서버를 처음 세우는 순서와 이후 업데이트 절차만 다룬다.

구성: Lightsail 인스턴스 1대 → Caddy(80/443, 자동 TLS) → app(3000, 외부 비노출). SQLite·인증서는 Docker 볼륨(인스턴스 디스크)에 저장.

## 0. 준비물
- AWS 계정, 로컬에 AWS CLI(`aws configure`, IMDSv2 설정용 - 콘솔에 해당 메뉴 없음)
- 도메인 DNS 관리 권한
- 로컬 `.env`(dotenvx 암호화본)와 `DOTENV_PRIVATE_KEY`(로컬 `.env.keys`) - 둘 다 레포에 없음
- GitHub 레포 읽기 권한(서버용 deploy key)

## 1. 인스턴스 생성 (Lightsail 콘솔)
1. Create instance → 리전 **Seoul (ap-northeast-2)**
2. Platform **Linux/Unix** → Blueprint **OS Only → Ubuntu 24.04 LTS**
3. 플랜 **$24 (4GB RAM / 2 vCPU / 80GB SSD)** - 서버에서 `next build` + 상주 Chromium 때문에 2GB는 부족
4. 이름 예: `geo-generator` (아래 명령의 `<instance>`)
5. Networking → **Create static IP** → 이 인스턴스에 attach. 고정 IP 없으면 재시작 때 IP가 바뀌어 DNS·인증서가 깨진다.

## 2. 방화벽 (인스턴스 → Networking)
IPv4 Firewall을 아래만 남긴다:

| 포트 | 대상 |
|---|---|
| 22 (SSH) | 본인 IP만 (`Restrict to IP address`). 콘솔 브라우저 SSH를 쓰려면 `Allow Lightsail browser SSH` 체크 |
| 80 (HTTP) | Any - Let's Encrypt 인증·HTTPS 리다이렉트 |
| 443 (HTTPS) | Any |

- 3000은 열지 않는다(compose에서도 app 포트 미노출).
- HTTP/3을 쓰려면 UDP 443 추가(선택, 없어도 TCP로 동작).
- **IPv6 Firewall은 별도 목록**이다. 같은 규칙으로 맞추거나, IPv6를 안 쓰면 꺼둔다. DNS에 AAAA 레코드를 넣지 않으면 IPv6는 안 쓰는 것.

## 3. IMDSv2 강제 (로컬 터미널)
Chromium 내부 리다이렉트로 메타데이터(`169.254.169.254`)를 찌르는 SSRF 대비. 토큰 필수 + hop limit 1이면 Docker 브리지 컨테이너는 토큰을 못 받는다.

```bash
aws lightsail update-instance-metadata-options \
  --region ap-northeast-2 --instance-name <instance> \
  --http-tokens required --http-put-response-hop-limit 1

# 확인: httpTokens=required, httpPutResponseHopLimit=1
aws lightsail get-instance --region ap-northeast-2 --instance-name <instance> \
  --query 'instance.metadataOptions'
```

## 4. 자동 스냅샷
인스턴스 → Snapshots → **Automatic snapshots 활성화** (일 1회, 최근 7개 보존). Docker 볼륨이 인스턴스 루트 디스크(`/var/lib/docker`)에 있으므로 SQLite DB와 Caddy 인증서까지 함께 백업된다. 복구 = 스냅샷에서 새 인스턴스 생성 → 고정 IP 재attach.

## 5. 서버 초기 세팅 (SSH 접속 후)
```bash
# 패키지 업데이트
sudo apt-get update && sudo apt-get upgrade -y

# swap 2GB - next build 피크와 Chromium 동시 사용 시 OOM 방지
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h   # Swap 2.0Gi 확인

# Docker Engine + compose plugin (공식 스크립트)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit   # 재접속해야 docker 그룹 반영
```

재접속 후 `docker compose version`이 나오면 OK.

## 6. 코드 받기
```bash
# 서버 전용 deploy key 생성 → 공개키를 GitHub 레포 Settings → Deploy keys에 read-only로 등록
ssh-keygen -t ed25519 -f ~/.ssh/geo_deploy -N ''
cat ~/.ssh/geo_deploy.pub

GIT_SSH_COMMAND='ssh -i ~/.ssh/geo_deploy' \
  git clone git@github.com:jaeryeol2/geo-generator.git ~/geo-generator
cd ~/geo-generator
git config core.sshCommand 'ssh -i ~/.ssh/geo_deploy'
```

## 7. 시크릿 파일
앱용 `.env`(dotenvx 암호화본)는 git에 없으므로 로컬에서 직접 복사한다. 이미지 빌드 시 `.env`가 함께 들어간다(`.dockerignore`는 `.env.keys`만 제외).

```bash
# 로컬에서
scp .env <user>@<static-ip>:~/geo-generator/.env
```

그리고 레포 **밖**에 compose 변수 파일을 만든다. 앱용 `.env`와 섞지 않는다.

```bash
cat > ~/geo-deploy.env <<'EOF'
DOMAIN=geo.example.com
DOTENV_PRIVATE_KEY=여기에_키
EOF
chmod 600 ~/geo-deploy.env

# 모든 compose 명령이 이 파일을 봐야 함 (DOMAIN/DOTENV_PRIVATE_KEY가 `:?` 필수라 없으면 logs/ps도 실패)
echo "alias dc='docker compose --project-directory ~/geo-generator --env-file ~/geo-deploy.env'" >> ~/.bashrc
source ~/.bashrc
```

키는 `nano ~/geo-deploy.env`로 직접 붙여넣는다(셸 히스토리에 남기지 않기).

## 8. DNS
도메인 DNS에 **A 레코드: `DOMAIN` → 고정 IP**.

- Cloudflare를 쓰면 반드시 **DNS only(회색 구름)**. 프록시(주황)는 100초에서 끊어 최대 310초 걸리는 추출 요청이 실패한다. ALB도 같은 이유(기본 60초)로 쓰지 않는다.
- 전파 확인: `dig +short <DOMAIN>` 이 고정 IP를 돌려줄 때까지 기다린 뒤 다음 단계. 전파 전에 띄우면 Caddy가 인증서 발급을 재시도하며 기다린다(치명적이진 않음).

## 9. 첫 기동
```bash
dc up -d --build      # 첫 빌드 수 분 소요
dc ps                 # app, caddy 둘 다 running
dc logs -f caddy      # "certificate obtained successfully" 확인 후 Ctrl+C
dc logs app | tail -30   # 마이그레이션 적용 + seed + "Ready" 확인
```

## 10. 동작 확인
```bash
curl -sI https://<DOMAIN>/login | head -1                          # HTTP/2 200
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<DOMAIN>/api/scrape   # 401
curl -s -o /dev/null -w '%{http_code}\n' http://<DOMAIN>/login     # 308 (HTTPS 리다이렉트)
```

브라우저에서 seed 계정(`admin@example.com` / `admin2@example.com`, 비밀번호는 `.env`의 `ADMIN_PASSWORD` / `ADMIN2_PASSWORD`)으로 로그인 → URL 하나로 생성까지 돌려본다. 로그인 직후 비밀번호를 앱에서 바꿔둔다 - 이후 재시작해도 유지된다.

## 업데이트 배포
```bash
cd ~/geo-generator && git pull
dc build              # 빌드 중에도 기존 컨테이너는 계속 서비스
dc up -d              # 새 이미지로 교체 (수 초 다운타임), 새 마이그레이션은 start 시 자동 적용
docker image prune -f # 이전 이미지 정리 - 80GB 디스크 차지 방지
```

마이그레이션이 들어간 배포라면 직전에 Lightsail 수동 스냅샷을 하나 떠둔다.

`.env` 값을 바꿨다면 `scp`로 다시 복사한 뒤 `dc build && dc up -d`.

## 운영 메모
- 재부팅: compose의 `restart: unless-stopped`로 Docker 기동 시 자동 복구. Docker 서비스는 설치 스크립트가 enable 해둠.
- 로그: 컨테이너당 10MB × 3 로테이션. `dc logs --since 1h app`.
- 관리자 비밀번호 분실: `.env` 수정으로는 복구 안 됨(seed가 기존 행의 비밀번호를 건드리지 않음). 다른 관리자가 있으면 그 계정으로 처리, 없으면 해당 User 행 삭제 후 `dc restart app` → `.env` 비밀번호로 재생성.
- 디스크·메모리: `df -h`, `free -h`, `docker stats --no-stream`. 메모리가 상시 빡빡하면 Chromium 탭 동시성 제한(토론 P1) 먼저, 그다음 8GB 플랜.
- 배포 직후 남은 P1: Chromium 탭 동시성 세마포어.
