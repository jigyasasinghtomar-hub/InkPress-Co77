import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateReadingStats,
  computeEditorialTrendingScore,
  extractTableOfContents,
  extractYouTubeVideoId,
  parseMarkdownBlocks,
  sanitizeUrl,
  slugify,
  validatePasswordStrength,
} from './editorial';

test('slugify normalizes titles and strips special characters', () => {
  assert.equal(slugify('The Architecture of Quiet Software!'), 'the-architecture-of-quiet-software');
  assert.equal(slugify("Writer's Craft & Form"), 'writers-craft-form');
  assert.equal(slugify('   '), 'untitled');
});

test('sanitizeUrl allows safe http/https/relative paths and blocks dangerous protocols', () => {
  assert.equal(sanitizeUrl('https://inkpress.co/essays'), 'https://inkpress.co/essays');
  assert.equal(sanitizeUrl('/blog/hello-world'), '/blog/hello-world');
  assert.equal(sanitizeUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeUrl('//evil.example/path'), null);
});

test('calculateReadingStats computes word count and minimum 1 minute read time', () => {
  const shortStats = calculateReadingStats('Hello world');
  assert.equal(shortStats.wordCount, 2);
  assert.equal(shortStats.readingTimeMinutes, 1);

  const longText = Array.from({ length: 450 }, () => 'essay').join(' ');
  const longStats = calculateReadingStats(longText);
  assert.equal(longStats.wordCount, 450);
  assert.equal(longStats.readingTimeMinutes, 3);
});

test('extractTableOfContents creates unique heading anchors and skips fenced code blocks', () => {
  const md = [
    '# Overview',
    '```md',
    '# Not a heading',
    '```',
    '## Methodology',
    '## Methodology',
  ].join('\n');

  const toc = extractTableOfContents(md);
  assert.deepEqual(toc, [
    { id: 'overview', text: 'Overview', level: 1 },
    { id: 'methodology', text: 'Methodology', level: 2 },
    { id: 'methodology-2', text: 'Methodology', level: 2 },
  ]);
});

test('parseMarkdownBlocks parses headings, quotes, tables, lists, and strips unsafe links', () => {
  const md = [
    '# Title',
    '',
    '> Thoughtful prose matters.',
    '',
    'Visit [InkPress](https://example.org) or [Bad](javascript:alert(1)).',
    '',
    '| Metric | Value |',
    '| --- | --- |',
    '| Words | 1200 |',
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'blockquote');
  assert.equal(blocks[2].type, 'paragraph');
  if (blocks[2].type === 'paragraph') {
    const linkRun = blocks[2].runs.find((r) => r.type === 'link');
    assert.ok(linkRun && linkRun.type === 'link' && linkRun.href === 'https://example.org/');
    const badTextRun = blocks[2].runs.find((r) => r.type === 'text' && r.text === 'Bad');
    assert.ok(badTextRun);
  }
  assert.equal(blocks[3].type, 'table');
});

test('extractYouTubeVideoId parses standard and short YouTube URLs', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://example.com/watch?v=123'), null);
});

test('validatePasswordStrength enforces minimum length and complexity', () => {
  assert.equal(validatePasswordStrength('short1').valid, false);
  assert.equal(validatePasswordStrength('onlyletters').valid, false);
  assert.equal(validatePasswordStrength('InkPress2026').valid, true);
});

test('computeEditorialTrendingScore favors fresher high-engagement stories', () => {
  const now = Date.now();
  const recent = computeEditorialTrendingScore({
    viewsCount: 200,
    likesCount: 25,
    commentsCount: 8,
    clapsCount: 40,
    publishedAt: new Date(now - 2 * 3600 * 1000),
    nowMs: now,
  });
  const older = computeEditorialTrendingScore({
    viewsCount: 200,
    likesCount: 25,
    commentsCount: 8,
    clapsCount: 40,
    publishedAt: new Date(now - 100 * 3600 * 1000),
    nowMs: now,
  });
  assert.ok(recent > older);
});
