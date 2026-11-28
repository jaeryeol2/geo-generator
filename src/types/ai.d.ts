/** One sliced image chunk sent from the client to an `app/api/extract/*` route - `base64` for new uploads, `url` when re-sending an already-hosted segment. */
export interface SegmentPayload {
  id?: string;
  base64?: string;
  url?: string;
  originalName?: string;
}
