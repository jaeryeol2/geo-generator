import { redirect, RedirectType } from 'next/navigation';

// Catch-all for any path with no matching route. proxy.ts already redirects
// USER-role sessions away from every non-'/' path before this ever renders,
// but an ADMIN/SUPER_ADMIN session (or any other unmatched path proxy.ts
// lets through) hitting a genuinely nonexistent URL would otherwise fall
// through to Next's default not-found page - this sends it home instead.
export default function CatchAllPage() {
  redirect('/', RedirectType.replace);
}
