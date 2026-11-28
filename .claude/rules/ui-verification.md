---
paths:
  - "src/components/**"
  - "src/app/**/*.tsx"
  - "src/hooks/**"
---

# UI Verification & Color Contrast

Moved out of `code-quality.md` §8/§9 so it loads only when touching UI files.

## Chrome DevTools E2E Verification & Loop Rule
- **Mandatory Live Verification**:
  - After modifying UI components, rendering pipelines, or interactive features, the agent MUST verify the live result using `chrome-devtools` MCP.
- **Autonomous Fix Loop**:
  - Check browser console (`list_console_messages`), network requests (`list_network_requests`), and UI visual output (`take_screenshot`).
  - If any runtime error, hydration mismatch, styling break, or functional regression is detected: **do not stop or ask user**—diagnose root cause, apply surgical code fix, and re-test in `chrome-devtools` until all verifications pass cleanly.
- **Scope of This Autonomy**:
  - This "don't stop" carve-out covers only fixing the observed regression itself (the specific console error, hydration mismatch, styling break, or functional break just introduced). It does not authorize skipping user confirmation for unrelated design/product decisions, scope changes, or ambiguous requirements surfaced along the way - those still follow the normal "ask when unclear" rule.
- **No Early Completion Claim**:
  - Never claim completion before confirming zero browser console errors and expected visual/interactive behavior.

## Color Contrast (WCAG AA)
- Do not use `text-zinc-400` or `text-zinc-500` as the sole (non-`dark:`-guarded) light-mode text color on light backgrounds (`white`, `zinc-50`, `zinc-100`) - both routinely fail the 4.5:1 contrast ratio for normal/bold small text in this project's actual measurements. Use `text-zinc-600` or darker for secondary/muted light-mode text; leave the `dark:` value untouched unless it's separately confirmed to fail.
- Colored badges with white text (`bg-emerald-500`, `bg-amber-500`, `bg-red-500`, `bg-yellow-500`, `bg-orange-500`, etc.) need at least the `-600`/`-700` shade to meet 4.5:1 with a white foreground - the default `-500` shade in Tailwind's palette is a common failure point.
- Verify with the `chrome-devtools` MCP's Lighthouse accessibility audit (`color-contrast` check, `lighthouse_audit` with `mode: "snapshot"` right after generating a result, or `mode: "navigation"` for a cold load) after adding or changing any text/badge color, rather than eyeballing it.
