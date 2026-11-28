/** Shared shape for the diagnostic error modal - `type` picks its icon/badge style (see `lib/diagnostic/diagnostic-helpers.ts`). */
export interface DiagnosticModalData {
  type:
    | 'url_scrape'
    | 'image_process'
    | 'dom_parse'
    | 'vlm_api'
    | 'validation'
    | 'general';
  title: string;
  subtitle?: string;
  message: string;
  solution?: string;
  technicalDetail?: string;
}
