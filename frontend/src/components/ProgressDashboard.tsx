import { AlertTriangle, CheckCircle2, Construction, MapIcon, X } from 'lucide-react';
import type { StatsData } from '../types';
import { BeforeAfterSlider } from './BeforeAfterSlider';

interface ProgressDashboardProps {
  stats: StatsData | null;
  loading: boolean;
  onClose: () => void;
  onSelectRoad: (roadId: number) => void;
}

export function ProgressDashboard({
  stats,
  loading,
  onClose,
  onSelectRoad,
}: ProgressDashboardProps) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-slate-950 text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
        <div>
          <h1 className="text-lg font-bold text-white">Migliorie giorno per giorno</h1>
          <p className="text-xs text-slate-400">
            Monitoraggio e ripristini nel Comune di Ortona
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Torna alla mappa"
          className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto max-w-3xl space-y-6">
          {loading || !stats ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Caricamento statistiche in tempo reale...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <MapIcon className="h-5 w-5 text-sky-400" />
                  <p className="mt-2 text-2xl font-bold text-white">{stats.km_monitorati} km</p>
                  <p className="text-xs text-slate-400">
                    Strade monitorate ({stats.strade_totali} tratti)
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                  <p className="mt-2 text-2xl font-bold text-white">{stats.segnalazioni_attive}</p>
                  <p className="text-xs text-slate-400">Segnalazioni attive</p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <Construction className="h-5 w-5 text-blue-400" />
                  <p className="mt-2 text-2xl font-bold text-white">
                    {stats.tratti_in_lavorazione}
                  </p>
                  <p className="text-xs text-slate-400">Cantieri in corso</p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  <p className="mt-2 text-2xl font-bold text-white">{stats.tratti_ripristinati}</p>
                  <p className="text-xs text-slate-400">Tratti ripristinati</p>
                </div>
              </div>

              <section>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                  Galleria Prima &amp; Dopo
                </h2>
                {stats.before_after_gallery.length === 0 ? (
                  <div className="mt-3 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
                    Nessun intervento con foto Prima/Dopo ancora registrato. Appena l&apos;amministrazione
                    completerà i primi ripristini appariranno qui!
                  </div>
                ) : (
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    {stats.before_after_gallery.map((item) => (
                      <article
                        key={item.id}
                        className="rounded-2xl border border-slate-800 bg-slate-900 p-3.5"
                      >
                        <BeforeAfterSlider
                          beforeUrl={item.foto_prima_url}
                          afterUrl={item.foto_dopo_url}
                          alt={item.nome_via}
                        />
                        <div className="mt-3 flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-semibold text-white">{item.nome_via}</h3>
                            {item.descrizione && (
                              <p className="mt-0.5 text-xs text-slate-400">{item.descrizione}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectRoad(item.road_id);
                              onClose();
                            }}
                            className="shrink-0 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-slate-700"
                          >
                            Vedi via
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
