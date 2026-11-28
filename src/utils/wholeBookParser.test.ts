import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TARGET_CHAPTER_CHARS,
  buildUploadedWholeBook,
  detectBookFileFormat,
  splitWholeBookIntoChapters,
  stripHtmlToCleanText,
  validateBookMagicBytes,
} from './wholeBookParser';

test('detectBookFileFormat recognizes pdf, docx, epub, txt, md and rejects unsupported extensions', () => {
  assert.equal(detectBookFileFormat('my-novel.PDF'), 'pdf');
  assert.equal(detectBookFileFormat('khmer-book.docx'), 'docx');
  assert.equal(detectBookFileFormat('folktales.epub'), 'epub');
  assert.equal(detectBookFileFormat('notes.txt'), 'txt');
  assert.equal(detectBookFileFormat('draft.md'), 'md');
  assert.equal(detectBookFileFormat('malware.exe'), null);
  assert.equal(detectBookFileFormat('no-extension'), null);
});

test('validateBookMagicBytes verifies PDF/ZIP signatures and blocks binary spoofing', () => {
  const validPdf = new TextEncoder().encode('%PDF-1.7\n1 0 obj');
  const fakePdf = new TextEncoder().encode('<html>not a pdf</html>');
  assert.equal(validateBookMagicBytes('pdf', validPdf).ok, true);
  assert.equal(validateBookMagicBytes('pdf', fakePdf).ok, false);

  const validZip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
  const fakeDocx = new TextEncoder().encode('plain text pretending to be docx');
  assert.equal(validateBookMagicBytes('docx', validZip).ok, true);
  assert.equal(validateBookMagicBytes('epub', validZip).ok, true);
  assert.equal(validateBookMagicBytes('docx', fakeDocx).ok, false);

  const validTxt = new TextEncoder().encode('សួស្តី! Hello Mekong.');
  const binaryTxt = new Uint8Array([0x41, 0x00, 0x42, 0x00]);
  assert.equal(validateBookMagicBytes('txt', validTxt).ok, true);
  assert.equal(validateBookMagicBytes('txt', binaryTxt).ok, false);
});

test('stripHtmlToCleanText removes scripts/styles and preserves paragraphs and Khmer text', () => {
  const html = `<html><head><title>Ignored</title><style>body{color:red}</style></head>
    <body><h1>ជំពូកទី ១៖ មាត់ទន្លេ</h1>
    <script>alert("xss")</script>
    <p>Sokha &amp; the rabbit walked home.</p>
    <p>Kindness&nbsp;shines &mdash; always.</p></body></html>`;

  const clean = stripHtmlToCleanText(html);
  assert.ok(!clean.includes('alert'));
  assert.ok(!clean.includes('color:red'));
  assert.match(clean, /ជំពូកទី ១៖ មាត់ទន្លេ/);
  assert.match(clean, /Sokha & the rabbit walked home\./);
  assert.match(clean, /Kindness shines — always\./);
});

test('splitWholeBookIntoChapters detects English and Khmer headings and auto-splits oversized chapters', () => {
  const longPara = 'The golden lotus lantern glowed softly above the Mekong river as boats drifted past. '.repeat(
    65,
  );
  const manuscript = `Chapter 1: Morning on the River
${longPara}

ជំពូកទី ២៖ ពន្លឺផ្កាឈូក
សុខា និងទន្សាយមាសបានដើរតាមមាត់ទន្លេ ហើយរៀនអំពីការចែករំលែក។`;

  const chapters = splitWholeBookIntoChapters(manuscript, 'Mekong Tales', TARGET_CHAPTER_CHARS);
  assert.ok(chapters.length >= 3, 'Oversized Chapter 1 should split into Part 1 & Part 2 plus Chapter 2');
  assert.match(chapters[0].title, /Chapter 1: Morning on the River \(Part 1\)/);
  assert.match(chapters[1].title, /Chapter 1: Morning on the River \(Part 2\)/);
  assert.match(chapters[chapters.length - 1].title, /ជំពូកទី ២/);
  for (const ch of chapters) {
    assert.ok(ch.scriptText.length <= 4500, `Chapter ${ch.title} exceeded safe TTS budget`);
    assert.ok(ch.estimatedDurationSeconds > 0);
  }
});

test('buildUploadedWholeBook chunks headingless books and summarizes book totals cleanly', () => {
  const para = 'A gentle breeze moved across the emerald rice fields of Battambang at sunrise. '.repeat(20);
  const fullText = [para, para, para, para, para].join('\n\n');

  const book = buildUploadedWholeBook({
    fileName: 'battambang_stories.pdf',
    fileFormat: 'pdf',
    rawText: fullText,
  });

  assert.equal(book.title, 'battambang stories');
  assert.equal(book.fileFormat, 'pdf');
  assert.ok(book.chapters.length >= 2);
  assert.ok(book.totalWords > 200);
  assert.ok(book.totalEstimatedSeconds > 60);
  assert.equal(book.truncated, false);
});
