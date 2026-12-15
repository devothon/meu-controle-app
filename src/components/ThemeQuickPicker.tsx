import { motion } from 'framer-motion';
import { Palette } from 'lucide-react';
import { THEMES } from '../data/initialData';
import { ThemeKey } from '../types';
import { playTap } from '../utils/soundEngine';
import { useAppMotion } from './motion/useAppMotion';

interface ThemeQuickPickerProps {
  theme: ThemeKey;
  onChangeTheme: (theme: ThemeKey) => void;
}

export function ThemeQuickPicker({ theme, onChangeTheme }: ThemeQuickPickerProps) {
  const { reducedMotion } = useAppMotion();

  return (
    <div
      className="inline-flex items-center gap-1.5 bg-card border border-line rounded-2xl px-2.5 py-1.5 shadow-sm"
      role="group"
      aria-label="Escolher cor do aplicativo"
    >
      <Palette className="w-3.5 h-3.5 text-ink-muted mr-0.5 hidden sm:block" />
      {THEMES.map((t) => {
        const active = theme === t.key;
        const isPB = t.key === 'pb';
        return (
          <motion.button
            key={t.key}
            type="button"
            whileTap={reducedMotion ? undefined : { scale: 0.88 }}
            onClick={() => {
              playTap();
              onChangeTheme(t.key);
            }}
            title={`Tema ${t.label}`}
            aria-label={`Tema ${t.label}`}
            className={`relative w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
              active
                ? 'scale-110 ring-2 ring-offset-2 ring-accent ring-offset-card'
                : 'opacity-80 hover:opacity-100 hover:scale-105'
            }`}
            style={{
              background: isPB
                ? 'linear-gradient(135deg, #09090B 50%, #FAFAFA 50%)'
                : t.dotColor,
              border: isPB ? '1px solid #71717A' : 'none',
            }}
          />
        );
      })}
    </div>
  );
}
