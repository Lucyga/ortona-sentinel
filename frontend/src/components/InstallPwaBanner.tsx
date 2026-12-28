import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'ortona_pwa_install_dismissed';

export function InstallPwaBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    if (localStorage.getItem(DISMISS_KEY) === '1') return;

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    setIsIos(iosDevice);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    // On iOS Safari (no beforeinstallprompt) or mobile browsers, show the invite after initial load
    const timer = setTimeout(() => {
      if (iosDevice || window.innerWidth < 768) {
        setVisible(true);
      }
    }, 1200);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      clearTimeout(timer);
    };
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setVisible(false);
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setVisible(false);
    }
    setDeferredPrompt(null);
  };

  return (
    <aside
      aria-label="Installa applicazione"
      className="fixed inset-x-0 bottom-22 z-25 mx-auto w-[min(94vw,26rem)] rounded-2xl border border-emerald-500/40 bg-slate-900/95 p-3.5 shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-start gap-3">
        <img
          src="/pwa-192x192.png"
          alt="Icona Ortona Strade"
          className="h-11 w-11 shrink-0 rounded-xl border border-slate-700"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Installa Ortona Strade</h2>
              <p className="text-[11px] text-slate-300">
                Aggiungila alla schermata Home per usarla come una vera app.
              </p>
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Chiudi invito installazione"
              className="rounded-full p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {deferredPrompt ? (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleInstall}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Download className="h-3.5 w-3.5" />
                Installa App
              </button>
              <button
                type="button"
                onClick={dismiss}
                className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white"
              >
                Non ora
              </button>
            </div>
          ) : isIos ? (
            <p className="mt-2 inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-slate-200">
              Tocca <Share className="inline h-3.5 w-3.5 text-sky-400" /> <strong>Condividi</strong> e poi{' '}
              <strong>Aggiungi a schermata Home</strong>.
            </p>
          ) : (
            <p className="mt-2 rounded-xl bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-slate-300">
              Apri il menu del browser (<strong>⋮</strong>) e seleziona{' '}
              <strong>Installa app</strong> / <strong>Aggiungi a schermata Home</strong>.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
