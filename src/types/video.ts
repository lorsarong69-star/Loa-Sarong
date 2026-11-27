export type VideoAspectRatio = '16:9' | '9:16';

export type VideoDuration = '5s' | '8s' | '10s';

export type VideoResolution = '720p' | '1080p';

export type VideoJobStatus = 'processing' | 'completed' | 'failed';

export interface MotionPreset {
  id: string;
  label: string;
  prompt: string;
}

export interface UploadedPhoto {
  name: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  dataUrl: string;
  base64: string;
}

export interface GeneratedVideoItem {
  id: string;
  jobId: string;
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
  sourceImageName: string;
  sourceImageDataUrl: string;
  videoUrl: string;
  downloadUrl: string;
  mimeType: string;
  sizeBytes: number;
  model: string;
  createdAt: string;
}

export interface AnimateVideoStartResponse {
  jobId: string;
  status: VideoJobStatus;
  model: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
}

export interface VideoJobPollResponse {
  jobId: string;
  status: VideoJobStatus;
  model: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
  elapsedSeconds: number;
  videoUrl?: string;
  downloadUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  error?: string;
  errorStatus?: number;
}
