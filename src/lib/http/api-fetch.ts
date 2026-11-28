import { appFetch } from 'app-fetch';

/**
 * Shared appFetch client for calling this app's own /api/* routes (from both
 * client components and server-side proxy routes). Those routes proxy to or
 * run AI requests bounded by AI_REQUEST_TIMEOUT_MS (300s) server-side, so
 * this client needs headroom above that instead of appFetch's 3s default.
 */
export const internalApiFetch = appFetch.create({ timeout: 310000 });
