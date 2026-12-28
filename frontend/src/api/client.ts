import type {
  AdminUserItem,
  GamificationData,
  LeaderboardEntry,
  MyReportItem,
  ReportGeoJsonCollection,
  ReportSeverity,
  RoadCompetence,
  RoadDetail,
  RoadFeatureCollection,
  RoadStatus,
  SnapPreviewResponse,
  StatsData,
  User,
  UserRole,
} from '../types';

const TOKEN_KEY = 'ortona_strade_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || `Errore HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchRoads(
  params?: {
    stato?: RoadStatus | '';
    competenza?: RoadCompetence | '';
    q?: string;
  },
  signal?: AbortSignal
): Promise<RoadFeatureCollection> {
  const search = new URLSearchParams();
  if (params?.stato) search.set('stato', params.stato);
  if (params?.competenza) search.set('competenza', params.competenza);
  if (params?.q && params.q.trim().length >= 2) search.set('q', params.q.trim());
  const qs = search.toString();
  return apiFetch<RoadFeatureCollection>(`/api/roads${qs ? `?${qs}` : ''}`, { signal });
}

export async function fetchRoadDetail(roadId: number): Promise<RoadDetail> {
  return apiFetch<RoadDetail>(`/api/roads/${roadId}`);
}

export async function fetchReportsGeoJson(
  signal?: AbortSignal
): Promise<ReportGeoJsonCollection> {
  return apiFetch<ReportGeoJsonCollection>('/api/reports/geojson', { signal });
}

export async function fetchSnapPreview(
  lat: number,
  lon: number
): Promise<SnapPreviewResponse> {
  return apiFetch<SnapPreviewResponse>(`/api/roads/snap?lat=${lat}&lon=${lon}`);
}

export async function createReport(formData: FormData) {
  return apiFetch('/api/reports', {
    method: 'POST',
    body: formData,
  });
}

export async function upvoteReport(reportId: number): Promise<{
  report_id: number;
  upvotes_count: number;
  road_indice_gravita: number;
  road_stato_attuale: RoadStatus;
}> {
  return apiFetch(`/api/reports/${reportId}/upvote`, { method: 'POST' });
}

export async function fetchStats(): Promise<StatsData> {
  return apiFetch<StatsData>('/api/stats');
}

export async function requestMagicLink(
  email: string,
  displayName?: string
): Promise<{
  message: string;
  smtp_sent?: boolean;
  dev_magic_link?: string;
  dev_pin?: string;
}> {
  return apiFetch('/api/auth/magic-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, display_name: displayName || null }),
  });
}

export async function verifyMagicLink(
  token: string
): Promise<{ access_token: string; user: User }> {
  return apiFetch('/api/auth/verify-magic-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
}

export async function verifyPin(
  email: string,
  pin: string
): Promise<{ access_token: string; user: User }> {
  return apiFetch('/api/auth/verify-pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, pin }),
  });
}

export async function fetchMe(): Promise<User> {
  return apiFetch<User>('/api/auth/me');
}

export async function updateMyProfile(payload: {
  display_name?: string;
  leaderboard_opt_out?: boolean;
}): Promise<User> {
  return apiFetch<User>('/api/auth/me', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function fetchMyGamification(): Promise<GamificationData> {
  return apiFetch<GamificationData>('/api/auth/me/gamification');
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  return apiFetch<LeaderboardEntry[]>('/api/stats/leaderboard');
}

export async function fetchMyReports(): Promise<MyReportItem[]> {
  return apiFetch<MyReportItem[]>('/api/auth/me/reports');
}

export async function adminUpdateRoadStatus(roadId: number, formData: FormData) {
  return apiFetch(`/api/admin/roads/${roadId}/status`, {
    method: 'PATCH',
    body: formData,
  });
}

export async function moderatorDeleteReport(reportId: number) {
  return apiFetch(`/api/admin/reports/${reportId}`, {
    method: 'DELETE',
  });
}

export async function adminListUsers(q?: string): Promise<AdminUserItem[]> {
  const qs = q && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiFetch<AdminUserItem[]>(`/api/admin/users${qs}`);
}

export async function adminUpdateUser(
  userId: number,
  payload: { role?: UserRole; is_active?: boolean }
): Promise<AdminUserItem> {
  return apiFetch<AdminUserItem>(`/api/admin/users/${userId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export type { ReportSeverity };
