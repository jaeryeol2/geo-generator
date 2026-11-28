---
name: browser-verification
description: >-
  Executes E2E live browser testing and autonomous debugging loops using chrome-devtools MCP.
  Use after any UI/frontend modification to verify rendering, console logs, and interactions until fully operational.
---

# Browser Verification & Autonomous Debug Loop Skill

Workflow for verifying changes and looping on bug fixes using `chrome-devtools` MCP.

## Verification Workflow

```
[Apply Code Changes]
       │
       ▼
[1. Navigate / Reload] ──► navigate_page / select_page
       │
       ▼
[2. Check Console Logs] ──► list_console_messages / get_console_message
       │
       ├─ Errors / Warnings found? ──► [Diagnose Root Cause] ──► [Edit Code] ──┐
       │                                                                       │
       ▼ (Clean)                                                               │
[3. Interactive Test] ──► click / type_text / fill_form / evaluate_script      │
       │                                                                       │
       ├─ Interaction failed? ─────────────────────────────────────────────────┤
       │                                                                       │
       ▼ (Passed)                                                              │
[4. Visual Confirmation] ──► take_screenshot                                   │
       │                                                                       │
       ├─ Layout/Style broken? ────────────────────────────────────────────────┘
       │
       ▼ (All Clean & Verified)
[Complete Task & Report]
```

## Step-by-Step Instructions

1. **Page Navigation**:
   - Call `list_pages` to locate the active dev server tab (`http://localhost:3010` - the app's default dev port). The chrome-devtools MCP's own debugging endpoint runs on a different port (`3001`, see `mcp-tools.md`), so no manual alternate-port workaround is needed - just run `npm run dev` and use the MCP tools directly.
   - Call `navigate_page` (or reload) to load updated code.
2. **Console Inspection**:
   - Call `list_console_messages` to check for React hydration errors, unhandled exceptions, or network failures.
3. **Behavioral Testing**:
   - Trigger user actions (uploading images, switching tabs, clicking generator buttons) using `click`, `fill`, `type_text`.
4. **Visual Inspection**:
   - Take full/element screenshots using `take_screenshot` to confirm CSS rendering and responsive layout.
5. **Fix & Repeat Loop**:
   - If ANY step fails, fix the code immediately and repeat from Step 1 without terminating the session or seeking premature confirmation.
