import { useEffect, useState } from 'react';
import { Award, Check, EyeOff, LogOut, MapPin, Shield, Trophy, X } from 'lucide-react';
import { fetchMyGamification, fetchMyReports, updateMyProfile } from '../api/client';
import { useModalDialog } from '../hooks/useModalDialog';
import {
  SEVERITY_LABELS,
  type GamificationData,
  type MyReportItem,
  type User,
} from '../types';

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
  const [optOut, setOptOut] = useState(false);
  const [gamification, setGamification] = useState<GamificationData | null>(null);
  const [reports, setReports] = useState<MyReportItem[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    setDisplayName(user.display_name || '');
    setOptOut(user.leaderboard_opt_out);
    setSavedMsg(null);
    setLoadingReports(true);
    Promise.all([fetchMyGamification(), fetchMyReports()])
      .then(([gam, reps]) => {
        setGamification(gam);
        setReports(reps);
      })
      .catch(() => {})
      .finally(() => setLoadingReports(false));
  }, [open, user]);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const updated = await updateMyProfile({ display_name: displayName.trim() });
      onUpdated(updated);
      setSavedMsg('Nome aggiornato!');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOptOut = async () => {
    const next = !optOut;
    setOptOut(next);
    try {
      const updated = await updateMyProfile({ leaderboard_opt_out: next });
      onUpdated(updated);
    } catch {
      setOptOut(!next);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="profile-modal-title"
      className="m-auto w-[min(94vw,32rem)] rounded-3xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl"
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

      {/* Gamification Level & Progress */}
      {gamification && (
        <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-amber-400" />
              <div>
                <p className="text-sm font-bold text-white">
                  Livello {gamification.level} · {gamification.level_name}
                </p>
                <p className="text-[11px] text-slate-300">
                  {gamification.next_level_name
                    ? `Prossimo livello: ${gamification.next_level_name} (${gamification.next_level_points} pt)`
                    : 'Livello massimo raggiunto!'}
                </p>
              </div>
            </div>
            <span className="rounded-xl bg-slate-950/80 px-2.5 py-1 text-sm font-bold text-emerald-300">
              {gamification.civic_points} pt
            </span>
          </div>

          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-950">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all"
              style={{ width: `${gamification.progress_pct}%` }}
            />
          </div>

          <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {gamification.badges.map((b) => (
              <div
                key={b.id}
                className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                  b.unlocked
                    ? 'border-amber-500/40 bg-slate-900/90 text-white'
                    : 'border-slate-800 bg-slate-950/40 text-slate-500 opacity-60'
                }`}
              >
                <Award
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    b.unlocked ? 'text-amber-400' : 'text-slate-600'
                  }`}
                />
                <div className="min-w-0">
                  <p className="font-semibold leading-tight">{b.title}</p>
                  <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
                    {b.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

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

      {user.role !== 'admin' && (
        <label className="mt-3 flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <EyeOff className="h-3.5 w-3.5 text-slate-400" />
            Nascondi il mio nome dalla classifica pubblica
          </span>
          <input
            type="checkbox"
            checked={optOut}
            onChange={handleToggleOptOut}
            className="accent-emerald-500"
          />
        </label>
      )}

      <div className="mt-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Le mie segnalazioni ({reports.length})
        </h2>
        <div className="mt-2 max-h-48 space-y-2 overflow-y-auto pr-1">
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
