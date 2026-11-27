import type { GeneratedClip } from '../types/tts';
import type { GeneratedVideoItem } from '../types/video';

async function authFetch(
  url: string,
  idToken: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${idToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(url, {
    ...init,
    headers,
  });
}

export async function syncAccountProfile(idToken: string): Promise<void> {
  const res = await authFetch('/api/auth/sync', idToken, { method: 'POST' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'Could not sync account.');
  }
}

export async function fetchAccountClips(idToken: string): Promise<GeneratedClip[]> {
  const res = await authFetch('/api/clips', idToken, { method: 'GET' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Could not load saved audio clips.');
  }
  return Array.isArray(data.clips) ? (data.clips as GeneratedClip[]) : [];
}

export async function saveAccountClip(
  idToken: string,
  clip: GeneratedClip,
): Promise<GeneratedClip> {
  const res = await authFetch('/api/clips', idToken, {
    method: 'POST',
    body: JSON.stringify(clip),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Could not save audio clip.');
  }
  return (data.clip as GeneratedClip) || clip;
}

export async function deleteAccountClip(idToken: string, clipId: string): Promise<void> {
  const res = await authFetch(`/api/clips/${encodeURIComponent(clipId)}`, idToken, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'Could not delete audio clip.');
  }
}

export async function clearAccountClips(idToken: string): Promise<void> {
  const res = await authFetch('/api/clips', idToken, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'Could not clear audio library.');
  }
}

export async function saveAccountVideoRecord(
  idToken: string,
  video: GeneratedVideoItem,
): Promise<void> {
  const res = await authFetch('/api/videos/history', idToken, {
    method: 'POST',
    body: JSON.stringify({
      id: video.id,
      jobId: video.jobId,
      prompt: video.prompt,
      aspectRatio: video.aspectRatio,
      duration: video.duration,
      resolution: video.resolution,
      sourceImageName: video.sourceImageName,
      mimeType: video.mimeType,
      sizeBytes: video.sizeBytes,
      model: video.model,
      createdAt: video.createdAt,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'Could not save video history record.');
  }
}

export async function deleteAccountVideoRecord(
  idToken: string,
  videoId: string,
): Promise<void> {
  const res = await authFetch(`/api/videos/history/${encodeURIComponent(videoId)}`, idToken, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'Could not remove video history record.');
  }
}
