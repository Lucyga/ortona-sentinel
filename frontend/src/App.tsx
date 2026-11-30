import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  LogIn,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  fetchMe,
  fetchRoadDetail,
  fetchRoads,
  fetchStats,
  getStoredToken,
  setStoredToken,
  upvoteReport,
  verifyMagicLink,
} from './api/client';
import { AdminWorkModal } from './components/AdminWorkModal';
import { AuthModal } from './components/AuthModal';
import { MapView } from './components/MapView';
import { ProgressDashboard } from './components/ProgressDashboard';
import { ReportModal } from './components/ReportModal';
import { RoadBottomSheet } from './components/RoadBottomSheet';
import {
  ROAD_COMPETENCE_META,
  type RoadCompetence,
  type RoadDetail,
  type RoadFeatureCollection,
  type StatsData,
  type User,
} from './types';

export default function App() {
  const [roads, setRoads] = useState<RoadFeatureCollection | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [competenceFilter, setCompetenceFilter] = useState<RoadCompetence | ''>('');
  const [selectedRoadId, setSelectedRoadId] = useState<number | null>(null);
  const [roadDetail, setRoadDetail] = useState<RoadDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  const [stats, setStats] = useState<StatsData | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadRoads = useCallback(
    async (q?: string, comp: RoadCompetence | '' = competenceFilter) => {
      try {
        const data = await fetchRoads({
          q: q && q.trim().length >= 2 ? q : undefined,
          competenza: comp || undefined,
        });
        setRoads(data);
      } catch (err) {
        console.error('Errore caricamento strade:', err);
      }
    },
    [competenceFilter]
  );

  const loadRoadDetail = useCallback(async (roadId: number) => {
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
  }, [showToast]);

  useEffect(() => {
    loadRoads();
  }, [loadRoads]);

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

  const handleOpenReport = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({ lat: pos.coords.latitude, lon: pos.coords.longitude });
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

  const handleUpvote = async (reportId: number) => {
    if (!user) {
      setAuthOpen(true);
      showToast('Accedi rapidamente per confermare la segnalazione.');
      return;
    }
    try {
      await upvoteReport(reportId);
      showToast('Segnalazione confermata!');
      if (selectedRoadId) {
        await loadRoadDetail(selectedRoadId);
      }
      await loadRoads(searchQuery);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Impossibile confermare');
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
        selectedRoadId={selectedRoadId}
        onSelectRoad={loadRoadDetail}
        userLocation={userLocation}
      />

      {/* Top Floating Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 p-3 sm:p-4">
        <div className="mx-auto flex max-w-2xl items-center gap-2">
          <div className="pointer-events-auto flex flex-1 items-center gap-2 rounded-2xl border border-slate-800/90 bg-slate-900/90 px-3 py-2 shadow-xl backdrop-blur-md">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                if (val.trim().length === 0 || val.trim().length >= 2) {
                  loadRoads(val);
                }
              }}
              placeholder="Cerca via a Ortona..."
              aria-label="Cerca via a Ortona"
              className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={user ? handleLogout : () => setAuthOpen(true)}
            className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-800/90 bg-slate-900/90 px-3.5 py-2.5 text-xs font-semibold text-slate-100 shadow-xl backdrop-blur-md hover:bg-slate-800"
          >
            {user ? (
              <>
                {user.role === 'admin' && <ShieldCheck className="h-4 w-4 text-blue-400" />}
                <span className="hidden sm:inline">{user.display_name || user.email}</span>
                <LogOut className="h-4 w-4 text-slate-400" />
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4 text-emerald-400" />
                <span>Accedi</span>
              </>
            )}
          </button>
        </div>

        {/* Compact Legend & Competence Filter */}
        <div className="mx-auto mt-2 flex max-w-2xl flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'Ottimo', color: 'bg-emerald-500' },
              { label: 'Usurato', color: 'bg-amber-500' },
              { label: 'Critico', color: 'bg-red-500' },
              { label: 'Lavori', color: 'bg-blue-500' },
            ].map((item) => (
              <span
                key={item.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 backdrop-blur"
              >
                <span className={`h-2 w-2 rounded-full ${item.color}`} />
                {item.label}
              </span>
            ))}
          </div>

          <select
            aria-label="Filtra per competenza stradale"
            value={competenceFilter}
            onChange={(e) => {
              const val = e.target.value as RoadCompetence | '';
              setCompetenceFilter(val);
              loadRoads(searchQuery, val);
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

      {/* Bottom Floating Navigation & Central "+" CTA */}
      {!selectedRoadId && (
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
        onUpvote={handleUpvote}
        onOpenAdminModal={() => setAdminOpen(true)}
      />

      {/* Modals */}
      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        initialCoords={userLocation}
        onSuccess={async () => {
          showToast('Segnalazione inviata e agganciata alla strada!');
          await loadRoads(searchQuery);
          if (selectedRoadId) await loadRoadDetail(selectedRoadId);
        }}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          showToast(`Accesso effettuato come ${u.display_name || u.email}`);
        }}
      />

      <AdminWorkModal
        open={adminOpen}
        roadId={roadDetail?.id ?? null}
        roadName={roadDetail?.nome_via ?? ''}
        currentCompetence={roadDetail?.competenza ?? 'comunale'}
        onClose={() => setAdminOpen(false)}
        onSuccess={async () => {
          showToast('Stato lavori aggiornato!');
          await loadRoads(searchQuery);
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
