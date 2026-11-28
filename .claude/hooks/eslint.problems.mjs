// 훅 전용 ESLint 설정: 프로젝트 설정 + SonarJS(VS Code SonarLint와 같은 분석 엔진).
// 프로젝트 eslint.config.mjs에 넣지 않는 이유: VS Code ESLint 확장이 SonarLint와 같은 경고를 중복 표시함.
import sonarjs from "eslint-plugin-sonarjs";
import projectConfig from "../../eslint.config.mjs";

const problemsConfig = [
  ...projectConfig,
  sonarjs.configs.recommended,
  // 의도된 오탐만 범위 한정 해제 - 훅이 SSRF 가드/테스트 픽스처를 "고치지" 않게.
  {
    files: ["**/*.test.ts"],
    rules: {
      "sonarjs/no-clear-text-protocols": "off", // http:// 픽스처 URL
      "sonarjs/no-hardcoded-ip": "off", // 사설 IP 차단 검증용
      "sonarjs/pseudo-random": "off", // mock 캐시 무효화용 쿼리
      "sonarjs/assertions-in-tests": "off", // assertBlocked() 등 헬퍼 내부 assert 미인식
    },
  },
  {
    files: ["src/lib/scraper/ssrf-guard.ts"],
    rules: { "sonarjs/no-hardcoded-ip": "off" }, // 차단 대상 IP 목록 자체가 목적
  },
];

export default problemsConfig;
