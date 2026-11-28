---
name: backoffice-export
description: >-
  Generates 100% inline-styled HTML and standalone Schema.org JSON-LD for e-commerce backoffices (Naver SmartStore, Coupang, Cafe24).
  Use when building or modifying HTML generators, JSON-LD builders, or clipboard export features.
---

# Backoffice Export Skill

Guide for exporting generated product detail layouts to commercial backoffice WYSIWYG editors and custom storefronts.

## Export Architecture

1. **100% Inline CSS HTML (Primary Output)**:
   - Must use pure inline `style="..."` attributes on every semantic tag (`<table>`, `<th>`, `<td>`, `<div>`, `<span>`, `<h1>`, `<h2>`, `<p>`).
   - No external `<link>` stylesheets, `<style>` blocks, or `<script>` tags (will be stripped by Naver/Coupang XSS filters).
   - Support `{{IMAGE_URL}}` CDN placeholder substitution.
2. **Schema.org JSON-LD (Reference Output, Not Copy-Paste)**:
   - Standalone `<script type="application/ld+json">` block, shown read-only with no copy CTA - it is a structure reference for the dev team, not a static blob meant to be pasted as-is.
   - A real custom storefront renders JSON-LD dynamically server-side from live product DB values. `price`, `availability`, and `aggregateRating` change after this tool generates its snapshot, so never frame them as ready-to-hardcode - only the field structure/hierarchy is meant to be copied; the values must come from the live DB at render time.
3. **Security & Validation**:
   - Sanitize all user-input strings before HTML interpolation to avoid injection.
