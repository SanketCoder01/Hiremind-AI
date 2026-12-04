/**
 * File storage. Uses Supabase Storage when SUPABASE_URL + SUPABASE_SECRET_KEY are set
 * (buckets: avatars [public], resumes [private], jd-files [private]); falls back to the
 * local ./uploads folder otherwise. Files get random 128-bit names.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Response } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from './http.js';
import { supabase } from './supabase.js';

export type FileKind = 'avatars' | 'resumes' | 'jds';
const BUCKET: Record<FileKind, { name: string; public: boolean; maxMb: number; mime: string[] }> = {
  avatars: { name: 'avatars', public: true, maxMb: 2, mime: ['image/png', 'image/jpeg', 'image/webp'] },
  resumes: { name: 'resumes', public: false, maxMb: 5, mime: [] },
  jds: { name: 'jd-files', public: false, maxMb: 8, mime: [] },
};
const localDir = (k: FileKind) => path.join(config.uploadDir, k);

const MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export async function ensureStorage() {
  const sb = await supabase();
  if (!sb) {
    for (const k of Object.keys(BUCKET) as FileKind[]) fs.mkdirSync(localDir(k), { recursive: true });
    return 'local';
  }
  const { data: existing, error } = await sb.storage.listBuckets();
  if (error) throw new Error(`Supabase Storage unavailable: ${error.message}`);
  for (const b of Object.values(BUCKET)) {
    if (existing?.some((x: any) => x.name === b.name)) continue;
    const { error: e } = await sb.storage.createBucket(b.name, { public: b.public, fileSizeLimit: `${b.maxMb}MB`, ...(b.mime.length ? { allowedMimeTypes: b.mime } : {}) });
    if (e && !/already exists/i.test(e.message)) throw new Error(`Could not create bucket ${b.name}: ${e.message}`);
  }
  return 'supabase';
}

const MB = 1024 * 1024;
const make = (exts: string[], maxMb: number) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxMb * MB, files: 1 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!exts.includes(ext)) return cb(new HttpError(400, `Unsupported file type. Allowed: ${exts.join(', ')}`));
      cb(null, true);
    },
  });

export const uploadJd = make(['.pdf', '.docx', '.txt'], 8);
export const uploadResume = make(['.pdf', '.docx'], 5);
export const uploadImage = make(['.png', '.jpg', '.jpeg', '.webp'], 2);

const validName = (name: string) => /^[a-f0-9]{32}\.[a-z]{3,4}$/.test(name);

/** Check the file's first bytes, so a renamed file (e.g. a script saved as .pdf) is rejected. */
export function assertFileContent(original: string, buf: Buffer) {
  const ext = path.extname(original).toLowerCase();
  const starts = (sig: number[], at = 0) => sig.every((b, i) => buf[at + i] === b);
  const ok =
    ext === '.pdf' ? buf.subarray(0, 1024).includes('%PDF') :
    ext === '.docx' ? starts([0x50, 0x4b, 0x03, 0x04]) :
    ext === '.png' ? starts([0x89, 0x50, 0x4e, 0x47]) :
    ext === '.jpg' || ext === '.jpeg' ? starts([0xff, 0xd8, 0xff]) :
    ext === '.webp' ? starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8) :
    ext === '.txt' ? !buf.subarray(0, 4096).includes(0) :
    false;
  if (!ok) throw new HttpError(400, `This file does not look like a real ${ext.slice(1).toUpperCase()} file.`);
}

export async function storeFile(kind: FileKind, original: string, buf: Buffer): Promise<string> {
  assertFileContent(original, buf);
  const ext = path.extname(original).toLowerCase();
  const name = `${crypto.randomBytes(16).toString('hex')}${ext}`;
  const sb = await supabase();
  if (sb) {
    const { error } = await sb.storage.from(BUCKET[kind].name).upload(name, buf, { contentType: MIME[ext] || 'application/octet-stream', upsert: false });
    if (error) throw new HttpError(502, `File storage failed: ${error.message}`);
  } else {
    fs.mkdirSync(localDir(kind), { recursive: true });
    fs.writeFileSync(path.join(localDir(kind), name), buf);
  }
  return name;
}

export async function readStoredFile(kind: FileKind, name: string): Promise<Buffer> {
  if (!validName(name)) throw new HttpError(404, 'File not found');
  const sb = await supabase();
  if (sb) {
    const { data, error } = await sb.storage.from(BUCKET[kind].name).download(name);
    if (error || !data) throw new HttpError(404, 'File not found');
    return Buffer.from(await data.arrayBuffer());
  }
  const p = path.join(localDir(kind), name);
  if (!fs.existsSync(p)) throw new HttpError(404, 'File not found');
  return fs.readFileSync(p);
}

export async function deleteStoredFile(kind: FileKind, name?: string | null) {
  if (!name || !validName(name)) return;
  try {
    const sb = await supabase();
    if (sb) await sb.storage.from(BUCKET[kind].name).remove([name]);
    else fs.unlinkSync(path.join(localDir(kind), name));
  } catch {
    /* ignore */
  }
}

export async function sendStoredFile(res: Response, kind: FileKind, name: string, downloadName?: string, inline = false) {
  const buf = await readStoredFile(kind, name);
  const ext = path.extname(name);
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Content-Length', String(buf.length));
  if (!inline) res.setHeader('Content-Disposition', `attachment; filename="${(downloadName || name).replace(/[^\w.\- ]+/g, '_')}"`);
  res.end(buf);
}

/** Extract plain text from PDF / DOCX / TXT buffers. */
export async function extractText(buf: Buffer, filename: string): Promise<string> {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.txt') return buf.toString('utf8');
  if (ext === '.pdf') {
    // Import the library file directly: pdf-parse's index runs a debug harness under ESM.
    // @ts-ignore - no types for the internal path
    const pdf = (await import('pdf-parse/lib/pdf-parse.js')).default;
    const out = await pdf(buf);
    return out.text || '';
  }
  if (ext === '.docx') {
    const mammoth = (await import('mammoth')).default;
    const out = await mammoth.extractRawText({ buffer: buf });
    return out.value || '';
  }
  throw new HttpError(400, 'Unsupported file type');
}
