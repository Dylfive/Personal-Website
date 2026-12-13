import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, LogOut, Disc3, Music, Users, LayoutGrid, Sparkles, FileText, FlaskConical, LayoutDashboard, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut, nickname } = useAuth();

  const [dylanId, setDylanId] = useState<string | null>(null);

  // Resolve Dylan's public user id so "Dylan's Wall" can link to his wall grid —
  // user_profiles has a public read policy, so this works while logged out.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from('user_profiles')
          .select('user_id')
          .ilike('nickname', 'Dylan')
          .limit(1);
        if (!cancelled && data && data.length > 0) {
          setDylanId(data[0].user_id as string);
        }
      } catch {
        // ignore — fall back to /wall
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile nav on route change
  useEffect(() => { setIsOpen(false); }, [location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const avatarLetter = nickname
    ? nickname[0].toUpperCase()
    : user?.email?.[0]?.toUpperCase() ?? '?';
  const displayName = nickname ?? user?.email?.split('@')[0] ?? '';
  const isLoginPage = location.pathname === '/login';
  const isMyWall = !!user?.id && location.pathname === `/wall/${user.id}`;
  const dylanWallPath = dylanId ? `/wall/${dylanId}` : '/wall';
  const isDylanWall = dylanId !== null && location.pathname === `/wall/${dylanId}`;

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled || isOpen
          ? 'bg-background/80 backdrop-blur-xl border-b border-white/[0.06] py-3'
          : 'bg-transparent py-5'
      }`}
    >
      <div className="container mx-auto px-6 flex justify-between items-center">
        {/* ── Logo ── */}
        <Link
          to={user ? '/dashboard' : '/'}
          className="flex items-center gap-2.5 group"
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center border border-white/20 bg-white/5 group-hover:bg-white/10 transition-all duration-300">
            <Disc3 className="w-5 h-5 text-[color:var(--accent-primary)]" />
          </div>
          <span className="text-lg font-serif font-bold tracking-tight text-white group-hover:text-[color:var(--accent-primary)] transition-colors duration-300">
            AlbumWall
          </span>
        </Link>

        {/* ── Desktop Nav ── */}
        <div className="hidden md:flex items-center gap-5">
          {!user && (
            <Link
              to="/wall"
              className={`flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-white ${
                location.pathname === '/wall' ? 'text-[color:var(--accent-primary)]' : 'text-white/50'
              }`}
            >
              <Music className="w-4 h-4" />
              Dylan's List
            </Link>
          )}

          {/* Dylan's Wall — public, links to Dylan's wall grid */}
          {!isDylanWall && (
            <Link
              to={dylanWallPath}
              className={`flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-white ${
                isDylanWall ? 'text-[color:var(--accent-primary)]' : 'text-white/50'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              Dylan's Wall
            </Link>
          )}

          {/* Resume */}
          <Link
            to="/resume"
            className={`flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-white ${
              location.pathname === '/resume' ? 'text-[color:var(--accent-primary)]' : 'text-white/50'
            }`}
          >
            <FileText className="w-4 h-4" />
            Resume
          </Link>

          {user ? (
            <div className="flex items-center gap-4 pl-4 border-l border-white/10">
              {/* Dashboard */}
              <Link
                to="/dashboard"
                className={`flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-white ${
                  location.pathname === '/dashboard' ? 'text-[color:var(--accent-primary)]' : 'text-white/60'
                }`}
              >
                <LayoutDashboard className="w-4 h-4" />
                Dashboard
              </Link>

              {/* My Collection */}
              <Link
                to="/intake"
                className={`flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-white ${
                  location.pathname === '/intake' ? 'text-[color:var(--accent-primary)]' : 'text-white/50'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                Collection
              </Link>

              {/* My Wall */}
              <Link
                to={user?.id ? `/wall/${user.id}` : '/wall'}
                className={`flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-white ${
                  isMyWall ? 'text-[color:var(--accent-primary)]' : 'text-white/50'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
                My Wall
              </Link>

              {/* Other Walls */}
              <Link
                to="/leaderboard"
                className={`flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-white ${
                  location.pathname === '/leaderboard' ? 'text-[color:var(--accent-primary)]' : 'text-white/50'
                }`}
              >
                <Users className="w-4 h-4" />
                Explore
              </Link>

              {/* Quick Jump (⌘K) */}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('albumwall:open-command-palette'))}
                title="Quick Jump (Ctrl+K / ⌘K)"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-xs text-white/50 hover:text-white transition-all cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <kbd className="text-[10px] font-mono text-white/40">⌘K</kbd>
              </button>

              {/* User chip -> links to Dashboard */}
              <div className="flex items-center gap-2">
                <Link
                  to="/dashboard"
                  title={`${displayName} — Go to Dashboard`}
                  className="w-8 h-8 rounded-full border border-white/20 bg-white/10 hover:border-[color:var(--accent-primary)]/60 flex items-center justify-center text-[color:var(--accent-primary)] text-sm font-bold transition-colors"
                >
                  {avatarLetter}
                </Link>
                <button
                  id="sign-out-btn"
                  onClick={handleSignOut}
                  title="Sign out"
                  className="text-white/30 hover:text-red-400 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            !isLoginPage && (
              <Link to="/login">
                <button className="text-sm font-medium px-5 py-2 rounded-full border border-white/20 text-[color:var(--accent-primary)] hover:bg-white/10 transition-all duration-200 cursor-pointer">
                  Sign In
                </button>
              </Link>
            )
          )}
        </div>

        {/* ── Mobile Toggle ── */}
        <button
          className="md:hidden text-white/60 hover:text-white transition-colors"
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* ── Mobile Nav ── */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="md:hidden absolute top-full left-0 right-0 bg-background/95 backdrop-blur-xl border-b border-white/[0.06] p-6 flex flex-col gap-5"
          >
            <Link
              to="/wall"
              className="flex items-center gap-2 text-base font-medium text-white/70 hover:text-[color:var(--accent-primary)] transition-colors"
            >
              <Music className="w-5 h-5" /> Dylan's List
            </Link>

            <Link
              to={dylanWallPath}
              className={`flex items-center gap-2 text-base font-medium transition-colors ${
                isDylanWall
                  ? 'text-[color:var(--accent-primary)]'
                  : 'text-white/70 hover:text-[color:var(--accent-primary)]'
              }`}
            >
              <LayoutGrid className="w-5 h-5" /> Dylan's Wall
            </Link>

            <Link
              to="/resume"
              className={`flex items-center gap-2 text-base font-medium transition-colors ${
                location.pathname === '/resume'
                  ? 'text-[color:var(--accent-primary)]'
                  : 'text-white/70 hover:text-[color:var(--accent-primary)]'
              }`}
            >
              <FileText className="w-5 h-5" /> Resume
            </Link>

            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className={`flex items-center gap-2 text-base font-medium transition-colors ${
                    location.pathname === '/dashboard'
                      ? 'text-[color:var(--accent-primary)]'
                      : 'text-white/80 hover:text-[color:var(--accent-primary)]'
                  }`}
                >
                  <LayoutDashboard className="w-5 h-5" /> Dashboard
                </Link>
                <Link
                  to="/intake"
                  className="flex items-center gap-2 text-base font-medium text-white/70 hover:text-[color:var(--accent-primary)] transition-colors"
                >
                  <Sparkles className="w-5 h-5" /> My Collection
                </Link>
                <Link
                  to={user?.id ? `/wall/${user.id}` : '/wall'}
                  className={`flex items-center gap-2 text-base font-medium transition-colors ${
                    isMyWall
                      ? 'text-[color:var(--accent-primary)]'
                      : 'text-white/70 hover:text-[color:var(--accent-primary)]'
                  }`}
                >
                  <LayoutGrid className="w-5 h-5" /> My Wall
                </Link>
                <Link
                  to="/wall-studio"
                  className="flex items-center gap-2 text-base font-medium text-white/70 hover:text-[color:var(--accent-primary)] transition-colors"
                >
                  <FlaskConical className="w-5 h-5" /> Wall Studio
                </Link>
                <Link
                  to="/leaderboard"
                  className="flex items-center gap-2 text-base font-medium text-white/70 hover:text-[color:var(--accent-primary)] transition-colors"
                >
                  <Users className="w-5 h-5" /> Other Users
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    window.dispatchEvent(new CustomEvent('albumwall:open-command-palette'));
                  }}
                  className="flex items-center gap-2 text-base font-medium text-white/70 hover:text-[color:var(--accent-primary)] transition-colors text-left"
                >
                  <Search className="w-5 h-5" /> Quick Jump
                </button>
                <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between">
                  <span className="text-white/40 text-sm truncate max-w-[200px]">
                    {nickname ? `@${nickname}` : user.email}
                  </span>
                  <button
                    onClick={handleSignOut}
                    className="flex items-center gap-1.5 text-red-400 text-sm font-medium hover:text-red-300 transition-colors"
                  >
                    <LogOut className="w-4 h-4" /> Sign out
                  </button>
                </div>
              </>
            ) : (
              !isLoginPage && (
                <Link to="/login" className="inline-block">
                  <button className="text-sm font-medium px-5 py-2.5 rounded-full border border-white/20 text-[color:var(--accent-primary)] hover:bg-white/10 transition-all">
                    Sign In
                  </button>
                </Link>
              )
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

export default Navbar;
