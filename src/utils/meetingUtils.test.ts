import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MEETING_AUDIO_BYTES,
  buildMeetingReportFilename,
  countTranscriptWords,
  formatDurationClock,
  formatMeetingReportAsMarkdown,
  formatMeetingReportAsPlainText,
  normalizeAudioMimeType,
  normalizeMeetingReportPayload,
  validateMeetingReportInput,
  validateMeetingTranscribeInput,
} from './meetingUtils';

test('normalizeAudioMimeType strips codec parameters and maps aliases cleanly', () => {
  assert.equal(normalizeAudioMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(normalizeAudioMimeType('audio/x-wav'), 'audio/wav');
  assert.equal(normalizeAudioMimeType('audio/mp3'), 'audio/mpeg');
  assert.equal(normalizeAudioMimeType('audio/x-m4a'), 'audio/mp4');
  assert.equal(normalizeAudioMimeType('', 'recording.ogg'), 'audio/ogg');
  assert.equal(normalizeAudioMimeType('application/pdf', 'doc.pdf'), null);
});

test('validateMeetingTranscribeInput enforces base64 format, allowlisted MIME, and 20MB limit', () => {
  const sampleBase64 = Buffer.from('RIFF0000WAVEfmt mock-audio-payload-bytes-12345').toString('base64');

  const ok = validateMeetingTranscribeInput({
    audioBase64: `data:audio/webm;codecs=opus;base64,${sampleBase64}`,
    mimeType: 'audio/webm;codecs=opus',
    languageHint: 'khmer',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.mimeType, 'audio/webm');
    assert.equal(ok.languageHint, 'khmer');
    assert.equal(ok.audioBase64, sampleBase64);
  }

  const badMime = validateMeetingTranscribeInput({
    audioBase64: sampleBase64,
    mimeType: 'text/html',
    fileName: 'evil.html',
  });
  assert.equal(badMime.ok, false);
  if (!badMime.ok) assert.equal(badMime.status, 400);

  const emptyAudio = validateMeetingTranscribeInput({
    audioBase64: '   ',
    mimeType: 'audio/wav',
  });
  assert.equal(emptyAudio.ok, false);

  const oversized = validateMeetingTranscribeInput({
    audioBase64: 'A'.repeat(Math.ceil((MAX_MEETING_AUDIO_BYTES * 4) / 3) + 2048),
    mimeType: 'audio/wav',
  });
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.equal(oversized.status, 413);
});

test('validateMeetingReportInput validates transcript length and defaults safe options', () => {
  const tooShort = validateMeetingReportInput({ transcript: 'hi there' });
  assert.equal(tooShort.ok, false);

  const valid = validateMeetingReportInput({
    transcript: 'Sophea: Let us review the Q4 launch timeline and assign tasks to the team.',
    language: 'bilingual',
    template: 'action-focused',
    durationSeconds: 185.7,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.language, 'bilingual');
    assert.equal(valid.template, 'action-focused');
    assert.equal(valid.durationSeconds, 186);
  }
});

test('normalizeMeetingReportPayload enforces bounds and safe defaults for action items', () => {
  const normalized = normalizeMeetingReportPayload(
    {
      title: 'Weekly Sync',
      executiveSummary: 'Team aligned on Friday launch.',
      participants: ['Sophea', 'Dara', '', 42],
      keyPoints: ['Offline playback passed QA'],
      decisions: ['Launch on Nov 15'],
      actionItems: [
        { task: 'Finish Khmer search index', owner: 'Dara', dueDate: 'Nov 13', priority: 'HIGH' },
        { task: '', owner: 'Nobody' },
        { task: 'Publish FAQ', priority: 'invalid-prio' },
      ],
      nextSteps: ['Go/no-go check on Thursday'],
    },
    {
      meetingDate: '2026-11-28',
      language: 'bilingual',
      template: 'executive',
      durationSeconds: 300,
      transcript: 'Full transcript text here.',
    },
  );

  assert.equal(normalized.title, 'Weekly Sync');
  assert.deepEqual(normalized.participants, ['Sophea', 'Dara']);
  assert.equal(normalized.actionItems.length, 2);
  assert.equal(normalized.actionItems[0].priority, 'high');
  assert.equal(normalized.actionItems[1].owner, 'Unassigned');
  assert.equal(normalized.actionItems[1].dueDate, 'TBD');
  assert.equal(normalized.actionItems[1].priority, 'medium');
});

test('formatters produce clean clock labels, word counts, filenames, Markdown, and plain text', () => {
  assert.equal(formatDurationClock(0), '00:00');
  assert.equal(formatDurationClock(125), '02:05');
  assert.equal(formatDurationClock(3665), '01:01:05');
  assert.equal(countTranscriptWords('Hello team let us begin'), 5);
  assert.equal(buildMeetingReportFilename('Q4 Launch: Sync / Final!', 'md'), 'Q4-Launch-Sync-Final.md');

  const report = {
    id: 'rep-1',
    title: 'Q4 Launch Sync',
    meetingDate: '2026-11-28',
    language: 'bilingual' as const,
    template: 'executive' as const,
    durationSeconds: 300,
    transcript: 'Sophea: Welcome everyone.',
    executiveSummary: 'Agreed on Nov 15 launch.',
    participants: ['Sophea', 'Dara'],
    keyPoints: ['QA passed'],
    decisions: ['Ship Nov 15'],
    actionItems: [
      {
        id: 'act-1',
        task: 'Complete search index',
        owner: 'Dara',
        dueDate: 'Nov 13',
        priority: 'high' as const,
        completed: false,
      },
    ],
    nextSteps: ['Meet Thursday'],
    createdAt: '2026-11-28T00:00:00.000Z',
    updatedAt: '2026-11-28T00:00:00.000Z',
  };

  const md = formatMeetingReportAsMarkdown(report);
  assert.match(md, /^# Q4 Launch Sync/m);
  assert.match(md, /## Action Items/);
  assert.match(md, /Complete search index/);

  const txt = formatMeetingReportAsPlainText(report);
  assert.match(txt, /EXECUTIVE SUMMARY/);
  assert.match(txt, /\[OPEN\] Complete search index/);
});
