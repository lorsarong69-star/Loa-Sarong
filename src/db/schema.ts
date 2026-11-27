import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const audioClips = pgTable('audio_clips', {
  id: serial('id').primaryKey(),
  clientId: text('client_id').notNull().unique(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  text: text('text').notNull(),
  mode: text('mode').notNull().default('single'),
  voiceId: text('voice_id').notNull(),
  voiceName: text('voice_name').notNull(),
  voiceKhmerName: text('voice_khmer_name').notNull(),
  voiceBId: text('voice_b_id'),
  voiceBName: text('voice_b_name'),
  deliveryStyle: text('delivery_style').notNull().default('natural'),
  customDirection: text('custom_direction').notNull().default(''),
  speed: real('speed').notNull().default(1.0),
  pitchSemitones: real('pitch_semitones').notNull().default(0),
  normalize: boolean('normalize').notNull().default(true),
  defaultFormat: text('default_format').notNull().default('mp3'),
  quality: text('quality').notNull().default('studio'),
  durationSeconds: real('duration_seconds').notNull().default(0),
  wavBase64: text('wav_base64').notNull(),
  wavSizeBytes: integer('wav_size_bytes').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const videoGenerations = pgTable('video_generations', {
  id: serial('id').primaryKey(),
  clientId: text('client_id').notNull().unique(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  jobId: text('job_id').notNull(),
  prompt: text('prompt').notNull(),
  aspectRatio: text('aspect_ratio').notNull().default('16:9'),
  duration: text('duration').notNull().default('8s'),
  resolution: text('resolution').notNull().default('720p'),
  sourceImageName: text('source_image_name').notNull(),
  mimeType: text('mime_type').notNull().default('video/mp4'),
  sizeBytes: integer('size_bytes').notNull().default(0),
  model: text('model').notNull().default('gemini-omni-1.2-flash'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  audioClips: many(audioClips),
  videoGenerations: many(videoGenerations),
}));

export const audioClipsRelations = relations(audioClips, ({ one }) => ({
  user: one(users, {
    fields: [audioClips.userUid],
    references: [users.uid],
  }),
}));

export const videoGenerationsRelations = relations(videoGenerations, ({ one }) => ({
  user: one(users, {
    fields: [videoGenerations.userUid],
    references: [users.uid],
  }),
}));
