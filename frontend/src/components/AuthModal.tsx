import { useState } from 'react';
import { Mail, Sparkles, X } from 'lucide-react';
import { quickRegister, requestMagicLink, setStoredToken } from '../api/client';
import { useModalDialog } from '../hooks/useModalDialog';
import type { User } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: User) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const dialogRef = useModalDialog(open, onClose);
  const [mode, setMode] = useState<'quick' | 'magic'>('quick');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [magicMessage, setMagicMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMagicMessage(null);
    setDevLink(null);

    try {
      if (mode === 'quick') {
        const res = await quickRegister(email, displayName);
        setStoredToken(res.access_token);
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await requestMagicLink(email);
        setMagicMessage(res.message);
        if (res.dev_magic_link) setDevLink(res.dev_magic_link);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore di autenticazione.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="auth-modal-title"
      className="m-auto w-[min(92vw,26rem)] rounded-3xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl"
    >
      <div className="flex items-center justify-between">
        <h1 id="auth-modal-title" className="text-lg font-bold text-white">
          Accesso Ortona Strade
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi accesso"
          className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-1 text-xs text-slate-400">
        La mappa è sempre consultabile senza login. Accedi per confermare segnalazioni o gestire i lavori.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
        <button
          type="button"
          onClick={() => setMode('quick')}
          className={`rounded-lg py-1.5 text-xs font-semibold transition ${
            mode === 'quick' ? 'bg-slate-800 text-white' : 'text-slate-400'
          }`}
        >
          Accesso Rapido JWT
        </button>
        <button
          type="button"
          onClick={() => setMode('magic')}
          className={`rounded-lg py-1.5 text-xs font-semibold transition ${
            mode === 'magic' ? 'bg-slate-800 text-white' : 'text-slate-400'
          }`}
        >
          Magic Link
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <label className="block text-xs font-semibold text-slate-300">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nome@esempio.it"
            className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
        </label>

        {mode === 'quick' && (
          <label className="block text-xs font-semibold text-slate-300">
            Nome visualizzato (opzionale)
            <input
              type="text"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Cittadino di Ortona"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </label>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}

        {magicMessage && (
          <div className="rounded-xl bg-emerald-500/15 p-3 text-xs text-emerald-300">
            <p>{magicMessage}</p>
            {devLink && (
              <a
                href={devLink}
                className="mt-2 inline-block break-all font-semibold underline text-emerald-200"
              >
                Apri Magic Link (Dev)
              </a>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
        >
          {mode === 'quick' ? <Sparkles className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
          {loading
            ? 'Attendere...'
            : mode === 'quick'
              ? 'Entra subito'
              : 'Invia Magic Link'}
        </button>
      </form>
    </dialog>
  );
}
