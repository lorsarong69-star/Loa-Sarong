import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRobotsTxt, buildSitemapXml } from './seoUtils';

test('buildRobotsTxt allows root indexing, blocks /api/, and references sitemap URL', () => {
  const txt = buildRobotsTxt('https://samlengstudio.com/');
  assert.match(txt, /User-agent: \*/);
  assert.match(txt, /Allow: \//);
  assert.match(txt, /Disallow: \/api\//);
  assert.match(txt, /Sitemap: https:\/\/samlengstudio\.com\/sitemap\.xml/);
});

test('buildSitemapXml renders valid XML urlset with normalized base URL and date', () => {
  const xml = buildSitemapXml('https://samlengstudio.com///', '2026-11-30T10:00:00.000Z');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<loc>https:\/\/samlengstudio\.com\/<\/loc>/);
  assert.match(xml, /<lastmod>2026-11-30<\/lastmod>/);
  assert.match(xml, /<priority>1\.0<\/priority>/);
});

test('SEO builders fall back safely when given non-http URLs', () => {
  const xml = buildSitemapXml('javascript:alert(1)', '2026-11-30');
  assert.match(xml, /<loc>https:\/\/samlengstudio\.app\/<\/loc>/);
});
