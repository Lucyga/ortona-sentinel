import { useEffect, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { adminUpdateRoadStatus } from '../api/client';
import { useModalDialog } from '../hooks/useModalDialog';
import {
  ROAD_COMPETENCE_META,
  type RoadCompetence,
  type RoadStatus,
} from '../types';

interface AdminWorkModalProps {
  open: boolean;
  roadId: number | null;
  roadName: string;
  currentCompetence: RoadCompetence;
  onClose: () => void;
  onSuccess: () => void;
}

export function AdminWorkModal({
  open,
  roadId,
  roadName,
  currentCompetence,
  onClose,
  onSuccess,
}: AdminWorkModalProps) {
  const dialogRef = useModalDialog(open, onClose);
  const [statoNuovo, setStatoNuovo] = useState<RoadStatus>('in_lavorazione');
  const [competenza, setCompetenza] = useState<RoadCompetence>(currentCompetence);
  const [descrizione, setDescrizione] = useState('');
  const [fotoDopo, setFotoDopo] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCompetenza(currentCompetence);
  }, [currentCompetence, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roadId) return;
    setSubmitting(true);
    setError(null);

    try {
      const fd = new FormData();
      fd.append('stato_nuovo', statoNuovo);
      fd.append('competenza', competenza);
      if (descrizione.trim()) fd.append('descrizione', descrizione.trim());
      if (fotoDopo) fd.append('foto_dopo', fotoDopo);

      await adminUpdateRoadStatus(roadId, fd);
      setDescrizione('');
      setFotoDopo(null);
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore aggiornamento lavori.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="admin-modal-title"
      className="m-auto w-[min(92vw,28rem)] rounded-3xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl"
    >
      <div className="flex items-center justify-between">
        <h1 id="admin-modal-title" className="text-lg font-bold text-white">
          Aggiorna Lavori — {roadName}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi pannello admin"
          className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Nuovo Stato Strada
          <select
            value={statoNuovo}
            onChange={(e) => setStatoNuovo(e.target.value as RoadStatus)}
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          >
            <option value="in_lavorazione">In lavorazione (Cantiere aperto)</option>
            <option value="ripristinato">Ripristinato (Lavoro completato)</option>
            <option value="ottimo">Ottimo</option>
          </select>
        </label>

        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Competenza Ente
          <select
            value={competenza}
            onChange={(e) => setCompetenza(e.target.value as RoadCompetence)}
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          >
            {(Object.keys(ROAD_COMPETENCE_META) as RoadCompetence[]).map((key) => (
              <option key={key} value={key}>
                {ROAD_COMPETENCE_META[key].label}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Descrizione intervento
          <textarea
            rows={2}
            value={descrizione}
            onChange={(e) => setDescrizione(e.target.value)}
            placeholder="Es. Riasfaltatura completa tratto nord..."
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
        </label>

        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Foto Lavoro Finito (&quot;Dopo&quot;)
          <div className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950 px-3 py-3 text-sm text-slate-300 hover:border-blue-500">
            <Camera className="h-4 w-4 text-blue-400" />
            <span>{fotoDopo ? fotoDopo.name : 'Carica foto post-intervento'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setFotoDopo(e.target.files?.[0] ?? null)}
              className="sr-only"
            />
          </div>
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-2xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-60"
        >
          {submitting ? 'Salvataggio...' : 'Salva Aggiornamento'}
        </button>
      </form>
    </dialog>
  );
}
