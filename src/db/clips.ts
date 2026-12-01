import { and, desc, eq } from 'drizzle-orm';
import type {
  AudioFormat,
  AudioQuality,
  DeliveryStyleId,
  GeneratedClip,
  SynthesisMode,
} from '../types/tts.ts';
import type { VideoAspectRatio, VideoDuration, VideoResolution } from '../types/video.ts';
import { db } from './index.ts';
import { audioClips, videoGenerations } from './schema.ts';

export async function listUserAudioClips(userUid: string): Promise<GeneratedClip[]> {
  try {
    const rows = await db
      .select()
      .from(audioClips)
      .where(eq(audioClips.userUid, userUid))
      .orderBy(desc(audioClips.createdAt))
      .limit(15);

    return rows.map((row) => ({
      id: row.clientId,
      title: row.title,
      text: row.text,
      mode: (row.mode === 'dialogue' ? 'dialogue' : 'single') as SynthesisMode,
      voiceId: row.voiceId,
      voiceName: row.voiceName,
      voiceKhmerName: row.voiceKhmerName,
      voiceBId: row.voiceBId ?? undefined,
      voiceBName: row.voiceBName ?? undefined,
      deliveryStyle: row.deliveryStyle as DeliveryStyleId,
      customDirection: row.customDirection,
      speed: row.speed,
      pitchSemitones: row.pitchSemitones,
      normalize: row.normalize,
      defaultFormat: row.defaultFormat as AudioFormat,
      quality: row.quality as AudioQuality,
      durationSeconds: row.durationSeconds,
      wavBase64: row.wavBase64,
      wavSizeBytes: row.wavSizeBytes,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Failed to query user audio clips:', error);
    throw new Error('Could not load saved audio clips. Please try again later.', {
      cause: error,
    });
  }
}

export class ClipOwnershipError extends Error {
  constructor() {
    super('You do not have permission to modify this audio clip.');
    this.name = 'ClipOwnershipError';
  }
}

export async function saveUserAudioClip(
  userUid: string,
  clip: GeneratedClip,
): Promise<GeneratedClip> {
  try {
    const [saved] = await db
      .insert(audioClips)
      .values({
        clientId: clip.id,
        userUid,
        title: clip.title,
        text: clip.text,
        mode: clip.mode,
        voiceId: clip.voiceId,
        voiceName: clip.voiceName,
        voiceKhmerName: clip.voiceKhmerName,
        voiceBId: clip.voiceBId ?? null,
        voiceBName: clip.voiceBName ?? null,
        deliveryStyle: clip.deliveryStyle,
        customDirection: clip.customDirection,
        speed: clip.speed,
        pitchSemitones: clip.pitchSemitones,
        normalize: clip.normalize,
        defaultFormat: clip.defaultFormat,
        quality: clip.quality,
        durationSeconds: clip.durationSeconds,
        wavBase64: clip.wavBase64,
        wavSizeBytes: clip.wavSizeBytes,
      })
      .onConflictDoUpdate({
        target: audioClips.clientId,
        set: {
          title: clip.title,
          defaultFormat: clip.defaultFormat,
          quality: clip.quality,
        },
        setWhere: eq(audioClips.userUid, userUid),
      })
      .returning();

    if (!saved) {
      throw new ClipOwnershipError();
    }

    return {
      ...clip,
      id: saved.clientId,
      createdAt: saved.createdAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof ClipOwnershipError) {
      throw error;
    }
    console.error('Failed to save user audio clip:', error);
    throw new Error('Could not save audio clip. Please try again later.', {
      cause: error,
    });
  }
}

export async function deleteUserAudioClip(userUid: string, clientId: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(audioClips)
      .where(and(eq(audioClips.userUid, userUid), eq(audioClips.clientId, clientId)))
      .returning({ id: audioClips.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed to delete user audio clip:', error);
    throw new Error('Could not delete audio clip. Please try again later.', {
      cause: error,
    });
  }
}

export async function clearUserAudioClips(userUid: string): Promise<void> {
  try {
    await db.delete(audioClips).where(eq(audioClips.userUid, userUid));
  } catch (error) {
    console.error('Failed to clear user audio clips:', error);
    throw new Error('Could not clear audio library. Please try again later.', {
      cause: error,
    });
  }
}

export interface StoredVideoRecord {
  id: string;
  jobId: string;
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
  sourceImageName: string;
  mimeType: string;
  sizeBytes: number;
  model: string;
  createdAt: string;
}

export async function listUserVideoRecords(userUid: string): Promise<StoredVideoRecord[]> {
  try {
    const rows = await db
      .select()
      .from(videoGenerations)
      .where(eq(videoGenerations.userUid, userUid))
      .orderBy(desc(videoGenerations.createdAt))
      .limit(20);

    return rows.map((row) => ({
      id: row.clientId,
      jobId: row.jobId,
      prompt: row.prompt,
      aspectRatio: (row.aspectRatio === '9:16' ? '9:16' : '16:9') as VideoAspectRatio,
      duration: (row.duration === '5s' || row.duration === '10s'
        ? row.duration
        : '8s') as VideoDuration,
      resolution: (row.resolution === '1080p' ? '1080p' : '720p') as VideoResolution,
      sourceImageName: row.sourceImageName,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      model: row.model,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Failed to query video generation records:', error);
    throw new Error('Could not load video history. Please try again later.', {
      cause: error,
    });
  }
}

export async function saveUserVideoRecord(
  userUid: string,
  record: StoredVideoRecord,
): Promise<StoredVideoRecord> {
  try {
    const [saved] = await db
      .insert(videoGenerations)
      .values({
        clientId: record.id,
        userUid,
        jobId: record.jobId,
        prompt: record.prompt,
        aspectRatio: record.aspectRatio,
        duration: record.duration,
        resolution: record.resolution,
        sourceImageName: record.sourceImageName,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes,
        model: record.model,
      })
      .onConflictDoNothing({ target: videoGenerations.clientId })
      .returning();

    return {
      ...record,
      createdAt: saved ? saved.createdAt.toISOString() : record.createdAt,
    };
  } catch (error) {
    console.error('Failed to save video generation record:', error);
    throw new Error('Could not save video generation record. Please try again later.', {
      cause: error,
    });
  }
}

export async function deleteUserVideoRecord(userUid: string, clientId: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(videoGenerations)
      .where(
        and(eq(videoGenerations.userUid, userUid), eq(videoGenerations.clientId, clientId)),
      )
      .returning({ id: videoGenerations.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed to delete video generation record:', error);
    throw new Error('Could not delete video record. Please try again later.', {
      cause: error,
    });
  }
}
