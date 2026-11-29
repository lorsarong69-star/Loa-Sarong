import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  ClipboardCopy,
  Download,
  FileAudio,
  FileText,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Printer,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  GenerateMeetingReportResponse,
  MeetingLanguage,
  MeetingReport,
  MeetingReportTemplate,
  TranscribeMeetingResponse,
} from '../types/meeting';
import {
  MAX_MEETING_AUDIO_BYTES,
  MAX_MEETING_TRANSCRIPT_CHARS,
  MIN_MEETING_TRANSCRIPT_CHARS,
  SAMPLE_MEETING_TRANSCRIPTS,
  buildMeetingReportFilename,
  countTranscriptWords,
  formatDurationClock,
  formatMeetingReportAsMarkdown,
  normalizeAudioMimeType,
} from '../utils/meetingUtils';

interface MeetingReportViewProps {
  savedReports: MeetingReport[];
  onSaveReport: (report: MeetingReport) => Promise<void> | void;
  onDeleteReport: (reportId: string) => Promise<void> | void;
  onSendSummaryToVoiceStudio: (title: string, text: string) => void;
}

type RecorderStatus = 'idle' | 'recording' | 'paused' | 'recorded';
type RightPaneTab = 'report' | 'transcript';

const LANGUAGE_OPTIONS: Array<{ id: MeetingLanguage; label: string }> = [
  { id: 'bilingual', label: 'ខ្មែរ + EN' },
  { id: 'khmer', label: 'ភាសាខ្មែរ' },
  { id: 'english', label: 'English' },
];

const TEMPLATE_OPTIONS: Array<{ id: MeetingReportTemplate; label: string }> = [
  { id: 'executive', label: 'Executive' },
  { id: 'action-focused', label: 'Action Plan' },
  { id: 'detailed', label: 'Detailed' },
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio data.'));
    reader.readAsDataURL(blob);
  });
}

function selectPreferredRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function MeetingReportView({
  savedReports,
  onSaveReport,
  onDeleteReport,
  onSendSummaryToVoiceStudio,
}: MeetingReportViewProps) {
  const [activeReportId, setActiveReportId] = useState<string | null>(
    () => savedReports[0]?.id ?? null,
  );
  const [meetingTitle, setMeetingTitle] = useState<string>(
    () => savedReports[0]?.title ?? '',
  );
  const [meetingDate, setMeetingDate] = useState<string>(
    () => savedReports[0]?.meetingDate ?? new Date().toISOString().slice(0, 10),
  );
  const [language, setLanguage] = useState<MeetingLanguage>(
    () => savedReports[0]?.language ?? 'bilingual',
  );
  const [template, setTemplate] = useState<MeetingReportTemplate>(
    () => savedReports[0]?.template ?? 'executive',
  );
  const [transcript, setTranscript] = useState<string>(
    () => savedReports[0]?.transcript ?? '',
  );
  const [durationSeconds, setDurationSeconds] = useState<number>(
    () => savedReports[0]?.durationSeconds ?? 0,
  );
  const [currentReport, setCurrentReport] = useState<MeetingReport | null>(
    () => savedReports[0] ?? null,
  );
  const [rightTab, setRightTab] = useState<RightPaneTab>(
    () => (savedReports[0] ? 'report' : 'report'),
  );
  const [autoConvertAfterTranscribe, setAutoConvertAfterTranscribe] = useState<boolean>(true);

  // Recording state
  const [recorderStatus, setRecorderStatus] = useState<RecorderStatus>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedFileName, setRecordedFileName] = useState<string>('');
  const [recordedMimeType, setRecordedMimeType] = useState<string>('audio/webm');

  // Async API states
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'markdown' | 'transcript' | null>(null);

  // Refs for microphone recording & real-time level visualizer
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const levelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  const wordCount = useMemo(() => countTranscriptWords(transcript), [transcript]);

  const stopVisualizerAndStream = () => {
    if (levelRafRef.current !== null) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      analyserRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    // Reset canvas to quiet flat baseline
    const canvas = levelCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawIdleMeter(ctx, canvas.width, canvas.height);
      }
    }
  };

  useEffect(() => {
    const canvas = levelCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawIdleMeter(ctx, canvas.width, canvas.height);
      }
    }
    return () => {
      stopVisualizerAndStream();
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep currentReport in sync if active saved report updates from cloud
  useEffect(() => {
    if (!activeReportId) return;
    const match = savedReports.find((r) => r.id === activeReportId);
    if (match && !currentReport) {
      setCurrentReport(match);
    }
  }, [savedReports, activeReportId, currentReport]);

  const drawIdleMeter = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.clearRect(0, 0, w, h);
    const bars = 32;
    const gap = 3;
    const barW = Math.max(2, (w - gap * (bars - 1)) / bars);
    ctx.fillStyle = '#cbd5e1';
    for (let i = 0; i < bars; i++) {
      const barH = 4;
      const x = i * (barW + gap);
      const y = (h - barH) / 2;
      ctx.fillRect(x, y, barW, barH);
    }
  };

  const startLevelLoop = () => {
    const canvas = levelCanvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    const bars = 32;
    const gap = 3;

    const renderFrame = () => {
      if (!analyserRef.current) return;
      analyserRef.current.getByteFrequencyData(dataArray);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);
      const step = Math.max(1, Math.floor(bufferLength / bars));

      for (let i = 0; i < bars; i++) {
        const val = dataArray[i * step] ?? 0;
        const normalized = val / 255;
        const barH = Math.max(4, Math.round(normalized * (h - 8)));
        const x = i * (barW + gap);
        const y = (h - barH) / 2;
        ctx.fillStyle = normalized > 0.18 ? '#1d4ed8' : '#94a3b8';
        ctx.fillRect(x, y, barW, barH);
      }
      levelRafRef.current = requestAnimationFrame(renderFrame);
    };
    levelRafRef.current = requestAnimationFrame(renderFrame);
  };

  const clearRecordedAudio = () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
    }
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordedFileName('');
    setElapsedSeconds(0);
    setRecorderStatus('idle');
  };

  const handleStartRecording = async () => {
    setErrorMessage(null);
    setStatusNotice(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage(
        'Microphone recording is not supported in this browser. You can upload an existing meeting audio file instead.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }
      setRecordedBlob(null);
      setRecordedFileName('');
      audioChunksRef.current = [];
      setElapsedSeconds(0);

      const preferredMime = selectPreferredRecorderMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      const actualMime = recorder.mimeType || preferredMime || 'audio/webm';
      setRecordedMimeType(actualMime);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: actualMime });
        const objectUrl = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedUrl(objectUrl);
        setRecordedFileName(
          `meeting-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.webm`,
        );
        setRecorderStatus('recorded');
        stopVisualizerAndStream();
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecorderStatus('recording');

      // Setup Web Audio API analyser for smooth live audio level meter
      try {
        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioContextCtor) {
          const audioCtx = new AudioContextCtor();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          audioCtxRef.current = audioCtx;
          analyserRef.current = analyser;
          startLevelLoop();
        }
      } catch {
        // Visualizer is optional; recording continues cleanly
      }

      timerIntervalRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          setDurationSeconds(next);
          return next;
        });
      }, 1000);
    } catch (err) {
      stopVisualizerAndStream();
      const domErr = err as { name?: string };
      if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
        setErrorMessage(
          'Microphone permission was denied. Allow microphone access in your browser settings, or upload a recorded meeting audio file below.',
        );
      } else if (domErr?.name === 'NotFoundError') {
        setErrorMessage(
          'No microphone device was detected. Connect a microphone or upload an existing meeting recording below.',
        );
      } else {
        setErrorMessage(
          'Could not access the microphone. Check browser permissions or upload a recorded audio file instead.',
        );
      }
    }
  };

  const handlePauseOrResumeRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    if (recorderStatus === 'recording' && recorder.state === 'recording') {
      recorder.pause();
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      if (levelRafRef.current !== null) {
        cancelAnimationFrame(levelRafRef.current);
        levelRafRef.current = null;
      }
      setRecorderStatus('paused');
    } else if (recorderStatus === 'paused' && recorder.state === 'paused') {
      recorder.resume();
      timerIntervalRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          setDurationSeconds(next);
          return next;
        });
      }, 1000);
      startLevelLoop();
      setRecorderStatus('recording');
    }
  };

  const handleStopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && (recorder.state === 'recording' || recorder.state === 'paused')) {
      recorder.stop();
    } else {
      stopVisualizerAndStream();
      setRecorderStatus('idle');
    }
  };

  const handleUploadAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusNotice(null);

    if (file.size > MAX_MEETING_AUDIO_BYTES) {
      setErrorMessage('Audio file exceeds the 20 MB limit. Please upload a shorter recording.');
      return;
    }

    const normalizedMime = normalizeAudioMimeType(file.type, file.name);
    if (!normalizedMime) {
      setErrorMessage(
        'Unsupported audio format. Please upload WEBM, WAV, MP3, M4A, OGG, or FLAC audio.',
      );
      return;
    }

    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
    }

    const url = URL.createObjectURL(file);
    setRecordedBlob(file);
    setRecordedUrl(url);
    setRecordedFileName(file.name);
    setRecordedMimeType(normalizedMime);
    setRecorderStatus('recorded');
    if (!meetingTitle.trim()) {
      setMeetingTitle(file.name.replace(/\.[^.]+$/, ''));
    }

    // Read duration metadata from audio element
    const probe = new Audio(url);
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        const secs = Math.round(probe.duration);
        setElapsedSeconds(secs);
        setDurationSeconds(secs);
      }
    };
  };

  const handleConvertTranscriptToReport = async (
    transcriptOverride?: string,
    durationOverride?: number,
  ) => {
    const sourceTranscript = (transcriptOverride ?? transcript).trim();
    if (sourceTranscript.length < MIN_MEETING_TRANSCRIPT_CHARS) {
      setErrorMessage(
        'Record and transcribe a meeting, or enter at least 15 characters of transcript before converting to a report.',
      );
      return;
    }

    setIsConverting(true);
    setErrorMessage(null);
    setStatusNotice(null);

    try {
      const res = await fetch('/api/meeting/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: sourceTranscript,
          title: meetingTitle.trim(),
          language,
          template,
          durationSeconds: durationOverride ?? durationSeconds,
          meetingDate,
        }),
      });
      const data = (await res.json()) as GenerateMeetingReportResponse & { error?: string };
      if (!res.ok || !data.report) {
        throw new Error(data?.error || 'Could not generate the meeting report. Please try again.');
      }

      const now = new Date().toISOString();
      const reportId =
        activeReportId || `meeting-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const saved: MeetingReport = {
        id: reportId,
        ...data.report,
        createdAt: currentReport?.id === reportId ? currentReport.createdAt : now,
        updatedAt: now,
      };

      setActiveReportId(saved.id);
      setMeetingTitle(saved.title);
      setCurrentReport(saved);
      setRightTab('report');
      await onSaveReport(saved);
      setStatusNotice('Meeting report generated and saved.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to convert transcript into a meeting report.',
      );
    } finally {
      setIsConverting(false);
    }
  };

  const handleTranscribeRecording = async () => {
    if (!recordedBlob) {
      setErrorMessage('Please record a meeting or upload an audio file first.');
      return;
    }

    setIsTranscribing(true);
    setErrorMessage(null);
    setStatusNotice(null);

    try {
      const audioBase64 = await blobToBase64(recordedBlob);
      const res = await fetch('/api/meeting/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: recordedMimeType || recordedBlob.type,
          fileName: recordedFileName,
          languageHint: language,
        }),
      });
      const data = (await res.json()) as TranscribeMeetingResponse & { error?: string };
      if (!res.ok || !data.transcript) {
        throw new Error(data?.error || 'Audio transcription failed. Please try again.');
      }

      const nextTranscript = transcript.trim()
        ? `${transcript.trim()}\n\n${data.transcript.trim()}`
        : data.transcript.trim();
      setTranscript(nextTranscript);

      if (autoConvertAfterTranscribe) {
        setStatusNotice('Audio transcribed. Converting transcript into a structured report...');
        setIsTranscribing(false);
        await handleConvertTranscriptToReport(nextTranscript, durationSeconds);
        return;
      }

      setRightTab('transcript');
      setStatusNotice(`Audio transcribed (${data.wordCount} words). Click Convert to Report when ready.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not transcribe this meeting recording.',
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleToggleActionItem = async (actionId: string) => {
    if (!currentReport) return;
    const updated: MeetingReport = {
      ...currentReport,
      actionItems: currentReport.actionItems.map((item) =>
        item.id === actionId ? { ...item, completed: !item.completed } : item,
      ),
      updatedAt: new Date().toISOString(),
    };
    setCurrentReport(updated);
    await onSaveReport(updated);
  };

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_MEETING_TRANSCRIPTS.find((s) => s.id === sampleId);
    if (!sample) return;
    setActiveReportId(null);
    setCurrentReport(null);
    setMeetingTitle(sample.title);
    setMeetingDate(new Date().toISOString().slice(0, 10));
    setLanguage(sample.language);
    setDurationSeconds(sample.durationSeconds);
    setTranscript(sample.transcript);
    setRightTab('transcript');
    setErrorMessage(null);
    setStatusNotice('Sample meeting transcript loaded. Click Convert to Report to generate structured minutes.');
  };

  const handleLoadSavedReport = (report: MeetingReport) => {
    setActiveReportId(report.id);
    setCurrentReport(report);
    setMeetingTitle(report.title);
    setMeetingDate(report.meetingDate);
    setLanguage(report.language);
    setTemplate(report.template);
    setDurationSeconds(report.durationSeconds);
    setTranscript(report.transcript);
    setRightTab('report');
    setErrorMessage(null);
    setStatusNotice(null);
  };

  const handleStartNewMeeting = () => {
    clearRecordedAudio();
    setActiveReportId(null);
    setCurrentReport(null);
    setMeetingTitle('');
    setMeetingDate(new Date().toISOString().slice(0, 10));
    setDurationSeconds(0);
    setTranscript('');
    setRightTab('report');
    setErrorMessage(null);
    setStatusNotice(null);
  };

  const handleCopyMarkdown = async () => {
    if (!currentReport) return;
    try {
      await navigator.clipboard.writeText(formatMeetingReportAsMarkdown(currentReport));
      setCopiedKey('markdown');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setErrorMessage('Could not copy report to clipboard.');
    }
  };

  const handleCopyTranscript = async () => {
    if (!transcript.trim()) return;
    try {
      await navigator.clipboard.writeText(transcript.trim());
      setCopiedKey('transcript');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setErrorMessage('Could not copy transcript to clipboard.');
    }
  };

  const handleDownloadMarkdown = () => {
    if (!currentReport) return;
    const md = formatMeetingReportAsMarkdown(currentReport);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = buildMeetingReportFilename(currentReport.title, 'md');
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrintReport = () => {
    if (!currentReport) return;
    window.print();
  };

  const completedTasksCount = currentReport
    ? currentReport.actionItems.filter((item) => item.completed).length
    : 0;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <input
        ref={audioFileInputRef}
        type="file"
        accept="audio/*,.webm,.wav,.mp3,.m4a,.ogg,.flac"
        onChange={handleUploadAudioFile}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Contextual Page Header */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <label htmlFor="meeting-title-input" className="sr-only">
              Meeting title
            </label>
            <input
              id="meeting-title-input"
              type="text"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Untitled Meeting Report"
              maxLength={160}
              className="w-full max-w-xl bg-transparent text-xl sm:text-2xl font-bold tracking-tight text-slate-900 placeholder:text-slate-400 border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded-lg px-2 py-1 -ml-2 transition-colors focus:outline-none"
            />
          </div>
          <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{meetingDate}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatDurationClock(durationSeconds)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{wordCount.toLocaleString()} words</span>
            {currentReport && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-medium">Report ready</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleStartNewMeeting}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Meeting</span>
          </button>

          <button
            type="button"
            onClick={() => void handleConvertTranscriptToReport()}
            disabled={
              isConverting ||
              isTranscribing ||
              transcript.trim().length < MIN_MEETING_TRANSCRIPT_CHARS
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {isConverting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{isConverting ? 'Converting...' : 'Convert to Report'}</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banners */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-xs sm:text-sm text-red-800"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error"
            className="p-1 text-red-700 hover:text-red-900 rounded-md shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {statusNotice && !errorMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 px-4 py-2.5 bg-blue-50/70 border border-blue-200/80 rounded-xl text-xs text-blue-900"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss notice"
            className="p-1 text-blue-700 hover:text-blue-900 rounded-md shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Two-Column Studio Grid */}
      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Left Rail: Recorder, Report Settings, Saved Reports */}
        <div className="print:hidden w-full xl:w-[388px] xl:shrink-0 space-y-4">
          {/* Card 1: Microphone Recorder & Audio Upload */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">Record Meeting Audio</h2>
              </div>
              <span
                className={`text-xs font-medium ${
                  recorderStatus === 'recording'
                    ? 'text-red-600'
                    : recorderStatus === 'paused'
                      ? 'text-amber-600'
                      : recorderStatus === 'recorded'
                        ? 'text-emerald-700'
                        : 'text-slate-400'
                }`}
              >
                {recorderStatus === 'recording'
                  ? 'Recording live'
                  : recorderStatus === 'paused'
                    ? 'Paused'
                    : recorderStatus === 'recorded'
                      ? 'Audio ready'
                      : 'Ready'}
              </span>
            </div>

            {/* Live Level Meter & Elapsed Clock */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-3 flex items-center justify-between gap-3">
              <div className="shrink-0">
                <div
                  data-testid="meeting-timer"
                  className="text-2xl font-bold font-mono tabular-nums text-slate-900 leading-none"
                >
                  {formatDurationClock(elapsedSeconds)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {recorderStatus === 'recording'
                    ? 'Microphone active'
                    : recordedFileName
                      ? recordedFileName.slice(0, 22)
                      : 'Khmer & English'}
                </div>
              </div>
              <canvas
                ref={levelCanvasRef}
                width={180}
                height={38}
                aria-label="Microphone audio level meter"
                className="w-[180px] h-[38px] shrink-0"
              />
            </div>

            {/* Recorder Controls */}
            {recorderStatus === 'idle' && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Start Recording</span>
                </button>
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Upload Audio</span>
                </button>
              </div>
            )}

            {(recorderStatus === 'recording' || recorderStatus === 'paused') && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handlePauseOrResumeRecording}
                  className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  {recorderStatus === 'recording' ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Resume</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Stop Recording</span>
                </button>
              </div>
            )}

            {recorderStatus === 'recorded' && recordedUrl && (
              <div className="space-y-3">
                <audio
                  controls
                  src={recordedUrl}
                  aria-label="Recorded meeting audio preview"
                  className="w-full h-9"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTranscribeRecording()}
                    disabled={isTranscribing || isConverting}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {isTranscribing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileAudio className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isTranscribing ? 'Transcribing audio...' : 'Transcribe Audio'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={clearRecordedAudio}
                    disabled={isTranscribing}
                    aria-label="Discard recorded audio"
                    title="Discard recording"
                    className="w-10 h-10 inline-flex items-center justify-center text-slate-500 hover:text-red-600 bg-white hover:bg-red-50 border border-slate-200 rounded-lg transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoConvertAfterTranscribe}
                onChange={(e) => setAutoConvertAfterTranscribe(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Auto-convert transcript into a structured report</span>
            </label>
          </section>

          {/* Card 2: Report Configuration & Sample Loader */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Report Settings</h2>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-600">Report Language</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {LANGUAGE_OPTIONS.map((opt) => {
                  const active = language === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLanguage(opt.id)}
                      className={`py-1.5 px-2 text-xs rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 font-medium'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-600">Report Format</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {TEMPLATE_OPTIONS.map((opt) => {
                  const active = template === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTemplate(opt.id)}
                      className={`py-1.5 px-2 text-xs rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 font-medium'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <span className="block text-xs font-medium text-slate-600">
                Try a sample meeting transcript
              </span>
              <div className="grid grid-cols-1 gap-1.5">
                {SAMPLE_MEETING_TRANSCRIPTS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleLoadSample(sample.id)}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{sample.title}</span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {formatDurationClock(sample.durationSeconds)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Card 3: Saved Meeting Reports */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Saved Reports</h2>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {savedReports.length}
              </span>
            </div>

            {savedReports.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                Converted meeting reports appear here automatically and sync across sessions.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto -mx-1 px-1">
                {savedReports.map((report) => {
                  const isActive = report.id === activeReportId;
                  const doneCount = report.actionItems.filter((a) => a.completed).length;
                  return (
                    <li
                      key={report.id}
                      className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadSavedReport(report)}
                        className={`flex-1 min-w-0 text-left px-2.5 py-1.5 rounded-lg transition-colors ${
                          isActive
                            ? 'bg-blue-50 text-blue-900'
                            : 'hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{report.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 font-mono tabular-nums">
                          <span>{report.meetingDate}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {doneCount}/{report.actionItems.length} tasks
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeReportId === report.id) {
                            handleStartNewMeeting();
                          }
                          void onDeleteReport(report.id);
                        }}
                        aria-label={`Delete report ${report.title}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right Stage: Structured Meeting Report & Transcript Editor */}
        <section className="flex-1 min-w-0 w-full bg-white border border-slate-200 print:border-0 rounded-xl overflow-hidden">
          {/* Workspace Tab & Export Bar */}
          <div className="print:hidden px-4 sm:px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="Meeting workspace view" className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'report'}
                onClick={() => setRightTab('report')}
                className={`px-3 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap ${
                  rightTab === 'report'
                    ? 'bg-white text-slate-900 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                Meeting Report
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'transcript'}
                onClick={() => setRightTab('transcript')}
                className={`px-3 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                  rightTab === 'transcript'
                    ? 'bg-white text-slate-900 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                <span>Transcript</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  {wordCount}
                </span>
              </button>
            </div>

            {rightTab === 'report' && currentReport && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyMarkdown()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  {copiedKey === 'markdown' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'markdown' ? 'Copied' : 'Copy Markdown'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Download .md</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintReport}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSendSummaryToVoiceStudio(
                      `${currentReport.title} — Briefing`,
                      [
                        currentReport.title,
                        currentReport.executiveSummary,
                        ...currentReport.decisions,
                      ]
                        .filter(Boolean)
                        .join('\n\n'),
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 bg-blue-50/70 hover:bg-blue-100/70 border border-blue-200/80 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Narrate Briefing</span>
                </button>
              </div>
            )}

            {rightTab === 'transcript' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyTranscript()}
                  disabled={!transcript.trim()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                >
                  {copiedKey === 'transcript' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'transcript' ? 'Copied' : 'Copy Text'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTranscript('')}
                  disabled={!transcript.trim()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 bg-white hover:bg-red-50 border border-slate-200 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                >
                  <span>Clear</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Pane Content */}
          {rightTab === 'report' ? (
            currentReport ? (
              <article className="p-5 sm:p-7 space-y-6">
                {/* Report Title & Meta Summary */}
                <header className="pb-5 border-b border-slate-200 space-y-2">
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                    {currentReport.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>Date: {currentReport.meetingDate}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Duration: {formatDurationClock(currentReport.durationSeconds)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">Format: {currentReport.template}</span>
                  </div>
                  {currentReport.participants.length > 0 && (
                    <div className="pt-1 text-xs text-slate-600">
                      <span className="font-semibold text-slate-700">Participants: </span>
                      <span>{currentReport.participants.join(', ')}</span>
                    </div>
                  )}
                </header>

                {/* Executive Summary */}
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Executive Summary
                  </h4>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {currentReport.executiveSummary}
                  </p>
                </section>

                {/* Key Discussion Points */}
                {currentReport.keyPoints.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Key Discussion Points
                    </h4>
                    <ul className="space-y-2 text-sm text-slate-700 leading-relaxed">
                      {currentReport.keyPoints.map((point, index) => (
                        <li key={index} className="flex items-start gap-2.5">
                          <span className="text-xs font-mono tabular-nums text-slate-400 mt-0.5 shrink-0">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Decisions Made */}
                {currentReport.decisions.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Decisions Made
                    </h4>
                    <ul className="space-y-2">
                      {currentReport.decisions.map((decision, index) => (
                        <li
                          key={index}
                          className="border-l-2 border-blue-700 bg-slate-50/80 pl-3.5 pr-3 py-2 text-sm text-slate-800 rounded-r-md"
                        >
                          {decision}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Action Items Table */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <CheckSquare className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      <span>Action Items</span>
                    </h4>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {completedTasksCount} of {currentReport.actionItems.length} completed
                    </span>
                  </div>

                  {currentReport.actionItems.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No explicit action items were identified in this meeting.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 pl-3 pr-2 w-9">
                              <span className="sr-only">Done</span>
                            </th>
                            <th className="py-2.5 px-2">Task</th>
                            <th className="py-2.5 px-2 whitespace-nowrap">Owner</th>
                            <th className="py-2.5 px-2 whitespace-nowrap">Due</th>
                            <th className="py-2.5 pl-2 pr-3 whitespace-nowrap text-right">
                              Priority
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                          {currentReport.actionItems.map((item) => (
                            <tr
                              key={item.id}
                              className={item.completed ? 'bg-slate-50/60 text-slate-400' : 'text-slate-800'}
                            >
                              <td className="py-2.5 pl-3 pr-2 align-top">
                                <input
                                  type="checkbox"
                                  checked={item.completed}
                                  onChange={() => void handleToggleActionItem(item.id)}
                                  aria-label={`Mark action item complete: ${item.task}`}
                                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
                                />
                              </td>
                              <td
                                className={`py-2.5 px-2 align-top leading-snug ${
                                  item.completed ? 'line-through text-slate-400' : 'text-slate-800'
                                }`}
                              >
                                {item.task}
                              </td>
                              <td className="py-2.5 px-2 align-top text-xs font-medium text-slate-700 whitespace-nowrap">
                                {item.owner}
                              </td>
                              <td className="py-2.5 px-2 align-top text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                {item.dueDate}
                              </td>
                              <td className="py-2.5 pl-2 pr-3 align-top text-right whitespace-nowrap">
                                <span
                                  className={`text-[11px] font-semibold uppercase tracking-wide ${
                                    item.priority === 'high'
                                      ? 'text-red-700'
                                      : item.priority === 'medium'
                                        ? 'text-amber-700'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {item.priority}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* Next Steps */}
                {currentReport.nextSteps.length > 0 && (
                  <section className="space-y-2.5 pt-2 border-t border-slate-100">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Next Steps
                    </h4>
                    <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                      {currentReport.nextSteps.map((step, index) => (
                        <li key={index}>{step}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </article>
            ) : (
              <div className="px-6 py-14 text-center max-w-lg mx-auto space-y-5">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
                  <FileText className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-semibold text-slate-900">
                    Record a meeting to generate a structured report
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    Capture live audio with your microphone or upload an existing recording. Samleng
                    transcribes Khmer and English speech, then builds an executive summary, key
                    decisions, and trackable action items.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 text-left">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                    <div className="text-[11px] font-mono text-slate-400">01</div>
                    <div className="text-xs font-semibold text-slate-800 mt-1">Record Audio</div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Live mic capture or file upload
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                    <div className="text-[11px] font-mono text-slate-400">02</div>
                    <div className="text-xs font-semibold text-slate-800 mt-1">Transcribe</div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Accurate Khmer & English text
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                    <div className="text-[11px] font-mono text-slate-400">03</div>
                    <div className="text-xs font-semibold text-slate-800 mt-1">Export Report</div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Decisions, owners & Markdown
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => handleLoadSample(SAMPLE_MEETING_TRANSCRIPTS[0].id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
                  >
                    <span>Load Sample Meeting</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('transcript')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
                  >
                    <span>Paste Transcript Manually</span>
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <label htmlFor="meeting-transcript-editor" className="font-medium text-slate-700">
                  Meeting Transcript (Khmer & English)
                </label>
                <span className="font-mono tabular-nums">
                  {transcript.length.toLocaleString()} / {MAX_MEETING_TRANSCRIPT_CHARS.toLocaleString()}{' '}
                  chars
                </span>
              </div>
              <textarea
                id="meeting-transcript-editor"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value.slice(0, MAX_MEETING_TRANSCRIPT_CHARS))}
                rows={16}
                placeholder="Start recording your meeting on the left and click Transcribe Audio, or paste/edit your meeting transcript here..."
                className="w-full min-h-[360px] p-3.5 text-sm leading-relaxed text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none resize-y"
              />
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-500">
                  Edit speaker names or fix terms, then click Convert to Report above.
                </span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
