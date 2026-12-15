import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu } from '../components/Menu';
import { Pager, usePaged } from '../components/Pager';
import { Alert, Badge, Button, Card, Logo, Spinner, Td, Th } from '../components/ui';
import { api, apiBinary, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { downloadAs, formatLabel, formatsFor, importFile } from '../lib/fileExport';
import { pickFile } from '../lib/files';
import { fileStore, formatBytes, isSignedIn, openLink, type CloudList, type DocType, type FileMeta, type Place } from '../lib/fileStore';

const TYPE_INFO: Record<DocType, { label: string; color: string }> = {
  SHEET: { label: 'Sheet', color: 'bg-emerald-600' },
  WRITER: { label: 'Writer', color: 'bg-sky-600' },
  PDF: { label: 'PDF', color: 'bg-rose-600' },
};

type Filter = 'ALL' | DocType;
type PlaceFilter = 'ALL' | Place;

/** File manager for documents saved from Sheet, Writer and PDF. Works with or without sign-in. */
export default function MyFiles() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [files, setFiles] = useState<FileMeta[] | null>(null);
  const [cloud, setCloud] = useState<CloudList | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState<Filter>('ALL');
  const [place, setPlace] = useState<PlaceFilter>('ALL');
  const [busy, setBusy] = useState('');
  const [versionsOf, setVersionsOf] = useState<FileMeta | null>(null);

  const load = async () => {
    try {
      const r = await fileStore.list();
      setFiles(r.files);
      setCloud(r.cloud);
      if (r.cloudError) setError(`Cloud files could not be loaded: ${r.cloudError}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const run = async (label: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(label);
    setError('');
    setMsg('');
    try {
      await fn();
      if (ok) setMsg(ok);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy('');
    }
  };

  const upload = async () => {
    const picked = await pickFile('.xlsx,.xls,.ods,.csv,.docx,.txt,.html,.htm,.pdf', true);
    if (!picked.length) return;
    const target: Place = isSignedIn() ? 'cloud' : 'local';
    run('Uploading...', async () => {
      const skipped: string[] = [];
      for (const f of picked) {
        const imported = await importFile(f);
        if (!imported) {
          skipped.push(f.name);
          continue;
        }
        await fileStore.save(target, null, imported.title, imported.type, imported.data);
      }
      if (skipped.length) throw new Error(`Unsupported file type: ${skipped.join(', ')}`);
    }, `${picked.length} file(s) uploaded to ${target === 'cloud' ? 'My Cloud' : 'this browser'}.`);
  };

  const download = (m: FileMeta, fmt: Parameters<typeof downloadAs>[3]) =>
    run('Preparing download...', async () => {
      const f = await fileStore.open(m.place, m.id);
      await downloadAs(m.title, m.type, m.type === 'PDF' ? f.bytes : f.data, fmt);
    });

  const rename = (m: FileMeta) => {
    const t = prompt('New name', m.title);
    if (!t?.trim() || t === m.title) return;
    run('Renaming...', () => fileStore.rename(m, t.trim()), 'Renamed.');
  };

  const remove = (m: FileMeta) => {
    const where = m.place === 'cloud' ? 'from your cloud (all versions)' : 'from this browser';
    if (!confirm(`Delete "${m.title}" ${where}? This cannot be undone.`)) return;
    run('Deleting...', () => fileStore.remove(m), 'File deleted.');
  };

  const copy = (m: FileMeta) => {
    const to: Place = m.place === 'cloud' ? 'local' : 'cloud';
    run('Copying...', () => fileStore.copyTo(m, to), to === 'cloud' ? 'Copied to My Cloud.' : 'Copied to this browser.');
  };

  const shown = useMemo(() => (files ?? []).filter((f) =>
    f.title.toLowerCase().includes(q.toLowerCase()) && (type === 'ALL' || f.type === type) && (place === 'ALL' || f.place === place)),
  [files, q, type, place]);
  const paged = usePaged(shown, 20);

  const usedPct = cloud ? Math.min(100, Math.round((cloud.usedBytes / cloud.quotaBytes) * 100)) : 0;

  return (
    <div className="min-h-full bg-slate-50">
      {!user && (
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <Link to="/"><Logo /></Link>
            <Link to="/login" className="inline-flex min-h-11 items-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50">Sign in for cloud storage</Link>
          </div>
        </header>
      )}
      <div className={user ? '' : 'mx-auto max-w-6xl p-4 md:p-8'}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">My Files</h1>
            <p className="mt-1 text-sm text-slate-500">Spreadsheets, documents and PDFs you have saved. Open, rename, download or delete them here.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Menu label="+ New" items={[
              { label: 'Spreadsheet', onClick: () => navigate('/sheet?new=1') },
              { label: 'Document', onClick: () => navigate('/writer?new=1') },
              { label: 'PDF tools', onClick: () => navigate('/pdf') },
            ]} />
            <Button onClick={upload} disabled={!!busy}>Upload files</Button>
          </div>
        </div>

        {error && <Alert>{error}</Alert>}
        {msg && <Alert kind="success">{msg}</Alert>}
        {busy && <Alert kind="info">{busy}</Alert>}

        <div className="mb-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-sm font-medium">My Cloud</div>
            {cloud ? (
              <>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full ${usedPct > 90 ? 'bg-rose-500' : 'bg-indigo-600'}`} style={{ width: `${usedPct}%` }} />
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {formatBytes(cloud.usedBytes)} of {formatBytes(cloud.quotaBytes)} used · max {formatBytes(cloud.maxFileBytes)} per file · last 10 versions kept
                </div>
              </>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                {isSignedIn() ? 'Loading...' : <><Link to="/login" className="text-indigo-600 underline">Sign in</Link> to keep files in the cloud and open them on any device.</>}
              </p>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-sm font-medium">This browser</div>
            <p className="mt-1 text-xs text-slate-500">
              Files saved here never leave this device. They are removed if you clear browser data, so copy important files to My Cloud.
            </p>
          </div>
        </div>

        <Card
          title={`${shown.length} files`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <select className="rounded-md border border-slate-300 px-2 py-1 text-sm" value={type} onChange={(e) => setType(e.target.value as Filter)} aria-label="Type">
                <option value="ALL">All types</option><option value="SHEET">Sheets</option><option value="WRITER">Documents</option><option value="PDF">PDFs</option>
              </select>
              <select className="rounded-md border border-slate-300 px-2 py-1 text-sm" value={place} onChange={(e) => setPlace(e.target.value as PlaceFilter)} aria-label="Location">
                <option value="ALL">All locations</option><option value="cloud">My Cloud</option><option value="local">This browser</option>
              </select>
              <input className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-2 text-sm sm:flex-none" placeholder="Search files" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          }
        >
          {files === null ? <Spinner /> : (
            <div className="-m-5 overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead><tr><Th>Name</Th><Th>Type</Th><Th>Location</Th><Th right>Size</Th><Th>Modified</Th><Th /></tr></thead>
                <tbody>
                  {paged.slice.map((f) => (
                    <tr key={`${f.place}:${f.id}`} className="hover:bg-slate-50">
                      <Td>
                        <Link to={openLink(f)} className="font-medium text-indigo-700 hover:underline">{f.title}</Link>
                        {f.version && f.version > 1 && <span className="ml-2 text-xs text-slate-400">v{f.version}</span>}
                      </Td>
                      <Td><span className={`rounded px-1.5 py-0.5 text-xs font-semibold text-white ${TYPE_INFO[f.type].color}`}>{TYPE_INFO[f.type].label}</span></Td>
                      <Td>{f.place === 'cloud' ? <Badge tone="indigo">My Cloud</Badge> : <Badge>This browser</Badge>}</Td>
                      <Td right>{formatBytes(f.size)}</Td>
                      <Td className="whitespace-nowrap text-xs">{new Date(f.updatedAt).toLocaleString('en-IN')}</Td>
                      <Td right>
                        <div className="flex justify-end gap-2">
                          <Link to={openLink(f)}><Button variant="secondary">Open</Button></Link>
                          <Menu label="More" items={[
                            ...formatsFor(f.type).map((fmt) => ({ label: `Download ${formatLabel[fmt]}`, onClick: () => download(f, fmt) })),
                            { label: 'Rename', onClick: () => rename(f), divider: true },
                            {
                              label: f.place === 'cloud' ? 'Copy to this browser' : 'Copy to My Cloud',
                              onClick: () => copy(f),
                              disabled: f.place === 'local' && !isSignedIn(),
                            },
                            ...(f.place === 'cloud' ? [{ label: 'Version history', onClick: () => setVersionsOf(f) }] : []),
                            { label: 'Delete', onClick: () => remove(f), divider: true },
                          ]} />
                        </div>
                      </Td>
                    </tr>
                  ))}
                  {shown.length === 0 && (
                    <tr><Td className="text-slate-400">
                      {files.length === 0 ? 'No files yet. Create a spreadsheet or document and click Save, or upload a file.' : 'No files match your filters.'}
                    </Td></tr>
                  )}
                </tbody>
              </table>
              <Pager {...paged} />
            </div>
          )}
        </Card>
      </div>
      {versionsOf && <VersionsDialog file={versionsOf} onClose={() => setVersionsOf(null)} />}
    </div>
  );
}

function VersionsDialog({ file, onClose }: { file: FileMeta; onClose: () => void }) {
  const [versions, setVersions] = useState<{ version: number; sizeBytes: number; createdAt: string }[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<typeof versions>(`/documents/${file.id}/versions`).then(setVersions).catch((e) => setError(errorMessage(e)));
  }, [file.id]);

  const downloadVersion = async (v: number) => {
    try {
      const bytes = new Uint8Array(await (await apiBinary(`/documents/${file.id}/versions/${v}/content`, 'GET')).arrayBuffer());
      const data = file.type === 'PDF' ? bytes : JSON.parse(new TextDecoder().decode(bytes));
      const fmt = formatsFor(file.type)[0];
      await downloadAs(`${file.title} (v${v})`, file.type, data, fmt);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">Versions of "{file.title}"</h2>
        {error && <div className="mt-3"><Alert>{error}</Alert></div>}
        {!versions ? <Spinner /> : (
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {versions.map((v) => (
              <li key={v.version} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0 break-words">v{v.version} · {new Date(v.createdAt).toLocaleString('en-IN')} · {formatBytes(v.sizeBytes)}
                  {v.version === file.version && <span className="ml-2"><Badge tone="green">Current</Badge></span>}</span>
                <button className="self-start text-xs text-indigo-600 hover:underline sm:self-auto" onClick={() => downloadVersion(v.version)}>Download</button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6 flex justify-end"><Button variant="secondary" onClick={onClose}>Close</Button></div>
      </div>
    </div>
  );
}
