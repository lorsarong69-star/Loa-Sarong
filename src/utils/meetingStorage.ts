import type { MeetingReport } from '../types/meeting';

const STORAGE_KEY = 'samleng_studio_meeting_reports_v1';
const MAX_SAVED_REPORTS = 40;

export function loadSavedMeetingReports(): MeetingReport[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is MeetingReport =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          typeof item.executiveSummary === 'string',
      )
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  } catch {
    return [];
  }
}

export function saveMeetingReportToStorage(report: MeetingReport): void {
  try {
    const existing = loadSavedMeetingReports().filter((r) => r.id !== report.id);
    const next = [report, ...existing].slice(0, MAX_SAVED_REPORTS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function deleteMeetingReportFromStorage(reportId: string): void {
  try {
    const existing = loadSavedMeetingReports().filter((r) => r.id !== reportId);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage errors gracefully
  }
}
