import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAllowedImageContentType } from './image-fetch';

test('isAllowedImageContentType accepts raster images and rejects SVG/non-images', () => {
  for (const ct of ['image/jpeg', 'IMAGE/PNG', 'image/webp; charset=binary', 'image/gif']) {
    assert.equal(isAllowedImageContentType(ct), true, ct);
  }
  for (const ct of ['image/svg+xml', 'text/html', 'application/octet-stream', '']) {
    assert.equal(isAllowedImageContentType(ct), false, ct);
  }
});
