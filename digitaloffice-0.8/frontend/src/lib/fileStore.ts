import { createStore, del, entries, get, set } from 'idb-keyval';
import { api, apiBinary, tokenStore } from './api';

/**
 * My Files: one interface over two places to keep files.
 *  - 'local': this browser (IndexedDB). No account needed; the file never leaves the device.
 *  - 'cloud': the user's DigitalOffice cloud (server). Signed-in users; available on any device, keeps versions.
 *
 * Content per type: SHEET = Univer workbook JSON, WRITER = { json, margin }, PDF = PDF bytes.
 */
export type DocType = 'SHEET' | 'WRITER' | 'PDF';
export type Place = 'local' | 'cloud';

export interface FileMeta {
  id: string;
  place: Place;
  title: string;
  type: DocType;
  size: number;
  updatedAt: string;
  version?: number;
}

export interface OpenFile {
  meta: FileMeta;
  /** JSON for SHEET/WRITER, raw bytes for PDF */
  data: unknown;
  bytes?: Uint8Array;
}

const metaStore = createStore('do-files', 'meta');
const dataStore = createStore('do-files-data', 'data');
const RECENT_KEY = 'do_recent_files';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBytes(type: DocType, data: unknown): Uint8Array {
  if (type === 'PDF') return data as Uint8Array;
  return encoder.encode(JSON.stringify(data));
}

function fromBytes(type: DocType, bytes: Uint8Array): unknown {
  if (type === 'PDF') return bytes;
  return JSON.parse(decoder.decode(bytes));
}

export const isSignedIn = () => Boolean(tokenStore.get());

// ---------------- local (IndexedDB) ----------------

async function listLocal(): Promise<FileMeta[]> {
  const all = await entries<string, FileMeta>(metaStore);
  return all.map(([, m]) => m);
}

async function saveLocal(id: string | null, title: string, type: DocType, data: unknown): Promise<FileMeta> {
  const fid = id ?? `l_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const bytes = toBytes(type, data);
  const prev = id ? await get<FileMeta>(fid, metaStore) : undefined;
  const meta: FileMeta = {
    id: fid, place: 'local', title, type, size: bytes.byteLength, updatedAt: new Date().toISOString(),
    version: (prev?.version ?? 0) + 1,
  };
  await set(fid, type === 'PDF' ? bytes : data, dataStore);
  await set(fid, meta, metaStore);
  return meta;
}

// ---------------- cloud (server) ----------------

interface CloudMeta { id: number; title: string; docType: DocType; sizeBytes: number; version: number; updatedAt: string }
export interface CloudList { files: CloudMeta[]; usedBytes: number; quotaBytes: number; maxFileBytes: number }

const fromCloud = (c: CloudMeta): FileMeta => ({
  id: String(c.id), place: 'cloud', title: c.title, type: c.docType, size: c.sizeBytes, updatedAt: c.updatedAt, version: c.version,
});

export async function cloudUsage(): Promise<CloudList> {
  return api<CloudList>('/documents');
}

async function saveCloud(id: string | null, title: string, type: DocType, data: unknown): Promise<FileMeta> {
  const body = toBytes(type, data);
  const q = `title=${encodeURIComponent(title)}`;
  const res = id
    ? await apiBinary(`/documents/${id}/content?${q}`, 'PUT', body)
    : await apiBinary(`/documents?${q}&type=${type}`, 'POST', body);
  return fromCloud(await res.json());
}

// ---------------- public API ----------------

export const fileStore = {
  async list(): Promise<{ files: FileMeta[]; cloud: CloudList | null; cloudError?: string }> {
    const local = await listLocal();
    let cloud: CloudList | null = null;
    let cloudError: string | undefined;
    if (isSignedIn()) {
      try {
        cloud = await cloudUsage();
      } catch (e) {
        cloudError = (e as Error).message;
      }
    }
    const files = [...local, ...(cloud?.files.map(fromCloud) ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { files, cloud, cloudError };
  },

  async save(place: Place, id: string | null, title: string, type: DocType, data: unknown): Promise<FileMeta> {
    const meta = place === 'cloud' ? await saveCloud(id, title, type, data) : await saveLocal(id, title, type, data);
    remember(meta);
    return meta;
  },

  async open(place: Place, id: string): Promise<OpenFile> {
    if (place === 'local') {
      const meta = await get<FileMeta>(id, metaStore);
      if (!meta) throw new Error('File not found in this browser');
      const raw = await get(id, dataStore);
      remember(meta);
      return meta.type === 'PDF'
        ? { meta, data: raw, bytes: raw as Uint8Array }
        : { meta, data: raw };
    }
    const [metaRes, body] = await Promise.all([
      api<CloudMeta>(`/documents/${id}`),
      apiBinary(`/documents/${id}/content`, 'GET').then((r) => r.arrayBuffer()),
    ]);
    const meta = fromCloud(metaRes);
    const bytes = new Uint8Array(body);
    remember(meta);
    return { meta, data: fromBytes(meta.type, bytes), bytes: meta.type === 'PDF' ? bytes : undefined };
  },

  async rename(meta: FileMeta, title: string): Promise<void> {
    if (meta.place === 'cloud') {
      await api(`/documents/${meta.id}`, { method: 'PATCH', body: { title } });
    } else {
      await set(meta.id, { ...meta, title }, metaStore);
    }
  },

  async remove(meta: FileMeta): Promise<void> {
    if (meta.place === 'cloud') {
      await api(`/documents/${meta.id}`, { method: 'DELETE' });
    } else {
      await del(meta.id, metaStore);
      await del(meta.id, dataStore);
    }
    forget(meta);
  },

  /** Copy to the other place (e.g. back up a browser file to the cloud). Returns the new file. */
  async copyTo(meta: FileMeta, place: Place): Promise<FileMeta> {
    const f = await fileStore.open(meta.place, meta.id);
    return fileStore.save(place, null, meta.title, meta.type, meta.type === 'PDF' ? f.bytes : f.data);
  },
};

// ---------------- recent files ----------------

export interface RecentRef { id: string; place: Place; title: string; type: DocType; openedAt: string }

function remember(m: FileMeta) {
  const list = recentFiles().filter((r) => !(r.id === m.id && r.place === m.place));
  list.unshift({ id: m.id, place: m.place, title: m.title, type: m.type, openedAt: new Date().toISOString() });
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 12)));
}

function forget(m: FileMeta) {
  localStorage.setItem(RECENT_KEY, JSON.stringify(recentFiles().filter((r) => !(r.id === m.id && r.place === m.place))));
}

export function recentFiles(): RecentRef[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}

export const editorPath = (type: DocType) => (type === 'SHEET' ? '/sheet' : type === 'WRITER' ? '/writer' : '/pdf');
export const openLink = (m: { id: string; place: Place; type: DocType }) => `${editorPath(m.type)}?file=${m.place}:${m.id}`;

export function parseFileParam(v: string | null): { place: Place; id: string } | null {
  if (!v) return null;
  const i = v.indexOf(':');
  if (i < 0) return null;
  const place = v.slice(0, i);
  if (place !== 'local' && place !== 'cloud') return null;
  return { place, id: v.slice(i + 1) };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
