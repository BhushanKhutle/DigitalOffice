import { del, get, set } from 'idb-keyval';

/** Triggers a browser download. Nothing is uploaded to any server. */
export function downloadBlob(data: Blob | ArrayBuffer | Uint8Array, filename: string, mime = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickFile(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

export function baseName(filename: string): string {
  return filename.replace(/\.[^.]+$/, '');
}

/** Local draft recovery in IndexedDB (browser only). */
export interface Draft<T> {
  name: string;
  savedAt: number;
  data: T;
}

export const drafts = {
  load: <T>(key: string) => get<Draft<T>>(`draft:${key}`),
  save: <T>(key: string, name: string, data: T) => set(`draft:${key}`, { name, savedAt: Date.now(), data } as Draft<T>),
  clear: (key: string) => del(`draft:${key}`),
};
