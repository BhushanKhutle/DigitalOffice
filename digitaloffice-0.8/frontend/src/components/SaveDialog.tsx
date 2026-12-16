import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '../lib/api';
import { fileStore, isSignedIn, type DocType, type FileMeta, type Place } from '../lib/fileStore';
import { Alert, Button, Field, inputCls } from './ui';

/**
 * "Save" dialog used by Sheet, Writer and PDF. If the document was already saved, Save overwrites it
 * (new version); "Save as" always creates a new file.
 */
export function SaveDialog({ open, onClose, type, defaultTitle, current, getData, onSaved, saveAs }: {
  open: boolean;
  onClose: () => void;
  type: DocType;
  defaultTitle: string;
  current: FileMeta | null;
  getData: () => Promise<unknown> | unknown;
  onSaved: (m: FileMeta) => void;
  saveAs?: boolean;
}) {
  const signedIn = isSignedIn();
  const [title, setTitle] = useState(defaultTitle);
  const [place, setPlace] = useState<Place>(current?.place ?? (signedIn ? 'cloud' : 'local'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await getData();
      const overwrite = !saveAs && current && current.place === place ? current.id : null;
      const meta = await fileStore.save(place, overwrite, title.trim() || 'Untitled', type, data);
      onSaved(meta);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const option = (p: Place, label: string, hint: string, disabled = false) => (
    <label className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${place === p ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}>
      <input type="radio" name="place" checked={place === p} disabled={disabled} onChange={() => setPlace(p)} className="mt-1" />
      <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-slate-500">{hint}</span></span>
    </label>
  );

  return (
    <div className="no-print fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-4 shadow-xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{saveAs ? 'Save a copy' : current ? 'Save changes' : 'Save to My Files'}</h2>
        {error && <div className="mt-3"><Alert>{error}</Alert></div>}
        <div className="mt-4 space-y-4">
          <Field label="File name">
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus maxLength={255}
              onKeyDown={(e) => e.key === 'Enter' && save()} />
          </Field>
          <div className="space-y-2">
            {option('cloud', 'My Cloud', 'Stored securely on DigitalOffice. Open it from any device; previous versions are kept.', !signedIn)}
            {option('local', 'This browser', 'Stays on this device only. Clearing browser data deletes it.')}
          </div>
          {!signedIn && (
            <p className="text-xs text-slate-500"><Link to="/login" className="text-indigo-600 underline">Sign in</Link> to save to the cloud and open files on other devices.</p>
          )}
          {current && !saveAs && current.place === place && (
            <p className="text-xs text-slate-500">This updates "{current.title}" (version {(current.version ?? 1) + 1}).</p>
          )}
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save'}</Button>
        </div>
      </div>
    </div>
  );
}
