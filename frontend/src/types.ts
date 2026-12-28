export type RoadStatus =
  | 'ottimo'
  | 'discreto'
  | 'usurato'
  | 'critico'
  | 'in_lavorazione'
  | 'ripristinato';

export type RoadCompetence =
  | 'nazionale'
  | 'regionale'
  | 'provinciale'
  | 'comunale'
  | 'autostradale'
  | 'privata_altro';

export type ReportSeverity =
  | 'buca_singola'
  | 'asfalto_dissestato'
  | 'cedimento_grave';

export type ReportStatus = 'aperta' | 'in_lavorazione' | 'risolta';

export type UserRole = 'citizen' | 'moderator' | 'admin';

export interface User {
  id: number;
  email: string;
  display_name: string | null;
  role: UserRole;
  is_verified: boolean;
  is_active: boolean;
  civic_points: number;
  leaderboard_opt_out: boolean;
  created_at?: string | null;
}

export interface BadgeItem {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export interface GamificationData {
  civic_points: number;
  level: number;
  level_name: string;
  next_level_name: string | null;
  next_level_points: number | null;
  progress_pct: number;
  badges: BadgeItem[];
}

export interface LeaderboardEntry {
  rank: number;
  display_name: string;
  civic_points: number;
  level: number;
  level_name: string;
  reports_count: number;
}

export interface AdminUserItem extends User {
  reports_count: number;
}

export interface MyReportItem {
  id: number;
  road_id: number;
  nome_via: string;
  gravita: ReportSeverity;
  stato: ReportStatus;
  nota: string | null;
  foto_url: string;
  upvotes_count: number;
  created_at: string;
}

export interface RoadProperties {
  id: number;
  osm_id: number;
  nome_via: string;
  tipologia: string;
  competenza: RoadCompetence;
  lunghezza_m: number;
  stato_attuale: RoadStatus;
  indice_gravita: number;
  active_reports_count: number;
}

export interface RoadFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    id: number;
    geometry: {
      type: 'LineString';
      coordinates: [number, number][];
    };
    properties: RoadProperties;
  }>;
}

export interface ReportGeoJsonCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    id: number;
    geometry: {
      type: 'Point';
      coordinates: [number, number];
    };
    properties: {
      id: number;
      road_id: number;
      nome_via: string;
      gravita: ReportSeverity;
      stato: ReportStatus;
      upvotes_count: number;
      nota: string | null;
      foto_url: string;
    };
  }>;
}

export interface SnapPreviewResponse {
  snapped: boolean;
  road: {
    id: number;
    nome_via: string;
    competenza: RoadCompetence;
    stato_attuale: RoadStatus;
    dist_m: number;
    snapped_lat: number;
    snapped_lon: number;
  } | null;
  nearby_reports: Array<{
    id: number;
    road_id: number;
    gravita: ReportSeverity;
    nota: string | null;
    foto_url: string;
    upvotes_count: number;
    dist_m: number;
  }>;
}

export interface ReportItem {
  id: number;
  road_id: number;
  gravita: ReportSeverity;
  nota: string | null;
  foto_url: string;
  upvotes_count: number;
  stato: ReportStatus;
  snap_distance_m: number;
  lat: number;
  lon: number;
  created_at: string;
  user_has_upvoted: boolean;
}

export interface WorkUpdateItem {
  id: number;
  road_id: number;
  stato_nuovo: RoadStatus;
  descrizione: string | null;
  foto_prima_url: string | null;
  foto_dopo_url: string | null;
  created_at: string;
}

export interface RoadDetail {
  id: number;
  osm_id: number;
  nome_via: string;
  tipologia: string;
  competenza: RoadCompetence;
  lunghezza_m: number;
  stato_attuale: RoadStatus;
  indice_gravita: number;
  updated_at: string;
  reports: ReportItem[];
  work_updates: WorkUpdateItem[];
}

export interface BeforeAfterItem {
  id: number;
  road_id: number;
  nome_via: string;
  descrizione: string | null;
  foto_prima_url: string;
  foto_dopo_url: string;
  created_at: string;
}

export interface StatsData {
  km_monitorati: number;
  strade_totali: number;
  segnalazioni_attive: number;
  tratti_ripristinati: number;
  tratti_in_lavorazione: number;
  tratti_critici: number;
  before_after_gallery: BeforeAfterItem[];
}

export const ROAD_STATUS_META: Record<
  RoadStatus,
  { label: string; color: string; badgeClass: string }
> = {
  ottimo: {
    label: 'Ottimo',
    color: '#10b981',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  ripristinato: {
    label: 'Ripristinato',
    color: '#22c55e',
    badgeClass: 'bg-green-500/20 text-green-300 border-green-500/40',
  },
  discreto: {
    label: 'Discreto',
    color: '#84cc16',
    badgeClass: 'bg-lime-500/20 text-lime-300 border-lime-500/40',
  },
  usurato: {
    label: 'Usurato',
    color: '#f59e0b',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  critico: {
    label: 'Critico',
    color: '#ef4444',
    badgeClass: 'bg-red-500/20 text-red-300 border-red-500/40',
  },
  in_lavorazione: {
    label: 'In lavorazione',
    color: '#3b82f6',
    badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  },
};

export const SEVERITY_LABELS: Record<ReportSeverity, string> = {
  buca_singola: 'Buca singola',
  asfalto_dissestato: 'Asfalto dissestato',
  cedimento_grave: 'Cedimento / Pericolo grave',
};

export const ROAD_COMPETENCE_META: Record<
  RoadCompetence,
  { label: string; badgeClass: string }
> = {
  nazionale: {
    label: 'Nazionale (ANAS)',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  regionale: {
    label: 'Regionale',
    badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
  },
  provinciale: {
    label: 'Provinciale (CH)',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  comunale: {
    label: 'Comunale (Ortona)',
    badgeClass: 'bg-slate-700/60 text-slate-200 border-slate-600',
  },
  autostradale: {
    label: 'Autostradale',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  privata_altro: {
    label: 'Privata / Vicinale',
    badgeClass: 'bg-zinc-700/60 text-zinc-300 border-zinc-600',
  },
};
