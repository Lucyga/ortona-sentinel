import { useState } from 'react';
import { KeyRound, Mail, X } from 'lucide-react';
import { requestMagicLink, setStoredToken, verifyPin } from '../api/client';
import { useModalDialog } from '../hooks/useModalDialog';
import type { User } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: User) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const dialogRef = useModalDialog(open, onClose);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pin, setPin] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [magicMessage, setMagicMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [devPin, setDevPin] = useState<string | null>(null);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMagicMessage(null);
    setDevLink(null);
    setDevPin(null);

    try {
      const res = await requestMagicLink(email, displayName);
      setCodeSent(true);
      setMagicMessage(res.message);
      if (res.dev_pin) setDevPin(res.dev_pin);
      if (res.dev_magic_link) {
        try {
          const parsed = new URL(res.dev_magic_link);
          setDevLink(`${window.location.origin}${parsed.pathname}${parsed.search}`);
        } catch {
          setDevLink(res.dev_magic_link);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore invio codice di accesso.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyingPin(true);
    setError(null);
    try {
      const res = await verifyPin(email, pin);
      setStoredToken(res.access_token);
      onAuthenticated(res.user);
      setPin('');
      setCodeSent(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Codice PIN non valido.');
    } finally {
      setVerifyingPin(false);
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
          Accedi a Ortona Strade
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
        Inserisci la tua email per ricevere un <strong>codice PIN a 6 cifre</strong> (ideale per l&apos;app installata) e un <strong>Magic Link</strong>.
      </p>

      <form onSubmit={handleRequestCode} className="mt-4 space-y-3">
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

        {!codeSent && (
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

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
        >
          <Mail className="h-4 w-4" />
          {loading
            ? 'Invio in corso...'
            : codeSent
              ? 'Invia nuovo codice / link'
              : 'Invia Codice & Magic Link'}
        </button>
      </form>

      {magicMessage && (
        <div className="mt-3 rounded-xl bg-emerald-500/15 p-3 text-xs text-emerald-300">
          <p>{magicMessage}</p>
          {devPin && (
            <p className="mt-1.5 font-mono text-sm font-bold tracking-widest text-white">
              PIN locale: {devPin}
            </p>
          )}
          {devLink && (
            <a
              href={devLink}
              onClick={(e) => {
                e.preventDefault();
                window.location.assign(devLink);
              }}
              className="mt-1.5 inline-block break-all font-semibold underline text-emerald-200"
            >
              Apri Magic Link (Locale)
            </a>
          )}
        </div>
      )}

      {codeSent && (
        <form onSubmit={handleVerifyPin} className="mt-4 space-y-2.5 border-t border-slate-800 pt-4">
          <label className="block text-xs font-semibold text-slate-300">
            Codice PIN a 6 cifre ricevuto via email
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-center font-mono text-lg font-bold tracking-[0.4em] text-white"
            />
          </label>
          <button
            type="submit"
            disabled={verifyingPin || pin.length !== 6}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            {verifyingPin ? 'Verifica in corso...' : 'Verifica Codice PIN'}
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}
    </dialog>
  );
}
