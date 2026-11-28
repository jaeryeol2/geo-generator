# MCP (Model Context Protocol) Integration Guidelines

This project is integrated with multiple MCP servers. Follow these mandatory operating protocols to ensure contextual accuracy, code quality, and runtime verification.

---

## 1. General Tool-Calling Principles
- **Mandatory Tool Engagement:** Do not rely solely on internal training weights for live browser states or external documentation. Always call the corresponding MCP tool first.
- **Verification First:** Fetch real data via MCP tools before refactoring, debugging, or generating architectural solutions.
- **Failure Handling:** If an MCP server fails or times out, report the exact error to the user rather than guessing or fabricating results.

---

## 2. Server-Specific Instructions

### `chrome-devtools`
- **Purpose:** Live browser DOM inspection, console error tracking, network profiling, and frontend runtime validation (`http://localhost:3010`).
- **Trigger Conditions:**
  - When debugging UI layout rendering, React/Vue reactivity, or DOM events.
  - When analyzing runtime JavaScript exceptions, network API payloads, or CSS/styling glitches.
  - When adding or changing any text/badge color - run a Lighthouse accessibility (`color-contrast`) audit rather than eyeballing it.
- **Action:** Connect to the live browser instance, inspect console logs/network waterfall, and verify UI state changes directly against the running application.
- **Port setup:** app dev server on `3010`, chrome-devtools MCP debug Chrome on `3001` - keep the two on different ports (they previously collided). Lighthouse contrast audits: see `ui-verification.md`.

---

## 3. Workflow Execution Order

Typical sequence when a task touches multiple servers - skip steps that don't apply:

1. **Research** - `context7` for external library/API docs before writing any code.
2. **Implement** the change.
3. **Live verify** - for UI/frontend changes, `chrome-devtools` per `ui-verification.md`'s E2E loop (console, network, screenshot, and Lighthouse contrast audit when colors changed).
