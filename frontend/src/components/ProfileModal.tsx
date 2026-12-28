import { useEffect, useState } from 'react';
import { Check, LogOut, MapPin, Shield, X } from 'lucide-react';
import { fetchMyReports, updateMyProfile } from '../api/client';
import { useModalDialog } from '../hooks/useModalDialog';
import { SEVERITY_LABELS, type MyReportItem, type User } from '../types';

interface ProfileModalProps {
  open: boolean;
  user: User | null;
  onClose: () => void;
  onUpdated: (user: User) => void;
  onLogout: () => void;
  onSelectRoad: (roadId: number) => void;
}

const ROLE_LABELS: Record<User['role'], string> = {
  citizen: 'Cittadino',
  moderator: 'Moderatore',
  admin: 'Amministratore',
};

export function ProfileModal({
  open,
  user,
  onClose,
  onUpdated,
  onLogout,
  onSelectRoad,
}: ProfileModalProps) {
  const dialogRef = useModalDialog(open, onClose);
  const [displayName, setDisplayName] = useState('');
  const [reports, setReports] = useState<MyReportItem[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    setDisplayName(user.display_name || '');
    setSavedMsg(null);
    setLoadingReports(true);
    fetchMyReports()
      .then(setReports)
      .catch(() => setReports([]))
      .finally(() => setLoadingReports(false));
  }, [open, user]);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const updated = await updateMyProfile(displayName.trim());
      onUpdated(updated);
      setSavedMsg('Nome aggiornato!');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="profile-modal-title"
      className="m-auto w-[min(94vw,30rem)] rounded-3xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 id="profile-modal-title" className="text-lg font-bold text-white">
            Il mio profilo
          </h1>
          <p className="text-xs text-slate-400">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi profilo"
          className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
          <Shield className="h-4 w-4" />
          Ruolo: {ROLE_LABELS[user.role]}
        </span>
        <button
          type="button"
          onClick={() => {
            onLogout();
            onClose();
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-700"
        >
          <LogOut className="h-3.5 w-3.5" />
          Esci
        </button>
      </div>

      <form onSubmit={handleSave} className="mt-4 flex gap-2">
        <input
          type="text"
          required
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Nome visualizzato"
          aria-label="Nome visualizzato"
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
        >
          <Check className="h-3.5 w-3.5" />
          Salva
        </button>
      </form>
      {savedMsg && <p className="mt-1.5 text-xs text-emerald-400">{savedMsg}</p>}

      <div className="mt-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Le mie segnalazioni ({reports.length})
        </h2>
        <div className="mt-2 max-h-60 space-y-2 overflow-y-auto pr-1">
          {loadingReports ? (
            <p className="py-4 text-center text-xs text-slate-400">Caricamento...</p>
          ) : reports.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-400">
              Non hai ancora inviato segnalazioni.
            </p>
          ) : (
            reports.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => {
                  onSelectRoad(rep.road_id);
                  onClose();
                }}
                className="flex w-full items-center gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-2.5 text-left hover:bg-slate-800/70"
              >
                <img
                  src={rep.foto_url}
                  alt={rep.nome_via}
                  className="h-12 w-12 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{rep.nome_via}</p>
                  <p className="text-xs text-amber-300">
                    {SEVERITY_LABELS[rep.gravita]} • {rep.stato.replace('_', ' ')}
                  </p>
                </div>
                <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))
          )}
        </div>
      </div>
    </dialog>
  );
}
