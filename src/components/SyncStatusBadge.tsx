import { Cloud, CloudOff, RefreshCw, Smartphone } from 'lucide-react';

export type CloudSyncState = 'local' | 'syncing' | 'synced' | 'offline';

interface SyncStatusBadgeProps {
  syncState: CloudSyncState;
  compact?: boolean;
  onClick?: () => void;
}

export function SyncStatusBadge({
  syncState,
  compact = false,
  onClick,
}: SyncStatusBadgeProps) {
  const config: Record<
    CloudSyncState,
    {
      label: string;
      shortLabel: string;
      icon: typeof Cloud;
      classes: string;
      spin?: boolean;
    }
  > = {
    synced: {
      label: 'Sincronizado na nuvem',
      shortLabel: 'Na nuvem',
      icon: Cloud,
      classes: 'bg-emerald-500/12 text-emerald-500 border-emerald-500/30',
    },
    syncing: {
      label: 'Sincronizando...',
      shortLabel: 'Sincronizando',
      icon: RefreshCw,
      classes: 'bg-accent-soft text-accent-soft-ink border-line',
      spin: true,
    },
    offline: {
      label: 'Salvo neste aparelho (offline)',
      shortLabel: 'Offline',
      icon: CloudOff,
      classes: 'bg-amber-500/12 text-amber-500 border-amber-500/30',
    },
    local: {
      label: 'Modo local (sem conta)',
      shortLabel: 'Entrar',
      icon: Smartphone,
      classes: 'bg-card text-ink-secondary border-line hover:text-ink',
    },
  };

  const current = config[syncState];
  const Icon = current.icon;

  return (
    <button
      type="button"
      onClick={onClick}
      title={current.label}
      className={`inline-flex items-center gap-1.5 border rounded-2xl px-3 py-2 min-h-[36px] text-xs font-bold shadow-sm transition active:scale-95 ${current.classes}`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${current.spin ? 'animate-spin' : ''}`} />
      <span>{compact ? current.shortLabel : current.label}</span>
    </button>
  );
}
