---
name: vlm-extraction
description: >-
  Extracts structured product specifications, highlights, and FAQs from detail images and multi-source inputs using Vision-Language Models.
  Use when prompting VLMs, handling provider responses, or formatting simulation scenarios.
---

# VLM Extraction Skill

Guide for processing multi-source inputs (Images, Scraped URLs, Notes) through Vision-Language Models (OpenAI, Gemini, Claude, Ollama) into `ExtractedProductData`.

## Key Steps & Execution Guidelines

1. **Multi-Source Data Preprocessing**:
   - For pasted plain text notes, collapse redundant spaces and compress multiple line breaks before passing to the AI API.

2. **Zero-Knowledge Consumer Search Simulation (`simulatedScenarios`)**:
   - **STRICT Zero Reverse-Fitting Rule**: Never inject spec values (dB, W, Q-max, 실온보관, 10인분) or brand names into `userQuery`.
   - **Simulate 3 Realistic Consumer Tiers**:
     - *Tier 1 (Zero-Knowledge Situational)*: Pure everyday distress/needs from someone who doesn't know this product exists.
     - *Tier 2 (Skeptical Fact-Check)*: Verification questions doubting exaggerated marketing claims.
     - *Tier 3 (Real-World Usability)*: Practical daily maintenance, storage, and washing concerns.
   - **AI Summary Answer**: Show how the AI search engine cites the product's verified table specs as the ground truth answer to the consumer's question.

3. **Content Type Classification (`contentType`)**:
   - Classify `'product'` (default - a sellable item) vs `'article'` (blog post, event page, company-intro content with nothing being sold), based only on genuine input signals - default to `'product'` when ambiguous. This changes whether the JSON-LD builder emits Product+Offer or Article (see `product-schema.md`'s Schema Invariants).

4. **Multi-AI Provider Invocation & Fail-Fast Error Handling**:
   - Adhere to the unified `VLMProvider` interface.
   - No mock/fallback provider - a missing or invalid API key fails the request immediately (single-model execution, no fallback loops).
   - Catch and structure API errors into the `DiagnosticModalData` format for the self-diagnosis modal.

5. **AS-IS Diagnosis Gating (`GeneratorMode`) & Direct URL Fetch**:
   - `buildCompositePrompt`'s `mode` option (`'diagnose' | 'optimize'`) is the sole gate on whether `geoAudit` may be populated: diagnose mode diagnoses whenever a URL is present; optimize mode must never populate `geoAudit` regardless of input.
   - Claude (`web_fetch`) and Gemini (`urlContext`) can fetch the target URL themselves in-request (`supportsDirectUrlFetch: true`) as a supplement/cross-check to scraping - never send a bare URL string to an engine without this tool and expect it to "analyze" the page, that's hallucination.
   - Gemini-specific: never combine `responseMimeType: 'application/json'` with the `urlContext` tool - confirmed via live testing to hang indefinitely. Drop `responseMimeType` whenever the URL tool is enabled for that request.
