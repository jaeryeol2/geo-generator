# Code Quality, Architecture & Execution Rules

## 1. Type Safety & TypeScript Rigor (Strict Zero-`any` Policy)
- **Zero-`any` Standard**: Usage of the `any` type is strictly prohibited across all code and tests (TypeScript `strict` mode throughout).
- **Type Narrowing & Boundaries**: For uncertain boundary values or dynamic data, use `unknown` with type narrowing (`typeof`, `instanceof`, custom type guards), generics, or explicit interfaces/schemas (e.g., Zod).

---

## 2. Conditionals & Control Flow Standards
- **Strict Ban on Nested Ternary Operators**:
  - Nested ternary operators (`a ? b : c ? d : e`) are strictly prohibited to prevent cognitive complexity spikes and maintain readability/SonarQube compliance.
  - Only single-level ternary expressions for simple binary checks are permitted.
- **Branching Rules**:
  - **<= 4 Condition Branches**: Use standard `if / else if / else` statements.
  - **>= 5 Condition Branches (> 4 branches)**: Must refactor into a `switch` statement, Strategy Pattern, or Dynamic Lookup Table to minimize cognitive complexity.

---

## 3. Array Iteration & Loop Optimization
- **`Array.prototype.forEach` Strictly Prohibited**:
  - Banned because `forEach` does not await `async` callbacks - each iteration's promise is fired and forgotten, so async side effects run out of order or rejections go unhandled. `for...of` awaits correctly and stays the standard even for sync code, for consistency.
- **Transformations with Return Values**:
  - Use functional higher-order methods: `.map()`, `.filter()`, `.reduce()`, `.some()`, `.every()`.
- **Side-Effects & Simple Iteration (No Return Value)**:
  - Standardize on `for...of` loops as the default iteration pattern.
- **Large Datasets & Known Array Size (Pre-allocation Optimization)**:
  - Reserve this for actual hot paths with large, fixed-size data - canvas/pixel buffers, image chunk slicing, large binary/byte arrays. For everyday UI collections (specs, highlights, FAQs, gallery items, form lists) use plain `.push()`/array literals; pre-allocating those is premature optimization with no measurable benefit.
  - Within a qualifying hot path: use traditional optimized loops (`for (let i = 0; i < len; i++)` or `while`), pre-allocate memory with `new Array(size)`, and assign values directly via index (`arr[i] = value`).

---

## 4. Design Patterns & Mandatory Annotation
- **Active Pattern Adoption**:
  - Apply a design pattern (Strategy, Factory, Builder, Middleware/Pipeline, Dynamic Lookup Table, etc.) only when it measurably reduces complexity, removes real duplication, or is required by Section 2's >=5-branch rule - never for single-use or trivial logic. A plain function or `if/else` is preferred over introducing a pattern for its own sake; forcing a pattern onto simple code is itself an overcomplication (see the global Simplicity First principle).
- **Mandatory Pattern Documentation**:
  - Any module, class, or function applying a design pattern must include a JSDoc block declaring the pattern name and a concise explanation of its mechanism.
  - Example:
    ```typescript
    /**
     * @pattern Strategy Pattern
     * @description Encapsulates VLM provider parsing strategies to allow dynamic runtime switching.
     */
    ```

---

## 5. React & Next.js Architecture Standards
- **Component & Function Declarations**:
  - React components (`.tsx` files, including `page.tsx`/`layout.tsx`) MUST use **Function Declarations** (`function ComponentName() {}`).
  - Next.js framework-convention exports MUST also use **Function Declarations**, matching Next.js's own documented convention, regardless of file extension: Route Handlers (`GET`/`POST`/`PUT`/`PATCH`/`DELETE`/`OPTIONS`/`HEAD` exported from `route.ts`), `middleware.ts`'s `middleware`, `generateMetadata`/`generateStaticParams`/`generateViewport`/`generateImageMetadata`, and Server Actions (`'use server'` functions).
  - Every other `*.ts` feature/business-logic function, plus internal event handlers and utilities (including those inside `.tsx` components), MUST use **Function Expressions or Arrow Functions** (`const foo = () => {}`).
  - Class components are strictly prohibited. Apply functional component and custom hook patterns consistently.
- **Next.js App Router & Server/Client Boundaries**:
  - **RSC Route Invariant**: `page.tsx` and route files MUST remain pure React Server Components (RSC). Never declare `'use client'` in `page.tsx`.
  - **Client Component Extraction**: All interactive state, browser APIs, and event handlers must be isolated into modular Client Components (`components/`), Custom Hooks (`hooks/`), or utility functions (`lib/`).
  - **RSC & Metadata Caching**: Wrap fetch functions in React `cache()` when querying data shared between RSC rendering and `generateMetadata()` to prevent duplicate network requests.
- **Styling**: Prioritize Tailwind CSS v4 utility classes.

---

## 6. Memory & Performance Optimization
- **Image & Canvas Lifecycle**:
  - Always revoke object URLs (`URL.revokeObjectURL()`) when images or sliced chunks are unmounted/replaced to prevent memory leaks.
  - Offload heavy canvas slicing operations or clean up canvas references immediately after chunk generation.
- **Closure Reference Release**:
  - When a closure (an inner function returned from an outer function, e.g. `const proc = outer()`) is stored in a `let`/mutable binding that outlives its call site (module-level variable, class field, cache/array/Map entry) rather than a `const` local that naturally falls out of scope, set that binding to `null` once the closure is no longer needed so its captured lexical environment (and anything large it holds - buffers, DOM nodes, big arrays) becomes eligible for GC.
  - Do NOT null out a `const` closure reference that is local to the calling function/block - it goes out of scope and is GC'd automatically when the function returns; adding `= null` there is dead code. This rule only applies to closures kept alive in a long-lived container.

---

## 7. SonarQube Clean Code & Security Guidelines
- **Cognitive Complexity**: Keep functions small, modular, and single-responsibility (Cognitive Complexity < 15 per function).
- **Security & XSS Prevention**:
  - Avoid `dangerouslySetInnerHTML`. Never inject untrusted external text directly into the DOM.
  - Sanitize user-injected text and ensure output HTML generation uses secure escaping patterns.

---

## 8. Chrome DevTools E2E Verification & Loop Rule
After modifying UI components, rendering pipelines, or interactive features, verify live with `chrome-devtools` MCP and never claim completion before confirming zero browser console errors. Full loop rules: `ui-verification.md` (path-scoped, loads with UI files).

## 9. Color Contrast (WCAG AA)
See `ui-verification.md` (path-scoped). Never use `text-zinc-400`/`text-zinc-500` as light-mode text on light backgrounds, or `-500` badge shades with white text.

## 10. Agent Execution Rules
1. **Preserve Domain Goals**: Every feature, component, and generator output MUST serve the dual goal of high-aesthetic e-commerce presentation + GEO/SEO machine readability.
2. **Improvement Documentation**: Any improvement-type change (an architecture decision, a root-cause bug fix, a feature addition worth remembering, a discussion outcome that changes how something works) MUST be written up as a markdown doc under `docs/improve/<topic>.md` - never at the `docs/` root and never skipped just because the change already shipped in code.
