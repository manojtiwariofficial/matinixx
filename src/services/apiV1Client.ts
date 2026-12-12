import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  IntegrationStatusSummary,
  MovieContract,
  PlaybackSessionRequest,
  PlaybackSessionResponse,
  SeriesContract,
} from '../../shared/contracts';
import { auth } from '../database/firebase';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth?.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Guest or token refresh unavailable
    }
  }
  return headers;
}

async function requestV1<T>(path: string, init?: RequestInit): Promise<ApiSuccessResponse<T>> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers || {}),
    },
  });
  const body = (await res.json().catch(() => null)) as ApiSuccessResponse<T> | ApiErrorResponse | null;
  if (!res.ok || !body || !body.success) {
    const message =
      body && !body.success ? body.error.message : `MATINIXX API request failed (${res.status}).`;
    throw new Error(message);
  }
  return body;
}

export const apiV1Client = {
  getSystemStatus: () => requestV1<IntegrationStatusSummary>('/system/status'),
  listMovies: (params = '') => requestV1<MovieContract[]>(`/movies${params ? `?${params}` : ''}`),
  getMovie: (id: string) => requestV1<MovieContract>(`/movies/${encodeURIComponent(id)}`),
  listSeries: (params = '') => requestV1<SeriesContract[]>(`/series${params ? `?${params}` : ''}`),
  createPlaybackSession: (payload: PlaybackSessionRequest) =>
    requestV1<PlaybackSessionResponse>('/playback/session', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
