import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  LocateFixed,
  MapPin,
  ThumbsUp,
  X,
} from 'lucide-react';
import { createReport, fetchSnapPreview } from '../api/client';
import { useModalDialog } from '../hooks/useModalDialog';
import {
  SEVERITY_LABELS,
  type ReportSeverity,
  type SnapPreviewResponse,
} from '../types';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onRequestMapPick: (currentCoords: { lat: number; lon: number }) => void;
  onConfirmExisting: (reportId: number, roadId: number) => void;
  initialCoords: { lat: number; lon: number } | null;
}

export function ReportModal({
  open,
  onClose,
  onSuccess,
  onRequestMapPick,
  onConfirmExisting,
  initialCoords,
}: ReportModalProps) {
  const dialogRef = useModalDialog(open, onClose);

  const [lat, setLat] = useState<string>('42.3556');
  const [lon, setLon] = useState<string>('14.4036');
  const [gravita, setGravita] = useState<ReportSeverity>('buca_singola');
  const [nota, setNota] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [snapPreview, setSnapPreview] = useState<SnapPreviewResponse | null>(null);
  const [snapLoading, setSnapLoading] = useState(false);

  useEffect(() => {
    if (initialCoords) {
      setLat(initialCoords.lat.toFixed(6));
      setLon(initialCoords.lon.toFixed(6));
    }
  }, [initialCoords]);

  useEffect(() => {
    if (!open) return;
    const latNum = Number.parseFloat(lat);
    const lonNum = Number.parseFloat(lon);
    if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) return;

    const timer = setTimeout(async () => {
      setSnapLoading(true);
      try {
        const res = await fetchSnapPreview(latNum, lonNum);
        setSnapPreview(res);
      } catch {
        setSnapPreview(null);
      } finally {
        setSnapLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [open, lat, lon]);

  useEffect(() => {
    if (!photo) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const detectGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocalizzazione non supportata dal browser.');
      return;
    }
    setGpsLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLon(pos.coords.longitude.toFixed(6));
        setGpsLoading(false);
      },
      () => {
        setError('Impossibile rilevare il GPS. Usa "Scegli su mappa" o inserisci le coordinate.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photo) {
      setError('Scatta o carica una foto del tratto stradale.');
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const fd = new FormData();
      fd.append('lat', lat);
      fd.append('lon', lon);
      fd.append('gravita', gravita);
      if (nota.trim()) fd.append('nota', nota.trim());
      fd.append('photo', photo);

      await createReport(fd);
      setNota('');
      setPhoto(null);
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore durante invio segnalazione.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="report-modal-title"
      className="m-auto w-[min(94vw,30rem)] rounded-3xl border border-slate-800 bg-slate-900 p-0 text-slate-100 shadow-2xl"
    >
      <div className="p-5">
        <div className="flex items-center justify-between">
          <h1 id="report-modal-title" className="text-lg font-bold text-white">
            Nuova Segnalazione
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra segnalazione"
            className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Posizione (Snap entro 25m)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const latNum = Number.parseFloat(lat) || 42.3556;
                    const lonNum = Number.parseFloat(lon) || 14.4036;
                    onRequestMapPick({ lat: latNum, lon: lonNum });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Scegli su mappa
                </button>
                <button
                  type="button"
                  onClick={detectGps}
                  disabled={gpsLoading}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-500/30"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  {gpsLoading ? 'GPS...' : 'Usa GPS'}
                </button>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-400">
                Latitudine
                <input
                  type="number"
                  step="any"
                  required
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </label>
              <label className="text-xs text-slate-400">
                Longitudine
                <input
                  type="number"
                  step="any"
                  required
                  value={lon}
                  onChange={(e) => setLon(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </label>
            </div>

            {/* Live Snap-to-Road Preview */}
            <div className="mt-2.5 text-xs">
              {snapLoading ? (
                <span className="text-slate-400">Verifica strada più vicina...</span>
              ) : snapPreview?.snapped && snapPreview.road ? (
                <div className="flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Agganciata a: <strong>{snapPreview.road.nome_via}</strong> ({snapPreview.road.dist_m} m)
                  </span>
                </div>
              ) : snapPreview && !snapPreview.snapped ? (
                <div className="flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-2.5 py-1.5 text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Nessuna strada di Ortona entro 25 m: sposta il pin su una via.</span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Nearby duplicate warning (15m) */}
          {snapPreview?.nearby_reports && snapPreview.nearby_reports.length > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Esiste già una segnalazione entro 15 m
              </p>
              <div className="mt-2 flex items-center gap-2.5">
                <img
                  src={snapPreview.nearby_reports[0].foto_url}
                  alt="Segnalazione vicina"
                  className="h-12 w-12 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-medium text-white">
                    {SEVERITY_LABELS[snapPreview.nearby_reports[0].gravita]} ({snapPreview.nearby_reports[0].dist_m} m)
                  </p>
                  {snapPreview.nearby_reports[0].nota && (
                    <p className="truncate text-slate-300">{snapPreview.nearby_reports[0].nota}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onConfirmExisting(
                      snapPreview.nearby_reports[0].id,
                      snapPreview.nearby_reports[0].road_id
                    )
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  Conferma ({snapPreview.nearby_reports[0].upvotes_count})
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                Se si tratta di un dissesto diverso, puoi comunque inviare una nuova segnalazione qui sotto.
              </p>
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
              Gravità del Dissesto
            </span>
            <div className="mt-2 grid grid-cols-1 gap-2">
              {(Object.keys(SEVERITY_LABELS) as ReportSeverity[]).map((key) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition ${
                    gravita === key
                      ? 'border-emerald-500 bg-emerald-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/50 text-slate-300'
                  }`}
                >
                  <span>{SEVERITY_LABELS[key]}</span>
                  <input
                    type="radio"
                    name="gravita"
                    value={key}
                    checked={gravita === key}
                    onChange={() => setGravita(key)}
                    className="accent-emerald-500"
                  />
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
              Foto Geolocalizzata (Privacy protetta)
              <div className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center hover:border-emerald-500/60">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Anteprima segnalazione"
                    className="aspect-[16/10] w-full rounded-xl object-cover"
                  />
                ) : (
                  <>
                    <Camera className="h-7 w-7 text-emerald-400" />
                    <span className="mt-1.5 text-sm font-medium text-slate-200">
                      Scatta o seleziona una foto
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500">
                      Rimozione automatica EXIF e sfocatura volti/targhe
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </div>
            </label>
          </div>

          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
            Nota breve (opzionale)
            <textarea
              rows={2}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder="Es. Buca profonda vicino al marciapiede..."
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || (snapPreview !== null && !snapPreview.snapped)}
            className="w-full rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-60"
          >
            {submitting ? 'Invio e snap-to-road...' : 'Invia Segnalazione'}
          </button>
        </form>
      </div>
    </dialog>
  );
}
