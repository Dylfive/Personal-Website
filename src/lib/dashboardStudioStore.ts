import { supabase } from './supabase';
import { getAlbumKey } from './wallStudioStore';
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

export async function loadDashboardStudioRemote(
  userId: string | undefined,
  albums: AlbumEntry[]
): Promise<DashboardStudioState> {
  const local = loadDashboardStudioLocal(userId, albums);
  if (!userId) return local;

  try {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('dashboard_studio')
      .eq('user_id', userId)
      .single();

    if (!error && data?.dashboard_studio && typeof data.dashboard_studio === 'object') {
      const remote = normalizeDashboardStudio(
        data.dashboard_studio as Partial<DashboardStudioState>,
        albums
      );
      saveDashboardStudioLocal(userId, remote);
      return remote;
    }
  } catch {
    // column may not exist yet — fall back to localStorage silently
  }

  return local;
}

export async function saveDashboardStudioRemote(
  userId: string | undefined,
  state: DashboardStudioState
): Promise<void> {
  if (!userId) return;
  try {
    await supabase
      .from('user_profiles')
      .update({ dashboard_studio: state })
      .eq('user_id', userId);
  } catch {
    // ignore if column does not exist yet
  }
}
