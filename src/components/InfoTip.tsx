import { HelpCircle, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface InfoTipProps {
  text: string;
  title?: string;
  variant?: 'default' | 'hero';
  label?: string;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  placeAbove: boolean;
}

/**
 * Ícone discreto "?" compatível com toque (iPhone/Android) e clique (PC).
 * Usa Portal para evitar cortes por overflow-hidden e herança de cor em cards escuros/gradiente.
 */
export function InfoTip({
  text,
  title,
  variant = 'default',
  label = 'Entender melhor',
}: InfoTipProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const computePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;

    const rect = el.getBoundingClientRect();
    const margin = 12;
    const width = Math.min(288, Math.max(220, window.innerWidth - margin * 2));
    const centeredLeft = rect.left + rect.width / 2 - width / 2;
    const left = Math.min(
      Math.max(margin, centeredLeft),
      Math.max(margin, window.innerWidth - width - margin)
    );

    const placeAbove = rect.bottom + 170 > window.innerHeight && rect.top > 150;
    const top = placeAbove ? Math.max(margin, rect.top - 8) : rect.bottom + 8;

    setCoords({ top, left, width, placeAbove });
  }, []);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (isOpen) {
      setIsOpen(false);
      return;
    }

    computePosition();
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleCloseOnViewportChange = () => {
      setIsOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('scroll', handleCloseOnViewportChange, true);
    window.addEventListener('resize', handleCloseOnViewportChange);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleCloseOnViewportChange, true);
      window.removeEventListener('resize', handleCloseOnViewportChange);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        title={label}
        aria-label={label}
        className={`w-5 h-5 rounded-full inline-flex items-center justify-center transition shrink-0 ${
          variant === 'hero'
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-subtle hover:bg-accent-soft text-ink-muted hover:text-accent-soft-ink border border-line'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.placeAbove ? 'translateY(-100%)' : undefined,
            }}
            className="z-[70] rounded-2xl bg-card text-ink border border-line shadow-2xl p-3.5 text-xs leading-relaxed font-normal text-left space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                {title && (
                  <p className="font-extrabold text-ink text-xs leading-snug">{title}</p>
                )}
                <p className="text-ink-secondary leading-relaxed">{text}</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                }}
                className="p-1 rounded-lg text-ink-muted hover:text-ink hover:bg-subtle transition shrink-0"
                aria-label="Fechar explicação"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                }}
                className="text-[11px] font-extrabold text-accent-soft-ink hover:underline"
              >
                Entendi
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
