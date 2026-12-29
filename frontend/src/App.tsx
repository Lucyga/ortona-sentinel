import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  LogIn,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  fetchMe,
  fetchReportsGeoJson,
  fetchRoadDetail,
  fetchRoads,
  fetchStats,
  getStoredToken,
  moderatorDeleteReport,
  setStoredToken,
  upvoteReport,
  verifyMagicLink,
} from './api/client';
import { AdminUsersModal } from './components/AdminUsersModal';
import { AdminWorkModal } from './components/AdminWorkModal';
import { AuthModal } from './components/AuthModal';
import { InstallPwaBanner } from './components/InstallPwaBanner';
import { MapView } from './components/MapView';
import { ProfileModal } from './components/ProfileModal';
import { ProgressDashboard } from './components/ProgressDashboard';
import { ReportModal } from './components/ReportModal';
import { RoadBottomSheet } from './components/RoadBottomSheet';
import {
  ROAD_COMPETENCE_META,
  type ReportGeoJsonCollection,
  type RoadCompetence,
  type RoadDetail,
  type RoadFeatureCollection,
  type RoadStatus,
  type StatsData,
  type User,
} from './types';

export default function App() {
  const [roads, setRoads] = useState<RoadFeatureCollection | null>(null);
  const [reportsGeoJson, setReportsGeoJson] = useState<ReportGeoJsonCollection | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [competenceFilter, setCompetenceFilter] = useState<RoadCompetence | ''>('');
  const [statusFilter, setStatusFilter] = useState<RoadStatus | ''>('');

  const [selectedRoadId, setSelectedRoadId] = useState<number | null>(null);
  const [roadDetail, setRoadDetail] = useState<RoadDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [flyToTarget, setFlyToTarget] = useState<{
    lat: number;
    lon: number;
    zoom?: number;
    ts: number;
  } | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [pickMode, setPickMode] = useState(false);
  const [pickedLocation, setPickedLocation] = useState<{ lat: number; lon: number } | null>(null);

  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [usersOpen, setUsersOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  const [stats, setStats] = useState<StatsData | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const mapAbortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadMapData = useCallback(
    async (
      comp: RoadCompetence | '' = competenceFilter,
      stato: RoadStatus | '' = statusFilter
    ) => {
      mapAbortRef.current?.abort();
      const controller = new AbortController();
      mapAbortRef.current = controller;

      try {
        const [roadsData, reportsData] = await Promise.all([
          fetchRoads(
            {
              competenza: comp || undefined,
              stato: stato || undefined,
            },
            controller.signal
          ),
          fetchReportsGeoJson(controller.signal),
        ]);
        setRoads(roadsData);
        setReportsGeoJson(reportsData);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        console.error('Errore caricamento mappa:', err);
      }
    },
    [competenceFilter, statusFilter]
  );

  const loadRoadDetail = useCallback(
    async (roadId: number) => {
      setSelectedRoadId(roadId);
      setDetailLoading(true);
      try {
        const detail = await fetchRoadDetail(roadId);
        setRoadDetail(detail);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Errore caricamento strada');
      } finally {
        setDetailLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadMapData();
  }, [loadMapData]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const magicToken = params.get('magic_token');
    if (magicToken) {
      verifyMagicLink(magicToken)
        .then((res) => {
          setStoredToken(res.access_token);
          setUser(res.user);
          window.history.replaceState({}, '', '/');
          showToast(`Benvenuto, ${res.user.display_name || res.user.email}!`);
        })
        .catch(() => showToast('Magic link non valido o scaduto.'));
      return;
    }

    if (getStoredToken()) {
      fetchMe()
        .then(setUser)
        .catch(() => setStoredToken(null));
    }
  }, [showToast]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!roads || q.length < 2) return [];
    const seen = new Set<string>();
    const matches: RoadFeatureCollection['features'] = [];
    for (const f of roads.features) {
      const name = f.properties.nome_via;
      if (!name || name === 'Strada senza nome') continue;
      if (name.toLowerCase().includes(q)) {
        const key = `${name}-${f.properties.competenza}`;
        if (!seen.has(key)) {
          seen.add(key);
          matches.push(f);
          if (matches.length >= 8) break;
        }
      }
    }
    return matches;
  }, [roads, searchQuery]);

  const handleSelectSearchFeature = (feature: RoadFeatureCollection['features'][number]) => {
    const coords = feature.geometry.coordinates;
    if (coords.length > 0) {
      const mid = coords[Math.floor(coords.length / 2)];
      setFlyToTarget({ lon: mid[0], lat: mid[1], zoom: 16.5, ts: Date.now() });
    }
    setSearchFocused(false);
    setSearchQuery(feature.properties.nome_via);
    loadRoadDetail(feature.properties.id);
  };

  const handleOpenReport = () => {
    if (!user) {
      setAuthOpen(true);
      showToast('Accedi con Magic Link per inviare una segnalazione.');
      return;
    }
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          setUserLocation(coords);
          setPickedLocation(coords);
          setFlyToTarget({ ...coords, zoom: 16, ts: Date.now() });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 6000 }
      );
    }
    setReportOpen(true);
  };

  const handleOpenDashboard = async () => {
    setDashboardOpen(true);
    setStatsLoading(true);
    try {
      const data = await fetchStats();
      setStats(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Errore caricamento statistiche');
    } finally {
      setStatsLoading(false);
    }
  };

  const handleUpvote = async (reportId: number, openRoadId?: number) => {
    if (!user) {
      setAuthOpen(true);
      showToast('Accedi rapidamente per confermare la segnalazione.');
      return;
    }
    try {
      await upvoteReport(reportId);
      showToast('Segnalazione confermata!');
      setReportOpen(false);
      const targetRoadId = openRoadId ?? selectedRoadId;
      if (targetRoadId) {
        await loadRoadDetail(targetRoadId);
      }
      await loadMapData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Impossibile confermare');
    }
  };

  const handleDeleteReport = async (reportId: number) => {
    try {
      await moderatorDeleteReport(reportId);
      showToast('Segnalazione rimossa.');
      if (selectedRoadId) {
        await loadRoadDetail(selectedRoadId);
      }
      await loadMapData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Errore rimozione segnalazione');
    }
  };

  const handleLogout = () => {
    setStoredToken(null);
    setUser(null);
    showToast('Disconnesso.');
  };

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-slate-950">
      <MapView
        roads={roads}
        reportsGeoJson={reportsGeoJson}
        selectedRoadId={selectedRoadId}
        selectedRoadReports={roadDetail?.reports}
        onSelectRoad={loadRoadDetail}
        userLocation={userLocation}
        flyToTarget={flyToTarget}
        pickMode={pickMode}
        pickedLocation={pickedLocation}
        onPickLocation={setPickedLocation}
      />

      {/* Top Floating Bar */}
      {!pickMode && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-20 p-3 sm:p-4">
          <div className="mx-auto flex max-w-2xl items-start gap-2">
            <div className="pointer-events-auto relative flex-1">
              <div className="flex items-center gap-2 rounded-2xl border border-slate-800/90 bg-slate-900/95 px-3 py-2 shadow-xl backdrop-blur-md">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Cerca via a Ortona..."
                  aria-label="Cerca via a Ortona"
                  className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Pulisci ricerca"
                    className="rounded-full p-0.5 text-slate-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Autocomplete Dropdown */}
              {searchFocused && searchResults.length > 0 && (
                <ul
                  role="listbox"
                  className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-md"
                >
                  {searchResults.map((feat) => (
                    <li key={feat.id}>
                      <button
                        type="button"
                        onMouseDown={() => handleSelectSearchFeature(feat)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm text-slate-100 hover:bg-slate-800"
                      >
                        <span className="truncate font-medium">{feat.properties.nome_via}</span>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {ROAD_COMPETENCE_META[feat.properties.competenza]?.label ?? 'Comunale'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => setUsersOpen(true)}
                aria-label="Gestione Utenti"
                className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-800/90 bg-slate-900/95 px-3 py-2.5 text-xs font-semibold text-blue-300 shadow-xl backdrop-blur-md hover:bg-slate-800"
              >
                <Users className="h-4 w-4" />
                <span className="hidden sm:inline">Utenti</span>
              </button>
            )}

            <button
              type="button"
              onClick={user ? () => setProfileOpen(true) : () => setAuthOpen(true)}
              aria-label={user ? 'Il mio profilo' : 'Accedi'}
              className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-800/90 bg-slate-900/95 px-3.5 py-2.5 text-xs font-semibold text-slate-100 shadow-xl backdrop-blur-md hover:bg-slate-800"
            >
              {user ? (
                <>
                  {(user.role === 'admin' || user.role === 'moderator') && (
                    <ShieldCheck className="h-4 w-4 text-blue-400" />
                  )}
                  <UserIcon className="h-4 w-4 text-emerald-400" />
                  <span className="hidden sm:inline">{user.display_name || user.email}</span>
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4 text-emerald-400" />
                  <span>Accedi</span>
                </>
              )}
            </button>
          </div>

          {/* Status & Competence Filter Bar */}
          <div className="mx-auto mt-2 flex max-w-2xl flex-wrap items-center justify-between gap-2 px-1">
            <div className="pointer-events-auto flex flex-wrap gap-1.5">
              {(
                [
                  { value: '', label: 'Tutte', dot: 'bg-slate-400' },
                  { value: 'critico', label: 'Critiche', dot: 'bg-red-500' },
                  { value: 'usurato', label: 'Usurate', dot: 'bg-amber-500' },
                  { value: 'in_lavorazione', label: 'Lavori', dot: 'bg-blue-500' },
                  { value: 'ripristinato', label: 'Ripristinate', dot: 'bg-emerald-500' },
                ] as const
              ).map((item) => {
                const active = statusFilter === item.value;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      const next = item.value as RoadStatus | '';
                      setStatusFilter(next);
                      loadMapData(competenceFilter, next);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium backdrop-blur transition ${
                      active
                        ? 'border-emerald-500 bg-slate-900 text-white shadow'
                        : 'border-slate-800 bg-slate-900/85 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <select
              aria-label="Filtra per competenza stradale"
              value={competenceFilter}
              onChange={(e) => {
                const val = e.target.value as RoadCompetence | '';
                setCompetenceFilter(val);
                loadMapData(val, statusFilter);
              }}
              className="pointer-events-auto rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-[11px] font-semibold text-slate-200 backdrop-blur focus:outline-none"
            >
              <option value="">Tutte le competenze</option>
              {(Object.keys(ROAD_COMPETENCE_META) as RoadCompetence[]).map((key) => (
                <option key={key} value={key}>
                  {ROAD_COMPETENCE_META[key].label}
                </option>
              ))}
            </select>
          </div>
        </header>
      )}

      {/* Map Pick Mode Banner */}
      {pickMode && (
        <div className="fixed inset-x-0 bottom-6 z-30 mx-auto flex max-w-md flex-col gap-2.5 px-4">
          <div className="rounded-2xl border border-emerald-500/50 bg-slate-900/95 p-3.5 text-center shadow-2xl backdrop-blur-md">
            <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-300">
              <MapPin className="h-4 w-4" />
              Tocca la mappa o trascina il pin sulla strada da segnalare
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPickMode(false);
                  setReportOpen(true);
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Check className="h-4 w-4" />
                Conferma posizione
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickMode(false);
                  setReportOpen(true);
                }}
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
              >
                Annulla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PWA Install Prompt */}
      {!selectedRoadId && !pickMode && <InstallPwaBanner />}

      {/* Bottom Floating Navigation & Central "+" CTA */}
      {!selectedRoadId && !pickMode && (
        <nav
          aria-label="Azioni principali"
          className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex items-center justify-center px-4"
        >
          <div className="pointer-events-auto flex items-center gap-4 rounded-full border border-slate-800 bg-slate-900/95 px-5 py-2 shadow-2xl backdrop-blur-md">
            <button
              type="button"
              onClick={handleOpenDashboard}
              className="flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <BarChart3 className="h-4 w-4 text-emerald-400" />
              <span>Progressi</span>
            </button>

            <button
              type="button"
              onClick={handleOpenReport}
              aria-label="Segnala buca o dissesto"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30 transition hover:scale-105 hover:bg-emerald-400 active:scale-95"
            >
              <Plus className="h-6 w-6 stroke-[2.75]" />
            </button>

            <div className="px-2 text-right">
              <p className="text-[11px] font-bold text-white">Ortona Strade</p>
              <p className="text-[10px] text-slate-400">
                {roads ? `${roads.features.length} tratti` : 'Caricamento...'}
              </p>
            </div>
          </div>
        </nav>
      )}

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className="fixed left-1/2 top-24 z-50 -translate-x-1/2 rounded-full border border-slate-700 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-white shadow-xl"
        >
          {toast}
        </div>
      )}

      {/* Road Bottom Sheet */}
      <RoadBottomSheet
        road={roadDetail}
        loading={detailLoading}
        user={user}
        onClose={() => {
          setSelectedRoadId(null);
          setRoadDetail(null);
        }}
        onUpvote={(reportId) => handleUpvote(reportId)}
        onDeleteReport={handleDeleteReport}
        onFocusReport={(lat, lon) =>
          setFlyToTarget({ lat, lon, zoom: 18.5, ts: Date.now() })
        }
        onOpenAdminModal={() => setAdminOpen(true)}
      />

      {/* Modals */}
      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        initialCoords={pickedLocation ?? userLocation}
        onRequestMapPick={(coords) => {
          setPickedLocation(coords);
          setReportOpen(false);
          setPickMode(true);
        }}
        onConfirmExisting={(reportId, roadId) => handleUpvote(reportId, roadId)}
        onSuccess={async () => {
          showToast('Segnalazione inviata e agganciata alla strada!');
          await loadMapData();
          if (selectedRoadId) await loadRoadDetail(selectedRoadId);
        }}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          showToast(`Benvenuto, ${u.display_name || u.email}!`);
        }}
      />

      <ProfileModal
        open={profileOpen}
        user={user}
        onClose={() => setProfileOpen(false)}
        onUpdated={setUser}
        onLogout={handleLogout}
        onSelectRoad={(id) => loadRoadDetail(id)}
      />

      <AdminUsersModal
        open={usersOpen}
        currentUser={user}
        onClose={() => setUsersOpen(false)}
      />

      <AdminWorkModal
        open={adminOpen}
        roadId={roadDetail?.id ?? null}
        roadName={roadDetail?.nome_via ?? ''}
        currentCompetence={roadDetail?.competenza ?? 'comunale'}
        onClose={() => setAdminOpen(false)}
        onSuccess={async () => {
          showToast('Stato lavori aggiornato!');
          await loadMapData();
          if (selectedRoadId) await loadRoadDetail(selectedRoadId);
        }}
      />

      {dashboardOpen && (
        <ProgressDashboard
          stats={stats}
          loading={statsLoading}
          onClose={() => setDashboardOpen(false)}
          onSelectRoad={(id) => loadRoadDetail(id)}
        />
      )}
    </div>
  );
}
