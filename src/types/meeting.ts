export type MeetingLanguage = 'bilingual' | 'khmer' | 'english';

export type MeetingReportTemplate = 'executive' | 'action-focused' | 'detailed';

export type MeetingActionPriority = 'high' | 'medium' | 'low';

export interface MeetingActionItem {
  id: string;
  task: string;
  owner: string;
  dueDate: string;
  priority: MeetingActionPriority;
  completed: boolean;
}

export interface MeetingReport {
  id: string;
  title: string;
  meetingDate: string;
  language: MeetingLanguage;
  template: MeetingReportTemplate;
  durationSeconds: number;
  transcript: string;
  executiveSummary: string;
  participants: string[];
  keyPoints: string[];
  decisions: string[];
  actionItems: MeetingActionItem[];
  nextSteps: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TranscribeMeetingResponse {
  transcript: string;
  model: string;
  wordCount: number;
  languageHint: MeetingLanguage;
}

export interface GenerateMeetingReportResponse {
  report: Omit<MeetingReport, 'id' | 'createdAt' | 'updatedAt'>;
  model: string;
}

export interface SampleMeetingTranscript {
  id: string;
  title: string;
  language: MeetingLanguage;
  durationSeconds: number;
  transcript: string;
}
