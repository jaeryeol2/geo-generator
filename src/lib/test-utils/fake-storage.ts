/**
 * Minimal in-memory Web Storage polyfill for tests - Node has no built-in
 * `localStorage`/`sessionStorage` global (confirmed: absent even in Node 24),
 * and adding jsdom just for this would violate this project's "no new test
 * dependencies" decision (see docs/improve/test-infrastructure.md). The
 * Storage interface itself is simple enough to hand-roll.
 */
export class FakeStorage implements Storage {
  private readonly store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}
