import type { ItunesTrackPreview } from './itunes';

let jsonpCounter = 0;

function fetchJsonp<T>(
  url: string,
  signal?: AbortSignal,
  timeoutMs = 8000
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const cbName = `__dz_jsonp_${++jsonpCounter}_${Date.now()}`;
    const sep = url.includes('?') ? '&' : '?';
    const script = document.createElement('script');
    script.src = `${url}${sep}output=jsonp&callback=${cbName}`;
    script.async = true;

    const win = window as unknown as Record<string, unknown>;
    let settled = false;

    const cleanup = () => {
      delete win[cbName];
      if (script.parentNode) script.parentNode.removeChild(script);
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('JSONP request timed out'));
    }, timeoutMs);

    win[cbName] = (data: T) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('JSONP script failed to load'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    document.head.appendChild(script);
  });
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreCandidate(
  candTitle: string,
  candArtist: string,
  targetAlbum: string,
  targetArtist: string,
  nbTracks = 0
): number {
  const tAlbum = normalize(targetAlbum);
  const tArtist = normalize(targetArtist);
  const cAlbum = normalize(candTitle);
  const cArtist = normalize(candArtist);

  let score = 0;
  if (cArtist === tArtist) score += 100;
  else if (tArtist && (cArtist.includes(tArtist) || tArtist.includes(cArtist))) score += 60;
  else score -= 100;

  if (cAlbum === tAlbum) score += 80;
  else if (tAlbum && (cAlbum.startsWith(tAlbum) || cAlbum.includes(tAlbum))) score += 45;
  else if (tAlbum && tAlbum.includes(cAlbum) && cAlbum.length > 2) score += 25;

  const lowerTarget = targetAlbum.toLowerCase();
  const lowerCand = candTitle.toLowerCase();
  for (const kw of ['karaoke', 'tribute', 'instrumental', 'sped up', 'slowed', 'lullaby']) {
    if (lowerCand.includes(kw) && !lowerTarget.includes(kw)) score -= 120;
  }

  if (nbTracks >= 4) score += Math.min(10, nbTracks);
  return score;
}

interface DeezerSearchAlbum {
  id: number;
  title: string;
  nb_tracks?: number;
  artist?: { name?: string };
}

interface DeezerTrack {
  id: number;
  title: string;
  preview?: string;
  track_position?: number;
  disk_number?: number;
  duration?: number;
}

/**
 * Fallback 1: Queries Deezer's public API via JSONP for an album's tracklist
 * and 30-second MP3 preview URLs.
 */
export async function fetchDeezerAlbumTracks(
  albumName: string,
  artistName: string,
  signal?: AbortSignal
): Promise<ItunesTrackPreview[]> {
  try {
    const strictQuery = `artist:"${artistName.trim()}" album:"${albumName.trim()}"`;
    const looseQuery = `${albumName.trim()} ${artistName.trim()}`;

    let candidates: DeezerSearchAlbum[] = [];
    for (const q of [strictQuery, looseQuery]) {
      const res = await fetchJsonp<{ data?: DeezerSearchAlbum[] }>(
        `https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=10`,
        signal
      );
      if (res?.data && res.data.length > 0) {
        candidates = res.data;
        break;
      }
    }

    if (candidates.length === 0) return [];

    candidates.sort(
      (a, b) =>
        scoreCandidate(b.title, b.artist?.name ?? '', albumName, artistName, b.nb_tracks) -
        scoreCandidate(a.title, a.artist?.name ?? '', albumName, artistName, a.nb_tracks)
    );

    const best = candidates[0];
    if (
      scoreCandidate(best.title, best.artist?.name ?? '', albumName, artistName, best.nb_tracks) <
      40
    ) {
      return [];
    }

    const tracksRes = await fetchJsonp<{ data?: DeezerTrack[] }>(
      `https://api.deezer.com/album/${best.id}/tracks?limit=100`,
      signal
    );

    const rawTracks = tracksRes?.data ?? [];
    if (rawTracks.length === 0) return [];

    rawTracks.sort((a, b) => {
      const discDiff = (a.disk_number ?? 1) - (b.disk_number ?? 1);
      if (discDiff !== 0) return discDiff;
      return (a.track_position ?? 999) - (b.track_position ?? 999);
    });

    return rawTracks.map((t, idx) => ({
      trackName: t.title || `Track ${t.track_position ?? idx + 1}`,
      previewUrl: t.preview || '',
      trackNumber: t.track_position ?? idx + 1,
      discNumber: t.disk_number ?? 1,
      trackTimeMillis: t.duration ? t.duration * 1000 : undefined,
      collectionId: best.id,
    }));
  } catch {
    return [];
  }
}

/**
 * Fallback 2: Queries MusicBrainz for the full tracklist and durations when
 * neither iTunes nor Deezer has the release (no audio previews available).
 */
export async function fetchMusicBrainzTracklist(
  albumName: string,
  artistName: string,
  signal?: AbortSignal
): Promise<ItunesTrackPreview[]> {
  try {
    const cleanAlbum = encodeURIComponent(albumName.trim());
    const cleanArtist = encodeURIComponent(artistName.trim());
    const headers = {
      'User-Agent': 'PersonalWebsiteAlbumIntake/1.0 ( https://github.com )',
    };

    const searchRes = await fetch(
      `https://musicbrainz.org/ws/2/release-group/?query=releasegroup:"${cleanAlbum}" AND artist:"${cleanArtist}"&fmt=json`,
      { headers, signal }
    );
    if (!searchRes.ok) return [];

    const searchData = await searchRes.json();
    const groups: Array<{
      id: string;
      title?: string;
      'primary-type'?: string;
      'secondary-types'?: string[];
      'artist-credit'?: Array<{ name?: string; artist?: { name?: string } }>;
    }> = searchData['release-groups'] || [];
    if (groups.length === 0) return [];

    const scoredGroups = groups
      .map((rg) => {
        const rgArtist = (rg['artist-credit'] ?? [])
          .map((ac) => ac.name || ac.artist?.name || '')
          .join(' ')
          .trim();
        let s = scoreCandidate(rg.title ?? '', rgArtist, albumName, artistName, 6);
        if (
          rg['primary-type'] === 'Album' &&
          (!rg['secondary-types'] || rg['secondary-types'].length === 0)
        ) {
          s += 15;
        }
        return { rg, score: s };
      })
      .filter((x) => x.score >= 40)
      .sort((a, b) => b.score - a.score);

    if (scoredGroups.length === 0) return [];
    const targetGroup = scoredGroups[0].rg;

    const releasesRes = await fetch(
      `https://musicbrainz.org/ws/2/release/?release-group=${targetGroup.id}&inc=recordings&fmt=json`,
      { headers, signal }
    );
    if (!releasesRes.ok) return [];

    const releasesData = await releasesRes.json();
    const releases: Array<{
      status?: string;
      media?: Array<{
        position?: number;
        tracks?: Array<{
          position?: number;
          title?: string;
          length?: number;
          recording?: { title?: string; length?: number };
        }>;
      }>;
    }> = releasesData.releases || [];
    if (releases.length === 0) return [];

    const bestRelease =
      releases.find((r) => r.status === 'Official' && r.media && r.media.length > 0) ??
      releases.find((r) => r.media && r.media.length > 0) ??
      releases[0];

    const tracks: ItunesTrackPreview[] = [];
    (bestRelease.media ?? []).forEach((medium, mIdx) => {
      const discNumber = medium.position ?? mIdx + 1;
      (medium.tracks ?? []).forEach((t, tIdx) => {
        const trackNumber = t.position ?? tIdx + 1;
        tracks.push({
          trackName: t.title || t.recording?.title || `Track ${trackNumber}`,
          previewUrl: '',
          trackNumber,
          discNumber,
          trackTimeMillis: t.length ?? t.recording?.length,
          collectionId: 0,
        });
      });
    });

    return tracks;
  } catch {
    return [];
  }
}
