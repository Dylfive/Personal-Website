import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase';
import { getAlbumKey, setPreservedDashboardStudio } from './wallStudioStore';
import type { AlbumEntry } from '../types/album';
import type { BinTheme, FrameStyle, WallSticker } from '../types/wallStudio';

export type DashboardBackdrop = 'glass' | 'wood' | 'cork' | 'marble' | 'midnight' | 'sunset';

export interface DashboardStudioState {
  highlightedAlbumKeys: string[];
  frameStyle: FrameStyle;
  pixelateAlbums: boolean;
  backdrop: DashboardBackdrop;
  stickers: WallSticker[];
  drawingDataUrl?: string;
  binTheme?: BinTheme;
  binDarkMode?: boolean;
}

export const MAX_HIGHLIGHTED_ALBUMS = 6;

export const DEFAULT_DASHBOARD_STUDIO: DashboardStudioState = {
  highlightedAlbumKeys: [],
  frameStyle: 'vinyl-peek',
  pixelateAlbums: false,
  backdrop: 'glass',
  stickers: [],
  binTheme: 'site-theme',
  binDarkMode: true,
};

function storageKey(userId?: string): string {
  return `dashboard_studio_v1_${userId ?? 'guest'}`;
}

export function normalizeDashboardStudio(
  raw: Partial<DashboardStudioState>,
  albums: AlbumEntry[]
): DashboardStudioState {
  const validKeys = new Set(albums.map(getAlbumKey));
  const highlightedAlbumKeys = Array.isArray(raw.highlightedAlbumKeys)
    ? raw.highlightedAlbumKeys.filter((k) => validKeys.has(k)).slice(0, MAX_HIGHLIGHTED_ALBUMS)
    : [];

  return {
    highlightedAlbumKeys,
    frameStyle: raw.frameStyle ?? DEFAULT_DASHBOARD_STUDIO.frameStyle,
    pixelateAlbums: Boolean(raw.pixelateAlbums),
    backdrop: raw.backdrop ?? DEFAULT_DASHBOARD_STUDIO.backdrop,
    stickers: Array.isArray(raw.stickers) ? raw.stickers : [],
    drawingDataUrl: typeof raw.drawingDataUrl === 'string' ? raw.drawingDataUrl : undefined,
    binTheme: raw.binTheme ?? DEFAULT_DASHBOARD_STUDIO.binTheme,
    binDarkMode:
      typeof raw.binDarkMode === 'boolean'
        ? raw.binDarkMode
        : DEFAULT_DASHBOARD_STUDIO.binDarkMode,
  };
}

export function loadDashboardStudioLocal(
  userId: string | undefined,
  albums: AlbumEntry[]
): DashboardStudioState {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (raw) {
      return normalizeDashboardStudio(JSON.parse(raw) as Partial<DashboardStudioState>, albums);
    }
  } catch {
    // ignore malformed localStorage
  }

  // Default: pre-highlight top 3 albums so the shelf looks alive out of the box
  const top3 = [...albums]
    .sort((a, b) => b.Rating - a.Rating)
    .slice(0, 3)
    .map(getAlbumKey);

  return {
    ...DEFAULT_DASHBOARD_STUDIO,
    highlightedAlbumKeys: top3,
  };
}

export function saveDashboardStudioLocal(
  userId: string | undefined,
  state: DashboardStudioState
): void {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

// Track whether the dedicated `dashboard_studio` column is known missing so we
// don't spam 400 requests and instead persist inside `wall_studio.__dashboardStudio`.
let dashboardColumnMissing: boolean | null = null;

export async function loadDashboardStudioRemote(
  userId: string | undefined,
  albums: AlbumEntry[]
): Promise<{ state: DashboardStudioState; synced: boolean }> {
  const local = loadDashboardStudioLocal(userId, albums);
  if (!userId) return { state: local, synced: false };

  try {
    if (dashboardColumnMissing !== true) {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('dashboard_studio')
        .eq('user_id', userId)
        .maybeSingle();

      if (!error) {
        dashboardColumnMissing = false;
        if (data?.dashboard_studio && typeof data.dashboard_studio === 'object') {
          const remote = normalizeDashboardStudio(
            data.dashboard_studio as Partial<DashboardStudioState>,
            albums
          );
          saveDashboardStudioLocal(userId, remote);
          return { state: remote, synced: true };
        }
        // Seed remote from localStorage if user customized locally first
        if (localStorage.getItem(storageKey(userId))) {
          await saveDashboardStudioRemote(userId, local);
        }
        return { state: local, synced: true };
      }

      if (error.message?.toLowerCase().includes('dashboard_studio')) {
        dashboardColumnMissing = true;
      }
    }

    // Fallback: read embedded `__dashboardStudio` inside `user_profiles.wall_studio`
    const { data: wallRow, error: wallErr } = await supabase
      .from('user_profiles')
      .select('wall_studio')
      .eq('user_id', userId)
      .maybeSingle();

    if (!wallErr && wallRow?.wall_studio && typeof wallRow.wall_studio === 'object') {
      const rawWall = wallRow.wall_studio as Record<string, unknown>;
      const embedded = rawWall.__dashboardStudio;
      if (embedded && typeof embedded === 'object') {
        setPreservedDashboardStudio(userId, embedded);
        const remote = normalizeDashboardStudio(
          embedded as Partial<DashboardStudioState>,
          albums
        );
        saveDashboardStudioLocal(userId, remote);
        return { state: remote, synced: true };
      }
    }

    if (!wallErr && localStorage.getItem(storageKey(userId))) {
      const ok = await saveDashboardStudioRemote(userId, local);
      return { state: local, synced: ok };
    }
  } catch {
    return { state: local, synced: false };
  }

  return { state: local, synced: true };
}

export async function saveDashboardStudioRemote(
  userId: string | undefined,
  state: DashboardStudioState
): Promise<boolean> {
  if (!userId) return false;
  setPreservedDashboardStudio(userId, state);

  try {
    if (dashboardColumnMissing !== true) {
      const { error } = await supabase
        .from('user_profiles')
        .update({ dashboard_studio: state })
        .eq('user_id', userId);

      if (!error) {
        dashboardColumnMissing = false;
        return true;
      }
      if (error.message?.toLowerCase().includes('dashboard_studio')) {
        dashboardColumnMissing = true;
      } else {
        return false;
      }
    }

    // Fallback: store alongside `wall_studio` inside `user_profiles.wall_studio.__dashboardStudio`
    const { data: existing, error: readErr } = await supabase
      .from('user_profiles')
      .select('wall_studio')
      .eq('user_id', userId)
      .maybeSingle();

    if (readErr) return false;

    const currentWall =
      existing?.wall_studio && typeof existing.wall_studio === 'object'
        ? (existing.wall_studio as Record<string, unknown>)
        : {};

    const nextWall = {
      ...currentWall,
      __dashboardStudio: state,
    };

    const { error: writeErr } = await supabase
      .from('user_profiles')
      .update({ wall_studio: nextWall })
      .eq('user_id', userId);

    return !writeErr;
  } catch {
    return false;
  }
}

export function flushDashboardStudioKeepalive(
  userId: string,
  accessToken: string | undefined,
  state: DashboardStudioState
): void {
  if (!accessToken || dashboardColumnMissing === true) return;
  try {
    void fetch(
      `${SUPABASE_URL}/rest/v1/user_profiles?user_id=eq.${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        keepalive: true,
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ dashboard_studio: state }),
      }
    );
  } catch {
    // best-effort flush
  }
}
