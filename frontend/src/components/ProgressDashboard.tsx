import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Construction,
  MapIcon,
  Trophy,
  X,
} from 'lucide-react';
import { fetchLeaderboard } from '../api/client';
import type { LeaderboardEntry, StatsData } from '../types';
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
  const [tab, setTab] = useState<'stats' | 'leaderboard'>('stats');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  useEffect(() => {
    if (tab !== 'leaderboard') return;
    setLbLoading(true);
    fetchLeaderboard()
      .then(setLeaderboard)
      .catch(() => setLeaderboard([]))
      .finally(() => setLbLoading(false));
  }, [tab]);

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

      <div className="border-b border-slate-800 px-4 py-2.5">
        <div className="mx-auto grid max-w-3xl grid-cols-2 gap-2 rounded-xl bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setTab('stats')}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'stats' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Statistiche &amp; Prima/Dopo
          </button>
          <button
            type="button"
            onClick={() => setTab('leaderboard')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'leaderboard'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            Classifica Cittadini
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto max-w-3xl space-y-6">
          {tab === 'leaderboard' ? (
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                  Top 20 Sentinelle di Ortona
                </h2>
                <span className="text-xs text-slate-400">
                  +10 pt segnalazione • +5 pt conferma ricevuta • +20 pt ripristino
                </span>
              </div>

              {lbLoading ? (
                <div className="py-16 text-center text-sm text-slate-400">
                  Caricamento classifica...
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
                  Nessun cittadino ancora in classifica. Invia una segnalazione per guadagnare i primi punti!
                </div>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {leaderboard.map((entry) => (
                    <div
                      key={`${entry.rank}-${entry.display_name}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-sm font-bold text-amber-300">
                          {entry.rank <= 3
                            ? ['🥇', '🥈', '🥉'][entry.rank - 1]
                            : `#${entry.rank}`}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">
                            {entry.display_name}
                          </p>
                          <p className="text-xs text-slate-400">
                            Liv. {entry.level} · {entry.level_name} • {entry.reports_count}{' '}
                            segnalazioni
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-xl bg-emerald-500/15 px-3 py-1 text-sm font-bold text-emerald-300">
                        {entry.civic_points} pt
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : loading || !stats ? (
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
