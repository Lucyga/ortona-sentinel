import { useState } from 'react';
import { Mail, X } from 'lucide-react';
import { requestMagicLink } from '../api/client';
import { useModalDialog } from '../hooks/useModalDialog';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const dialogRef = useModalDialog(open, onClose);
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
      const res = await requestMagicLink(email, displayName);
      setMagicMessage(res.message);
      if (res.dev_magic_link) {
        try {
          const parsed = new URL(res.dev_magic_link);
          setDevLink(`${window.location.origin}${parsed.pathname}${parsed.search}`);
        } catch {
          setDevLink(res.dev_magic_link);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore invio Magic Link.');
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
          Accedi con Magic Link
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

      <p className="mt-1.5 text-xs text-slate-400">
        La mappa è sempre consultabile liberamente. Per inviare o confermare segnalazioni ricevi un link sicuro via email (senza password).
      </p>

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
                onClick={(e) => {
                  e.preventDefault();
                  window.location.assign(devLink);
                }}
                className="mt-2 inline-block break-all font-semibold underline text-emerald-200"
              >
                Apri Magic Link (Locale)
              </a>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
        >
          <Mail className="h-4 w-4" />
          {loading ? 'Invio in corso...' : 'Invia Magic Link'}
        </button>
      </form>
    </dialog>
  );
}
