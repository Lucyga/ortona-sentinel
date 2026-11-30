import { useEffect, useState } from 'react';
import { Camera, LocateFixed, X } from 'lucide-react';
import { createReport } from '../api/client';
import { useModalDialog } from '../hooks/useModalDialog';
import { SEVERITY_LABELS, type ReportSeverity } from '../types';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialCoords: { lat: number; lon: number } | null;
}

export function ReportModal({
  open,
  onClose,
  onSuccess,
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

  useEffect(() => {
    if (initialCoords) {
      setLat(initialCoords.lat.toFixed(6));
      setLon(initialCoords.lon.toFixed(6));
    }
  }, [initialCoords]);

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
        setError('Impossibile rilevare la posizione GPS. Inserisci o verifica le coordinate.');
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
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Posizione GPS (Snap entro 25m)
              </span>
              <button
                type="button"
                onClick={detectGps}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-500/30"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                {gpsLoading ? 'Rilevamento...' : 'Usa GPS'}
              </button>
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
          </div>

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
            disabled={submitting}
            className="w-full rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-60"
          >
            {submitting ? 'Invio e snap-to-road...' : 'Invia Segnalazione'}
          </button>
        </form>
      </div>
    </dialog>
  );
}
