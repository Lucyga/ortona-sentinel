import { CheckCircle2, Hammer, MapPin, ThumbsUp, Trash2, X } from 'lucide-react';
import {
  ROAD_COMPETENCE_META,
  ROAD_STATUS_META,
  SEVERITY_LABELS,
  type RoadDetail,
  type User,
} from '../types';
import { BeforeAfterSlider } from './BeforeAfterSlider';

interface RoadBottomSheetProps {
  road: RoadDetail | null;
  loading: boolean;
  user: User | null;
  onClose: () => void;
  onUpvote: (reportId: number) => void;
  onDeleteReport: (reportId: number) => void;
  onFocusReport: (lat: number, lon: number) => void;
  onOpenAdminModal: () => void;
}

export function RoadBottomSheet({
  road,
  loading,
  user,
  onClose,
  onUpvote,
  onDeleteReport,
  onFocusReport,
  onOpenAdminModal,
}: RoadBottomSheetProps) {
  if (!road && !loading) return null;

  const statusMeta = road ? ROAD_STATUS_META[road.stato_attuale] : null;
  const competenceMeta = road ? ROAD_COMPETENCE_META[road.competenza] : null;

  return (
    <section
      aria-label="Dettagli strada"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-2xl rounded-t-3xl border border-slate-800 bg-slate-900/95 shadow-2xl backdrop-blur-md transition-transform"
    >
      <div className="flex justify-center pt-2.5 pb-1">
        <div className="h-1.5 w-12 rounded-full bg-slate-700" />
      </div>

      <div className="max-h-[72dvh] overflow-y-auto px-4 pb-6 pt-2">
        {loading && !road ? (
          <div className="py-10 text-center text-sm text-slate-400">
            Caricamento dati stradali...
          </div>
        ) : (
          road &&
          statusMeta &&
          competenceMeta && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-white">{road.nome_via}</h2>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${competenceMeta.badgeClass}`}
                    >
                      {competenceMeta.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Tipologia: <span className="capitalize text-slate-300">{road.tipologia}</span> •
                    Lunghezza: <span className="text-slate-300">{road.lunghezza_m} m</span> • Indice
                    gravità:{' '}
                    <span className="font-semibold text-slate-200">{road.indice_gravita}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Chiudi pannello strada"
                  className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {(user?.role === 'admin' || user?.role === 'moderator') && (
                <button
                  type="button"
                  onClick={onOpenAdminModal}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
                >
                  <Hammer className="h-4 w-4" />
                  Aggiorna Stato Lavori / Carica Foto Ripristino
                </button>
              )}

              {road.work_updates.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Timeline Lavori (Prima / Dopo)
                  </h3>
                  <div className="mt-2.5 space-y-3">
                    {road.work_updates.map((wu) => (
                      <div
                        key={wu.id}
                        className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {ROAD_STATUS_META[wu.stato_nuovo].label}
                          </span>
                          <span className="text-slate-500">
                            {new Date(wu.created_at).toLocaleDateString('it-IT')}
                          </span>
                        </div>
                        {wu.descrizione && (
                          <p className="mt-1.5 text-sm text-slate-200">{wu.descrizione}</p>
                        )}
                        {wu.foto_prima_url && wu.foto_dopo_url && (
                          <div className="mt-2.5">
                            <BeforeAfterSlider
                              beforeUrl={wu.foto_prima_url}
                              afterUrl={wu.foto_dopo_url}
                              alt={road.nome_via}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Segnalazioni dei Cittadini ({road.reports.length})
                </h3>
                {road.reports.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-slate-800 p-4 text-center text-sm text-slate-400">
                    Nessuna segnalazione attiva su questo tratto.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-3">
                    {road.reports.map((rep, idx) => (
                      <article
                        key={rep.id}
                        className="flex gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-3"
                      >
                        <img
                          src={rep.foto_url}
                          alt={SEVERITY_LABELS[rep.gravita]}
                          className="h-24 w-24 shrink-0 rounded-xl object-cover bg-slate-800"
                          loading="lazy"
                        />
                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-amber-300">
                                #{idx + 1} · {SEVERITY_LABELS[rep.gravita]}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {new Date(rep.created_at).toLocaleDateString('it-IT')}
                              </span>
                            </div>
                            {rep.nota && (
                              <p className="mt-1 line-clamp-2 text-sm text-slate-200">{rep.nota}</p>
                            )}
                            <button
                              type="button"
                              onClick={() => onFocusReport(rep.lat, rep.lon)}
                              className="mt-1 inline-flex items-center gap-1 rounded-md bg-slate-800/80 px-1.5 py-0.5 text-[11px] text-sky-300 hover:bg-slate-700"
                            >
                              <MapPin className="h-3 w-3" />
                              Centra punto (snap {rep.snap_distance_m} m)
                            </button>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-[11px] uppercase tracking-wide text-slate-400">
                              Stato: {rep.stato.replace('_', ' ')}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {(user?.role === 'admin' || user?.role === 'moderator') && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteReport(rep.id)}
                                  title="Elimina segnalazione spam"
                                  aria-label="Elimina segnalazione spam"
                                  className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 px-2 py-1 text-xs font-semibold text-red-300 hover:bg-red-500/25"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Spam
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={rep.user_has_upvoted || rep.stato === 'risolta'}
                                onClick={() => onUpvote(rep.id)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                  rep.user_has_upvoted
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-50'
                                }`}
                              >
                                <ThumbsUp className="h-3.5 w-3.5" />
                                {rep.user_has_upvoted ? 'Confermata' : 'Conferma'} ({rep.upvotes_count})
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </>
          )
        )}
      </div>
    </section>
  );
}
