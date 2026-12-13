import { Link } from 'react-router-dom';
import { ArrowLeft, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { PixelThemeTokens } from './wall-studio/pixelTheme';
import { pixelShadow } from './wall-studio/pixelTheme';

interface BackToDashboardProps {
  variant?: 'default' | 'pixel';
  pixelTheme?: PixelThemeTokens;
  className?: string;
  label?: string;
}

/**
 * Consistent navigation button to return to `/dashboard` from walls,
 * collection pages, and studio views. Only renders when signed in.
 */
export default function BackToDashboard({
  variant = 'default',
  pixelTheme,
  className = '',
  label = 'Back to Dashboard',
}: BackToDashboardProps) {
  const { user } = useAuth();
  if (!user) return null;

  if (variant === 'pixel' && pixelTheme) {
    return (
      <Link
        to="/dashboard"
        className={`inline-flex items-center gap-2 px-3 py-2 text-[10px] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 ${className}`}
        style={{
          fontFamily: '"Press Start 2P", monospace',
          backgroundColor: pixelTheme.badgeBg,
          color: pixelTheme.textMain,
          border: `3px solid ${pixelTheme.shellBorder}`,
          boxShadow: pixelShadow(pixelTheme.shellBorder, 3),
        }}
        title="Return to Dashboard"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        DASHBOARD
      </Link>
    );
  }

  return (
    <Link
      to="/dashboard"
      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border border-white/10 bg-white/[0.04] text-white/65 hover:text-white hover:bg-white/[0.08] hover:border-[color:var(--accent-primary)]/40 transition-all duration-200 group active:scale-[0.98] ${className}`}
    >
      <ArrowLeft className="w-3.5 h-3.5 text-[color:var(--accent-primary)] group-hover:-translate-x-0.5 transition-transform duration-200" />
      <LayoutDashboard className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 transition-opacity" />
      <span>{label}</span>
    </Link>
  );
}
