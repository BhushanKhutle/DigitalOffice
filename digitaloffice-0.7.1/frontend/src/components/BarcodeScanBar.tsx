import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { api, errorMessage } from '../lib/api';
import type { ProductView } from '../lib/types';
import { Button } from './ui';

/**
 * "Scan barcode" box for invoice / quotation / purchase forms.
 *  - USB/Bluetooth scanners type the code + Enter into the box (keep the cursor in it while scanning).
 *  - "Camera" uses the browser's BarcodeDetector (Chrome / Edge on Android and desktop, recent Safari).
 * Looks the code up as barcode first, then SKU, and calls onProduct for each match.
 */
export function BarcodeScanBar({ lookupPath, onProduct }: { lookupPath: (code: string) => string; onProduct: (p: ProductView) => void }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [camera, setCamera] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const find = async (raw: string) => {
    const c = raw.trim();
    if (!c) return;
    try {
      const p = await api<ProductView>(lookupPath(c));
      onProduct(p);
      setMsg({ ok: true, text: `Added: ${p.product.name}` });
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) });
    }
    setCode('');
    inputRef.current?.focus();
  };

  // No <form> here: this bar sits INSIDE the invoice / quotation / purchase form. A nested form's submit event
  // bubbles (React) to the outer form, which then tried to save the whole document instead of adding the item.
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault(); // stop the browser submitting the surrounding form (scanners send Enter)
      e.stopPropagation();
      find(code);
    }
  };

  const cameraSupported = typeof window !== 'undefined' && 'BarcodeDetector' in window;

  return (
    <div className="no-print mb-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-slate-700">Scan barcode</span>
        <input
          ref={inputRef}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Scan or type barcode / SKU, then Enter"
          className="min-w-56 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          aria-label="Barcode or SKU"
          autoComplete="off"
        />
        <Button type="button" variant="secondary" onClick={() => find(code)}>Add</Button>
        {cameraSupported && <Button type="button" variant="secondary" onClick={() => setCamera(true)}>Camera</Button>}
      </div>
      {msg && <div className={`mt-1 text-xs ${msg.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{msg.text}</div>}
      {camera && <CameraScanner onCode={(c) => find(c)} onClose={() => setCamera(false)} />}
    </div>
  );
}

interface DetectedBarcode { rawValue: string }
interface BarcodeDetectorLike { detect: (src: CanvasImageSource) => Promise<DetectedBarcode[]> }

function CameraScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const last = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;
    const Detector = (window as unknown as { BarcodeDetector: new (o: object) => BarcodeDetectorLike }).BarcodeDetector;
    const detector = new Detector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] });

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (stopped || !video.current) return;
          try {
            const found = await detector.detect(video.current);
            const c = found[0]?.rawValue;
            // ignore the same code for 2 s so one scan adds one item
            if (c && (c !== last.current.code || Date.now() - last.current.at > 2000)) {
              last.current = { code: c, at: Date.now() };
              navigator.vibrate?.(80);
              onCode(c);
            }
          } catch {
            /* frame not ready */
          }
          timer = window.setTimeout(tick, 250);
        };
        tick();
      } catch (e) {
        setError(`Camera not available: ${errorMessage(e)}. Camera access needs HTTPS (or localhost).`);
      }
    })();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/70 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-semibold">Point the camera at a barcode</h3>
          <Button variant="secondary" onClick={onClose}>Done</Button>
        </div>
        {error ? <p className="text-sm text-rose-600">{error}</p> : (
          <video ref={video} className="aspect-video w-full rounded-lg bg-black object-cover" muted playsInline />
        )}
        <p className="mt-2 text-xs text-slate-500">Each scan adds one unit. Scanning the same item again adds another after 2 seconds.</p>
      </div>
    </div>
  );
}
