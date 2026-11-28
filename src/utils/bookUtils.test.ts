import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCharacterConsistencyBrief,
  buildPdfFilename,
  computeBookContentSignature,
  computeIllustrationDrawRect,
  createBlankPage,
  getBookReviewSummary,
  getIllustrationViewBox,
  getTrimDimensionsMm,
  hasUnsavedBookChanges,
  normalizeIllustrationTransform,
  prepareProjectForFirestoreSync,
  reorderBookPages,
  sanitizeIllustrationSvg,
  svgToDataUrl,
  wrapStoryTextLines,
} from './bookUtils';
import { createStarterBookProject } from '../data/bookTemplates';

test('sanitizeIllustrationSvg preserves colorful storybook SVG and strips scripts, handlers, and embedded text', () => {
  const dirty =
    '```svg\n<svg viewBox="0 0 800 600" onload="alert(1)"><script>evil()</script><rect width="800" height="600" fill="#7DD3FC" onclick="hack()"/><circle cx="400" cy="300" r="80" fill="#FBBF24"/><text x="10" y="20">Misspelled Title</text><tspan>Extra</tspan><foreignObject><div>bad</div></foreignObject></svg>\n```';
  const cleaned = sanitizeIllustrationSvg(dirty);
  assert.ok(cleaned);
  assert.match(cleaned, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.doesNotMatch(cleaned, /<script/i);
  assert.doesNotMatch(cleaned, /onload/i);
  assert.doesNotMatch(cleaned, /onclick/i);
  assert.doesNotMatch(cleaned, /foreignObject/i);
  assert.doesNotMatch(cleaned, /<text/i);
  assert.doesNotMatch(cleaned, /<tspan/i);
  assert.match(cleaned, /<circle/);

  assert.equal(sanitizeIllustrationSvg('<div>Not an SVG</div>'), null);
  assert.equal(sanitizeIllustrationSvg('<svg></svg>'), null);
});

test('svgToDataUrl encodes Unicode Khmer or standard SVG into valid data URL', () => {
  const dataUrl = svgToDataUrl('<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#2563EB"/></svg>');
  assert.ok(dataUrl.startsWith('data:image/svg+xml;base64,'));
  assert.ok(dataUrl.length > 40);
});

test('reorderBookPages moves pages accurately without mutating source array', () => {
  const original = ['cover', 'p1', 'p2', 'p3'];
  const movedForward = reorderBookPages(original, 1, 3);
  assert.deepEqual(movedForward, ['cover', 'p2', 'p3', 'p1']);
  assert.deepEqual(original, ['cover', 'p1', 'p2', 'p3']);

  const movedBack = reorderBookPages(original, 3, 1);
  assert.deepEqual(movedBack, ['cover', 'p3', 'p1', 'p2']);

  // Out-of-bounds indices return unchanged copy
  assert.deepEqual(reorderBookPages(original, -1, 2), original);
  assert.deepEqual(reorderBookPages(original, 1, 99), original);
});

test('buildCharacterConsistencyBrief includes featured characters with outfits and color palettes', () => {
  const starter = createStarterBookProject();
  const briefAll = buildCharacterConsistencyBrief(starter.characters);
  assert.match(briefAll, /Sokha/);
  assert.match(briefAll, /#2563EB/);
  assert.match(briefAll, /Golden Rabbit/);

  const briefSokhaOnly = buildCharacterConsistencyBrief(starter.characters, ['char-sokha']);
  assert.match(briefSokhaOnly, /Sokha/);
  assert.doesNotMatch(briefSokhaOnly, /Golden Rabbit/);
});

test('wrapStoryTextLines wraps both English sentences and continuous Khmer paragraphs cleanly', () => {
  const measure = (s: string) => s.length * 10;
  const enLines = wrapStoryTextLines('The golden rabbit hopped happily across the sunny meadow.', 200, measure);
  assert.ok(enLines.length >= 3);
  for (const line of enLines) {
    assert.ok(measure(line) <= 200);
  }

  const khmerText = 'សួស្តីកុមារតូចៗទាំងអស់គ្នាថ្ងៃនេះយើងនឹងអានរឿងនិទានដ៏សប្បាយរីករាយមួយ។';
  const khLines = wrapStoryTextLines(khmerText, 180, measure);
  assert.ok(khLines.length >= 3);
  for (const line of khLines) {
    assert.ok(measure(line) <= 180);
  }
});

test('buildPdfFilename, getTrimDimensionsMm, and createBlankPage produce valid book metadata', () => {
  assert.equal(buildPdfFilename('Sokha & The Golden Rabbit!', 'digital'), 'sokha-the-golden-rabbit-digital.pdf');
  assert.equal(buildPdfFilename('សុខា និងទន្សាយមាស', 'print'), 'samleng-kids-book-print-ready.pdf');

  const sq = getTrimDimensionsMm('square-8.5');
  assert.equal(sq.aspectRatio, 1);
  const a4 = getTrimDimensionsMm('a4-landscape');
  assert.equal(a4.orientation, 'landscape');
  assert.ok(a4.widthMm > a4.heightMm);

  const page = createBlankPage(5, 'bilingual', 'image-right');
  assert.equal(page.layout, 'image-right');
  assert.match(page.title, /5/);
  assert.ok(page.secondaryText.length > 0);
});

test('prepareProjectForFirestoreSync enforces safe payload bounds while preserving high-res URLs, framing, and review status', () => {
  const starter = createStarterBookProject();
  const oversized = {
    ...starter,
    pages: starter.pages.map((p, idx) =>
      idx === 0
        ? {
            ...p,
            illustrationDataUrl: `data:image/png;base64,${'A'.repeat(200_000)}`,
            illustrationTransform: { zoom: 1.6, offsetX: 30, offsetY: 70, fit: 'cover' as const, frameScale: 0.9 },
            illustrationReviewStatus: 'needs-revision' as const,
          }
        : p,
    ),
  };

  const prepared = prepareProjectForFirestoreSync(oversized);
  assert.equal(prepared.pages.length, starter.pages.length);
  // Oversized 200KB data URL is omitted from Firestore copy while compact asset URLs remain
  assert.equal(prepared.pages[0].illustrationDataUrl, '');
  assert.ok(prepared.pages[1].illustrationDataUrl.startsWith('/illustrations/'));
  assert.equal(prepared.pages[0].illustrationTransform?.zoom, 1.6);
  assert.equal(prepared.pages[0].illustrationReviewStatus, 'needs-revision');
  assert.equal(prepared.characters.length, 2);
});

test('computeBookContentSignature detects text/illustration/transform edits while ignoring timestamp-only updates', () => {
  const starter = createStarterBookProject();
  const baseSig = computeBookContentSignature(starter);

  // Server timestamp echo from Firestore onSnapshot must NOT look like unsaved changes
  const withNewTimestamp = {
    ...starter,
    updatedAt: '2030-01-01T00:00:00.000Z',
    createdAt: '2025-01-01T00:00:00.000Z',
  };
  assert.equal(computeBookContentSignature(withNewTimestamp), baseSig);
  assert.equal(hasUnsavedBookChanges(withNewTimestamp, baseSig), false);

  // Text edit changes signature
  const withTextEdit = {
    ...starter,
    pages: starter.pages.map((p, idx) => (idx === 0 ? { ...p, text: 'Updated Khmer story text' } : p)),
  };
  assert.equal(hasUnsavedBookChanges(withTextEdit, baseSig), true);

  // Illustration removal or framing change changes signature
  const withArtRemoved = {
    ...starter,
    pages: starter.pages.map((p, idx) =>
      idx === 0 ? { ...p, illustrationDataUrl: '', illustrationSource: 'none' as const } : p,
    ),
  };
  assert.equal(hasUnsavedBookChanges(withArtRemoved, baseSig), true);

  const withZoomChange = {
    ...starter,
    pages: starter.pages.map((p, idx) =>
      idx === 0
        ? { ...p, illustrationTransform: { zoom: 1.5, offsetX: 50, offsetY: 50, fit: 'cover' as const, frameScale: 1 } }
        : p,
    ),
  };
  assert.equal(hasUnsavedBookChanges(withZoomChange, baseSig), true);
});

test('normalizeIllustrationTransform clamps bounds and computeIllustrationDrawRect aligns cover/contain/zoom math', () => {
  const clamped = normalizeIllustrationTransform({
    zoom: 9,
    offsetX: -20,
    offsetY: 140,
    fit: 'contain',
    frameScale: 0.2,
  });
  assert.equal(clamped.zoom, 2.5);
  assert.equal(clamped.offsetX, 0);
  assert.equal(clamped.offsetY, 100);
  assert.equal(clamped.fit, 'contain');
  assert.equal(clamped.frameScale, 0.65);

  // Square image into 2:1 box with cover + 1x zoom fills width and crops height
  const coverRect = computeIllustrationDrawRect(1000, 1000, 0, 0, 400, 200, {
    zoom: 1,
    offsetX: 50,
    offsetY: 50,
    fit: 'cover',
    frameScale: 1,
  });
  assert.equal(coverRect.drawW, 400);
  assert.equal(coverRect.drawH, 400);
  assert.equal(coverRect.drawX, 0);
  assert.equal(coverRect.drawY, -100);

  // Contain mode fits completely inside 400x200 box centered at x=100
  const containRect = computeIllustrationDrawRect(1000, 1000, 0, 0, 400, 200, {
    zoom: 1,
    offsetX: 50,
    offsetY: 50,
    fit: 'contain',
    frameScale: 1,
  });
  assert.equal(containRect.drawW, 200);
  assert.equal(containRect.drawH, 200);
  assert.equal(containRect.drawX, 100);
  assert.equal(containRect.drawY, 0);
});

test('getIllustrationViewBox and getBookReviewSummary compute layout dimensions and publishing readiness', () => {
  const coverBox = getIllustrationViewBox('cover', 'square-8.5');
  assert.equal(coverBox.width, 1200);
  assert.equal(coverBox.height, 1000);

  const sideBox = getIllustrationViewBox('image-left', 'square-8.5');
  assert.ok(sideBox.height > sideBox.width);

  const starter = createStarterBookProject();
  const ready = getBookReviewSummary(starter.pages);
  assert.equal(ready.totalIllustrated, 4);
  assert.equal(ready.approvedCount, 4);
  assert.equal(ready.isReadyToPublish, true);

  const modifiedPages = starter.pages.map((p, idx) =>
    idx === 1 ? { ...p, illustrationReviewStatus: 'needs-revision' as const } : p,
  );
  const needsWork = getBookReviewSummary(modifiedPages);
  assert.equal(needsWork.approvedCount, 3);
  assert.equal(needsWork.needsRevisionCount, 1);
  assert.equal(needsWork.isReadyToPublish, false);
});

