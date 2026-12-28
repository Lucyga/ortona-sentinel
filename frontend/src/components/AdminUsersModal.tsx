import { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle2, Search, Users, X } from 'lucide-react';
import { adminListUsers, adminUpdateUser } from '../api/client';
import { useModalDialog } from '../hooks/useModalDialog';
import type { AdminUserItem, User, UserRole } from '../types';

interface AdminUsersModalProps {
  open: boolean;
  currentUser: User | null;
  onClose: () => void;
}

export function AdminUsersModal({
  open,
  currentUser,
  onClose,
}: AdminUsersModalProps) {
  const dialogRef = useModalDialog(open, onClose);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async (q?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminListUsers(q);
      setUsers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore caricamento utenti.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      loadUsers(query);
    }
  }, [open, loadUsers]);

  const handleRoleChange = async (userId: number, role: UserRole) => {
    setError(null);
    try {
      const updated = await adminUpdateUser(userId, { role });
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore aggiornamento ruolo.');
    }
  };

  const handleToggleActive = async (target: AdminUserItem) => {
    setError(null);
    try {
      const updated = await adminUpdateUser(target.id, { is_active: !target.is_active });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore aggiornamento stato.');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="admin-users-title"
      className="m-auto w-[min(95vw,38rem)] rounded-3xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-blue-400" />
          <h1 id="admin-users-title" className="text-lg font-bold text-white">
            Gestione Utenti
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi gestione utenti"
          className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadUsers(query);
        }}
        className="mt-4 flex gap-2"
      >
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca per email o nome..."
            className="w-full bg-transparent text-sm text-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700"
        >
          Cerca
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}

      <div className="mt-4 max-h-[55dvh] space-y-2.5 overflow-y-auto pr-1">
        {loading ? (
          <p className="py-8 text-center text-xs text-slate-400">Caricamento utenti...</p>
        ) : users.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">Nessun utente trovato.</p>
        ) : (
          users.map((u) => {
            const isSelf = currentUser?.id === u.id;
            return (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-white">
                      {u.display_name || u.email}
                    </p>
                    {!u.is_active && (
                      <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-300">
                        SOSPESO
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-slate-400">
                    {u.email} • {u.reports_count} segnalazioni
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Ruolo per ${u.email}`}
                    disabled={isSelf}
                    value={u.role}
                    onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <option value="citizen">Cittadino</option>
                    <option value="moderator">Moderatore</option>
                    <option value="admin">Admin</option>
                  </select>

                  <button
                    type="button"
                    disabled={isSelf}
                    onClick={() => handleToggleActive(u)}
                    title={u.is_active ? 'Sospendi utente' : 'Riattiva utente'}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40 ${
                      u.is_active
                        ? 'bg-red-500/15 text-red-300 hover:bg-red-500/25'
                        : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    }`}
                  >
                    {u.is_active ? (
                      <>
                        <Ban className="h-3.5 w-3.5" />
                        Blocca
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Riattiva
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </dialog>
  );
}
