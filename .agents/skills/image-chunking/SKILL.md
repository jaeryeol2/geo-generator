---
name: image-chunking
description: >-
  Preprocesses and chunks ultra-long product detail images (10k-30k px) with smart edge detection and overlap buffers.
  Use when implementing or optimizing image slicing pipelines and canvas operations.
---

# Image Chunking & Slicing Skill

Guide for slicing long e-commerce canvas detail images into AI-digestible and web-optimized chunks.

## Workflow

1. **Edge & Blank Margin Detection**:
   - Inspect top/bottom margins and blank background boundaries before chunking.
2. **Overlap Chunking**:
   - Standard chunk height: 2,000px ~ 3,000px.
   - Overlap buffer: 200px ~ 300px between consecutive chunks to prevent cutting mid-text.
3. **Canvas Cleanup & Memory Management**:
   - Immediately dereference canvas instances after chunk extraction.
   - Always revoke object URLs (`URL.revokeObjectURL()`) when chunk URLs are regenerated or components unmount.
