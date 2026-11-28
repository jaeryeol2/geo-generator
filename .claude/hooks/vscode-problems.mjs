// PostToolUse(async, asyncRewake): 실제 VS Code Problems 패널 내용(SonarLint 포함)을 읽어 편집 파일의
// error/warning이 있으면 exit 2로 Claude를 깨운다. 데이터는 vscode-problems-exporter 확장이 기록.
import fs from 'node:fs';
import path from 'node:path';

const SETTLE_MS = 2500; // 마지막 진단 변경 후 이만큼 조용하면 분석 완료로 간주 (tsserver -> SonarLint 순차 갱신)
const TIMEOUT_MS = 30000;
const POLL_MS = 500;

const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const file = input.tool_input?.file_path ?? input.tool_response?.filePath;
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const dumpPath = path.join(root, 'node_modules', '.cache', 'vscode-problems.json');

if (!file?.startsWith(root + path.sep) || !fs.existsSync(dumpPath)) process.exit(0);

const readDump = () => {
  try {
    return JSON.parse(fs.readFileSync(dumpPath, 'utf8'));
  } catch {
    return null; // 확장이 쓰는 도중
  }
};

const t0 = Date.now();
let dump = readDump();
let fresh = false;
while (Date.now() - t0 < TIMEOUT_MS) {
  await new Promise((r) => setTimeout(r, POLL_MS));
  dump = readDump() ?? dump;
  const updated = dump?.fileUpdatedAt?.[file] ?? 0;
  if (updated > t0 && Date.now() - updated >= SETTLE_MS) {
    fresh = true;
    break;
  }
}

const problems = (dump?.problems ?? []).filter((p) => p.file === file);
if (problems.length === 0) process.exit(0);

const rel = path.relative(root, file);
const lines = problems.map(
  (p) => `${rel}:${p.line}:${p.col} ${p.severity} [${p.source} ${p.code}] ${p.message}`,
);
console.error(
  [
    `VS Code Problems (${problems.length}건) - error/warning 모두 수정할 것:`,
    fresh ? '' : '(편집 후 재분석 미확인: 파일이 VS Code에 안 열려 있으면 이전 결과일 수 있음. 코드로 확인 후 처리)',
    ...lines,
  ]
    .filter(Boolean)
    .join('\n'),
);
process.exit(2);
