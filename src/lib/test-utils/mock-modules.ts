import { mock } from 'node:test';

/**
 * Returns an `applyMocks()` bound to its own private "currently active
 * mocks" list, scoped to whichever test file calls this factory - shared
 * bookkeeping for the "re-mock a dependency per test case" pattern used
 * across this project's *.test.ts files (jwt.test.ts, pipeline-helpers.
 * test.ts, providers.test.ts), each calling `const applyMocks =
 * createMockReloader();` once at module scope. A single shared module-level
 * list (the first version of this helper) would let one test file's
 * `.restore()` race a different file's still-active mock if node:test's
 * default per-file process isolation is ever relaxed - this keeps the DRY
 * win (the restore-then-apply bookkeeping) without that cross-file risk.
 *
 * Callers still need to dynamically `import()` their target module with a
 * cache-busting query string themselves afterward - that import must happen
 * in the calling file for its relative specifier to resolve, so it can't be
 * factored out here.
 *
 * `namedExports` (not the newer `exports`) matches @types/node@20, this
 * project's pinned version - see jwt.test.ts's original ponytail note.
 */
export const createMockReloader = () => {
  let activeMocks: Array<ReturnType<typeof mock.module>> = [];

  return (mockSpec: Record<string, Record<string, unknown>>): void => {
    for (const m of activeMocks) m.restore();
    activeMocks = Object.entries(mockSpec).map(([modulePath, namedExports]) =>
      mock.module(modulePath, { namedExports }),
    );
  };
};
