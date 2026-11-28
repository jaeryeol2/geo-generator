import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // VS Code extension runtime only supports CJS `require('vscode')`.
  {
    files: [".claude/hooks/vscode-problems-exporter/**"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Claude Code plugin-generated CJS helper scripts (graft), not app source.
    ".claude/helpers/**",
    ".trail/**",
  ]),
]);

export default eslintConfig;
