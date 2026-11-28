import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as cheerio from 'cheerio';
import { cleanHtmlToText } from './html-text';

const load = (html: string) => cheerio.load(html);

test('strips noise elements (nav/header/footer/ads/scripts) but keeps real content', () => {
  const { text } = cleanHtmlToText(
    load(`
      <body>
        <nav>메뉴 링크</nav>
        <header class="header">사이트 헤더</header>
        <script>console.log('x')</script>
        <div class="ad">광고 배너</div>
        <main><p>진짜 상품 설명입니다</p></main>
        <footer>사이트 푸터</footer>
      </body>
    `),
  );
  assert.ok(text.includes('진짜 상품 설명입니다'));
  assert.ok(!text.includes('메뉴 링크'));
  assert.ok(!text.includes('사이트 헤더'));
  assert.ok(!text.includes('광고 배너'));
  assert.ok(!text.includes('사이트 푸터'));
  assert.ok(!text.includes("console.log"));
});

test('converts <br>/<hr> into line breaks instead of merging text together', () => {
  const { text } = cleanHtmlToText(load('<body><p>첫줄<br>둘째줄</p></body>'));
  const lines = text.split('\n');
  assert.ok(lines.includes('첫줄'));
  assert.ok(lines.includes('둘째줄'));
});

test('collapses internal whitespace/newlines within a line and trims', () => {
  const { text } = cleanHtmlToText(
    load('<body><p>여러   공백    포함된   문장</p></body>'),
  );
  assert.ok(text.includes('여러 공백 포함된 문장'));
});

test('drops lines that collapse to 1 char or less (noise bullets/whitespace)', () => {
  const { text } = cleanHtmlToText(
    load('<body><p>-</p><p>.</p><p>실제 문장입니다</p></body>'),
  );
  const lines = text.split('\n');
  assert.ok(!lines.includes('-'));
  assert.ok(!lines.includes('.'));
  assert.ok(lines.includes('실제 문장입니다'));
});

test('truncates extracted text to 35000 chars', () => {
  const longParagraph = '가'.repeat(40000);
  const { text } = cleanHtmlToText(load(`<body><p>${longParagraph}</p></body>`));
  assert.equal(text.length, 35000);
});

test('cleanHtml returns the body\'s inner HTML (noise already stripped) rather than the raw input', () => {
  const { cleanHtml } = cleanHtmlToText(
    load('<body><nav>메뉴</nav><p>본문</p></body>'),
  );
  assert.ok(cleanHtml.includes('본문'));
  assert.ok(!cleanHtml.includes('메뉴'));
});
