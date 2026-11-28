#!/usr/bin/env bash
# PostToolUse(Write|Edit|MultiEdit): VS Code Problems 패널과 같은 소스(tsc + ESLint)로 진단.
# 문제 있으면 exit 2 + stderr -> Claude에게 피드백되어 수정 유도.
f=$(jq -r '.tool_input.file_path // .tool_response.filePath // empty')
case "$f" in
  *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs) ;;
  *) exit 0 ;;
esac
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
case "$f" in "$root"/*) ;; *) exit 0 ;; esac
[ -f "$f" ] || exit 0
cd "$root" || exit 0

# tsc는 프로젝트 전체: 시그니처 변경이 다른 파일을 깨뜨리는 경우까지 잡음.
ts=$(pnpm exec tsc --noEmit --pretty false --incremental \
  --tsBuildInfoFile node_modules/.cache/claude-hook.tsbuildinfo 2>&1)
ts_rc=$?
# error + warning 모두 실패 처리. SonarLint 재현용 SonarJS 규칙 포함 설정 사용.
lint=$(pnpm exec eslint -c .claude/hooks/eslint.problems.mjs --no-warn-ignored --max-warnings 0 "$f" 2>&1)
lint_rc=$?

[ $ts_rc -eq 0 ] && [ $lint_rc -eq 0 ] && exit 0
{
  echo "VS Code Problems 감지 (error/warning 모두 수정 후 다시 확인할 것):"
  echo "의도된 오탐(sonarjs 보안 hotspot 등)은 코드를 바꾸지 말고 사용자에게 보고. 해제는 .claude/hooks/eslint.problems.mjs에서."
  [ $ts_rc -ne 0 ] && printf '\n[tsc]\n%s\n' "$(printf '%s\n' "$ts" | head -40)"
  [ $lint_rc -ne 0 ] && printf '\n[eslint] %s\n%s\n' "$f" "$(printf '%s\n' "$lint" | head -40)"
} >&2
exit 2
