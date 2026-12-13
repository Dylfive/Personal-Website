import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  LayoutDashboard,
  Library,
  LayoutGrid,
  FlaskConical,
  Plus,
  Users,
  Music,
  FileText,
  Disc3,
  CornerDownLeft,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getUserAlbums } from '../lib/albumStore';
import type { AlbumEntry } from '../types/album';

interface PaletteItem {
  id: string;
  label: string;
  sublabel?: string;
  category: 'Navigation' | 'Your Albums';
  icon: React.ReactNode;
  action: () => void;
}

export default function CommandPalette() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [albums, setAlbums] = useState<AlbumEntry[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global keyboard shortcut (Cmd/Ctrl + K) & Navbar trigger event
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('albumwall:open-command-palette', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('albumwall:open-command-palette', onCustomOpen);
    };
  }, []);

  // Focus input & lazily fetch user albums when opened
  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    if (user?.id && albums.length === 0) {
      getUserAlbums(user.id)
        .then((list) => setAlbums(list.filter((a) => !a.IsHidden)))
        .catch(() => {});
    }
    return () => window.clearTimeout(timer);
  }, [open, user?.id, albums.length]);

  const items = useMemo<PaletteItem[]>(() => {
    const go = (path: string, state?: unknown) => {
      setOpen(false);
      navigate(path, state ? { state } : undefined);
    };

    const navItems: PaletteItem[] = [
      ...(user
        ? [
            {
              id: 'nav-dashboard',
              label: 'Dashboard',
              sublabel: 'Personal hub, highlighted albums & customization',
              category: 'Navigation' as const,
              icon: <LayoutDashboard className="w-4 h-4 text-[color:var(--accent-primary)]" />,
              action: () => go('/dashboard'),
            },
            {
              id: 'nav-collection',
              label: 'My Collection',
              sublabel: 'Browse, sort, and rate your albums',
              category: 'Navigation' as const,
              icon: <Library className="w-4 h-4 text-[color:var(--accent-primary)]" />,
              action: () => go('/intake'),
            },
            {
              id: 'nav-wall',
              label: 'My Wall',
              sublabel: 'Your public album wall grid & studio preview',
              category: 'Navigation' as const,
              icon: <LayoutGrid className="w-4 h-4 text-[color:var(--accent-primary)]" />,
              action: () => go(`/wall/${user.id}`),
            },
            {
              id: 'nav-studio',
              label: 'Wall Studio',
              sublabel: 'Full pixel-art canvas, stickers & 3D crate',
              category: 'Navigation' as const,
              icon: <FlaskConical className="w-4 h-4 text-[color:var(--accent-primary)]" />,
              action: () => go('/wall-studio'),
            },
            {
              id: 'nav-add',
              label: 'Add an Album',
              sublabel: 'Search and log a new album',
              category: 'Navigation' as const,
              icon: <Plus className="w-4 h-4 text-[color:var(--accent-primary)]" />,
              action: () => go('/add'),
            },
            {
              id: 'nav-explore',
              label: 'Other Walls (Leaderboard)',
              sublabel: 'Explore other users and their collections',
              category: 'Navigation' as const,
              icon: <Users className="w-4 h-4 text-[color:var(--accent-primary)]" />,
              action: () => go('/leaderboard'),
            },
          ]
        : []),
      {
        id: 'nav-dylan-list',
        label: "Dylan's List",
        sublabel: 'Curated album rankings & stats',
        category: 'Navigation',
        icon: <Music className="w-4 h-4 text-white/60" />,
        action: () => go('/wall'),
      },
      {
        id: 'nav-resume',
        label: 'Resume',
        sublabel: 'View portfolio & experience',
        category: 'Navigation',
        icon: <FileText className="w-4 h-4 text-white/60" />,
        action: () => go('/resume'),
      },
    ];

    const q = query.trim().toLowerCase();
    const filteredNav = q
      ? navItems.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.sublabel?.toLowerCase().includes(q) ?? false)
        )
      : navItems;

    const albumMatches: PaletteItem[] =
      user && q.length >= 1
        ? albums
            .filter(
              (a) =>
                String(a.Album).toLowerCase().includes(q) ||
                a.Artist.toLowerCase().includes(q)
            )
            .slice(0, 6)
            .map((a, idx) => ({
              id: `album-${idx}-${String(a.Album)}`,
              label: String(a.Album),
              sublabel: `${a.Artist} · ${a.Rating.toFixed(1)}/10 · Edit album`,
              category: 'Your Albums',
              icon:
                a.CoverArt && a.CoverArt !== 'Not Found' ? (
                  <img
                    src={a.CoverArt}
                    alt=""
                    className="w-6 h-6 rounded object-cover border border-white/15"
                  />
                ) : (
                  <Disc3 className="w-4 h-4 text-white/50" />
                ),
              action: () => go('/add', { editAlbum: a }),
            }))
        : [];

    return [...filteredNav, ...albumMatches];
  }, [user, query, albums, navigate]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, items.length]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      items[activeIndex]?.action();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[100] flex items-start justify-center pt-[14vh] px-4 bg-black/75 backdrop-blur-md"
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#121216]/95 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
          >
            {/* Search input */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10">
              <Search className="w-4 h-4 text-[color:var(--accent-primary)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to page or search your albums..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-white/35 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-md text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close quick jump"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Results */}
            <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
              {items.length === 0 ? (
                <p className="text-center text-xs text-white/40 py-8">
                  No matching pages or albums found.
                </p>
              ) : (
                items.map((item, idx) => {
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.action}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-white/10 text-white'
                          : 'text-white/70 hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="w-7 h-7 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                        {item.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{item.label}</p>
                        {item.sublabel && (
                          <p className="text-[11px] text-white/40 truncate">{item.sublabel}</p>
                        )}
                      </div>
                      <span className="text-[10px] uppercase tracking-wider text-white/25 shrink-0">
                        {item.category}
                      </span>
                      {active && (
                        <CornerDownLeft className="w-3.5 h-3.5 text-[color:var(--accent-primary)] shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer hint */}
            <div className="px-4 py-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-white/35">
              <span>↑↓ Navigate · ↵ Open</span>
              <span>Esc to close</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
