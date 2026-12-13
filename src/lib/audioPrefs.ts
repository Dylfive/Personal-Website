const MUTED_KEY = 'album_preview_muted';
const VOLUME_KEY = 'album_preview_volume';

export function getSavedMutePref(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMutePref(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, String(muted));
  } catch {
    // ignore storage errors
  }
}

export function getSavedVolumePref(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw === null) return 0.75;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0.75;
    return Math.min(1, Math.max(0, parsed));
  } catch {
    return 0.75;
  }
}

export function saveVolumePref(volume: number): void {
  try {
    const clamped = Math.min(1, Math.max(0, volume));
    localStorage.setItem(VOLUME_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
}
