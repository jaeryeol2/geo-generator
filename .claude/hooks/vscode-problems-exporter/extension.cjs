// VS Code Problems(error/warning) -> <workspace>/node_modules/.cache/vscode-problems.json
// check-problems 훅이 있는 워크스페이스에만 기록. fileUpdatedAt = 파일별 마지막 진단 변경 시각(ms),
// 훅은 이 값으로 "편집 이후 재분석된 결과인지" 판단한다.
const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join('node_modules', '.cache', 'vscode-problems.json');
const MARKER = path.join('.claude', 'hooks', 'check-problems.sh');

const toProblem = (uri, d) => ({
  file: uri.fsPath,
  line: d.range.start.line + 1,
  col: d.range.start.character + 1,
  severity: d.severity === vscode.DiagnosticSeverity.Error ? 'error' : 'warning',
  source: d.source ?? '',
  code: typeof d.code === 'object' ? String(d.code.value) : String(d.code ?? ''),
  message: d.message,
});

const collectProblems = (root) =>
  vscode.languages
    .getDiagnostics()
    .filter(([uri]) => uri.fsPath.startsWith(root + path.sep))
    .flatMap(([uri, diags]) =>
      diags
        .filter((d) => d.severity <= vscode.DiagnosticSeverity.Warning)
        .map((d) => toProblem(uri, d)),
    );

const activate = (context) => {
  const fileUpdatedAt = {};
  let timer;

  const dump = () => {
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      const root = folder.uri.fsPath;
      if (!fs.existsSync(path.join(root, MARKER))) continue;
      const out = path.join(root, OUT);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const problems = collectProblems(root);
      fs.writeFileSync(out, JSON.stringify({ updatedAt: Date.now(), fileUpdatedAt, problems }));
    }
  };

  context.subscriptions.push(
    vscode.languages.onDidChangeDiagnostics((e) => {
      const now = Date.now();
      for (const uri of e.uris) fileUpdatedAt[uri.fsPath] = now;
      clearTimeout(timer);
      timer = setTimeout(dump, 300);
    }),
  );
  dump();
};

module.exports = { activate, deactivate: () => {} };
