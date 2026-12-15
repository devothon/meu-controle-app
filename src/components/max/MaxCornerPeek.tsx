import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import { ArrowRight, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TabKey } from '../../types';
import { getTodayISO } from '../../utils/format';
import { playTap } from '../../utils/soundEngine';
import { useHasOpenModal } from '../motion/BottomSheetModal';
import { SPRING_SNAPPY, useAppMotion } from '../motion/useAppMotion';
import { MAX_MOOD_META } from './maxAnimations';
import { MaxAvatar } from './MaxAvatar';
import { MaxActionType, MaxBrainOutput, MaxMood } from './maxBrain';
import { MAX_DAILY_GREET_KEY, MAX_INTRO_SEEN_KEY } from './MaxWelcomeIntro';

interface MaxCornerPeekProps {
  activeTab: TabKey;
  maxEnabled: boolean;
  introOpen: boolean;
  migrationOpen: boolean;
  privacyMode: boolean;
  isCelebratingLive: boolean;
  pendingCount: number;
  brain: MaxBrainOutput;
  onOpenGuide: () => void;
  onExecuteAction: (actionType: MaxActionType) => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia!';
  if (hour < 18) return 'Boa tarde!';
  return 'Boa noite!';
}

export function MaxCornerPeek({
  activeTab,
  maxEnabled,
  introOpen,
  migrationOpen,
  privacyMode,
  isCelebratingLive,
  pendingCount,
  brain,
  onOpenGuide,
  onExecuteAction,
}: MaxCornerPeekProps) {
  const { reducedMotion, tapScale } = useAppMotion();
  const hasOpenModal = useHasOpenModal();

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [isCompanionInView, setIsCompanionInView] = useState<boolean>(activeTab === 'inicio');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const syncViewport = () => setIsMobileViewport(mq.matches);
    syncViewport();
    mq.addEventListener('change', syncViewport);
    return () => mq.removeEventListener('change', syncViewport);
  }, []);
  const [isPeeking, setIsPeeking] = useState(false);
  const [peekMessage, setPeekMessage] = useState('');
  const [peekMoodOverride, setPeekMoodOverride] = useState<MaxMood | null>(null);
  const [showActionChip, setShowActionChip] = useState(true);

  const autoHideTimerRef = useRef<number | null>(null);
  const prevPrivacyRef = useRef<boolean>(privacyMode);
  const prevCelebratingRef = useRef<boolean>(isCelebratingLive);

  const clearAutoHide = useCallback(() => {
    if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
  }, []);

  const retract = useCallback(() => {
    clearAutoHide();
    setIsPeeking(false);
    setPeekMoodOverride(null);
  }, [clearAutoHide]);

  const showPeek = useCallback(
    (
      message: string,
      durationMs: number,
      options?: { moodOverride?: MaxMood | null; withActionChip?: boolean }
    ) => {
      clearAutoHide();
      setPeekMessage(message);
      setPeekMoodOverride(options?.moodOverride ?? null);
      setShowActionChip(options?.withActionChip ?? true);
      setIsPeeking(true);

      autoHideTimerRef.current = window.setTimeout(() => {
        setIsPeeking(false);
        setPeekMoodOverride(null);
        autoHideTimerRef.current = null;
      }, durationMs);
    },
    [clearAutoHide]
  );

  useEffect(() => {
    return () => clearAutoHide();
  }, [clearAutoHide]);

  // Observa o MaxCompanionCard na tela Início para evitar duplicação visual
  useEffect(() => {
    if (activeTab !== 'inicio' || !maxEnabled) {
      setIsCompanionInView(false);
      return;
    }

    let io: IntersectionObserver | null = null;
    let mo: MutationObserver | null = null;
    let fallbackTimer: number | null = null;
    let cleanupScroll: (() => void) | null = null;

    const checkRectVisibility = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.bottom > 48 && r.top < window.innerHeight;
    };

    const bindObserver = (target: HTMLElement) => {
      setIsCompanionInView(checkRectVisibility(target));

      if (typeof IntersectionObserver !== 'undefined') {
        io = new IntersectionObserver(
          (entries) => {
            const entry = entries[0];
            if (entry) {
              setIsCompanionInView(entry.isIntersecting);
            }
          },
          { threshold: 0.05 }
        );
        io.observe(target);
      }

      const onScrollOrResize = () => {
        setIsCompanionInView(checkRectVisibility(target));
      };
      window.addEventListener('scroll', onScrollOrResize, { passive: true });
      window.addEventListener('resize', onScrollOrResize, { passive: true });
      cleanupScroll = () => {
        window.removeEventListener('scroll', onScrollOrResize);
        window.removeEventListener('resize', onScrollOrResize);
      };
    };

    const existing = document.getElementById('max-companion-card');
    if (existing) {
      bindObserver(existing);
    } else {
      setIsCompanionInView(true);
      mo = new MutationObserver(() => {
        const el = document.getElementById('max-companion-card');
        if (el) {
          mo?.disconnect();
          mo = null;
          if (fallbackTimer !== null) {
            window.clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          bindObserver(el);
        }
      });
      mo.observe(document.body, { childList: true, subtree: true });
      fallbackTimer = window.setTimeout(() => {
        if (!document.getElementById('max-companion-card')) {
          setIsCompanionInView(false);
        }
        mo?.disconnect();
        mo = null;
      }, 900);
    }

    return () => {
      io?.disconnect();
      mo?.disconnect();
      cleanupScroll?.();
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [activeTab, maxEnabled]);

  const blockedByOverlay = hasOpenModal || introOpen || migrationOpen;
  const hiddenForDashboardTop = activeTab === 'inicio' && isCompanionInView;
  const canRenderWidget = maxEnabled && !blockedByOverlay && !hiddenForDashboardTop;

  // Gatilho ao vivo 1: ativar Modo Privacidade (viseira fechada!)
  useEffect(() => {
    const justEnabled = !prevPrivacyRef.current && privacyMode;
    prevPrivacyRef.current = privacyMode;

    if (!justEnabled || !maxEnabled || blockedByOverlay || hiddenForDashboardTop) return;
    showPeek('Viseira fechada! Valores protegidos.', isMobileViewport ? 3000 : 3500, {
      moodOverride: 'privacy',
      withActionChip: false,
    });
  }, [privacyMode, maxEnabled, blockedByOverlay, hiddenForDashboardTop, isMobileViewport, showPeek]);

  // Gatilho ao vivo 2: celebração (meta batida ou última conta quitada)
  useEffect(() => {
    const justCelebrated = !prevCelebratingRef.current && isCelebratingLive;
    prevCelebratingRef.current = isCelebratingLive;

    if (!justCelebrated || !maxEnabled || blockedByOverlay || hiddenForDashboardTop) return;
    showPeek('PÓDIO! Mandou bem demais!', isMobileViewport ? 3500 : 5000, {
      moodOverride: 'celebrating',
      withActionChip: false,
    });
  }, [isCelebratingLive, maxEnabled, blockedByOverlay, hiddenForDashboardTop, isMobileViewport, showPeek]);

  // Gatilho 3: 1ª sessão do dia (apenas desktop/tablet para não sobrepor botões de ação no mobile)
  useEffect(() => {
    if (!canRenderWidget || isMobileViewport || isPeeking) return;
    try {
      const introSeen = window.localStorage.getItem(MAX_INTRO_SEEN_KEY) === 'true';
      if (!introSeen) return;
      const today = getTodayISO();
      const lastGreet = window.localStorage.getItem(MAX_DAILY_GREET_KEY);
      if (lastGreet === today) return;

      window.localStorage.setItem(MAX_DAILY_GREET_KEY, today);
      showPeek(`${getTimeGreeting()} ${brain.headline}`, 7000, {
        withActionChip: true,
      });
    } catch {
      // ignora indisponibilidade de storage
    }
  }, [canRenderWidget, isMobileViewport, isPeeking, brain.headline, showPeek]);

  // Recolhe automaticamente caso algum modal abra ou o MaxCompanionCard volte a aparecer
  useEffect(() => {
    if ((blockedByOverlay || hiddenForDashboardTop) && isPeeking) {
      retract();
    }
  }, [blockedByOverlay, hiddenForDashboardTop, isPeeking, retract]);

  if (!canRenderWidget) return null;
  // No mobile (< md), o Max já fica fixo no cabeçalho superior — nunca estacionar sobre cards/botões
  if (isMobileViewport && !isPeeking) return null;

  const activeMood = peekMoodOverride ?? brain.mood;

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x > 36 || info.velocity.x > 240) {
      playTap();
      retract();
    }
  };

  return (
    <div className="fixed right-0 z-30 bottom-[148px] md:bottom-[104px] pointer-events-none select-none flex items-end justify-end">
      <AnimatePresence mode="wait" initial={false}>
        {isPeeking ? (
          <motion.div
            key="max-corner-peeking"
            initial={reducedMotion ? { opacity: 1 } : { x: 84, opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { x: 0, opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { x: 84, opacity: 0 }}
            transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
            drag={reducedMotion ? false : 'x'}
            dragConstraints={{ left: 0, right: 120 }}
            dragElastic={{ left: 0.04, right: 0.65 }}
            onDragEnd={handleDragEnd}
            className="pointer-events-auto flex items-end gap-1.5 pr-1 cursor-grab active:cursor-grabbing"
          >
            {/* Balão de fala glassmorphism à esquerda (máx 216px para zero overflow em 375px) */}
            <div className="glass-tooltip rounded-2xl p-3 max-w-[216px] shadow-xl relative space-y-2 mb-1">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 bg-card border-r border-t border-line rotate-45 absolute -right-[6px] bottom-5"
              />

              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    retract();
                    onOpenGuide();
                  }}
                  className="text-left text-xs font-bold text-ink leading-snug hover:opacity-85 transition"
                >
                  {peekMessage}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    retract();
                  }}
                  className="p-0.5 rounded-lg text-ink-muted hover:text-ink shrink-0"
                  aria-label="Recolher Max"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {showActionChip && (
                <div className="flex items-center gap-1.5">
                  <motion.button
                    type="button"
                    whileTap={tapScale}
                    onClick={() => {
                      playTap();
                      retract();
                      onExecuteAction(brain.action.actionType);
                    }}
                    className="inline-flex items-center gap-1 bg-accent hover:bg-accent-hover text-accent-fg text-[11px] font-extrabold px-2.5 py-1 rounded-xl shadow-sm transition"
                  >
                    <span>{brain.action.label}</span>
                    <ArrowRight className="w-3 h-3" />
                  </motion.button>
                </div>
              )}
            </div>

            {/* Max espiando inclinado na borda */}
            <div className="-rotate-6 origin-bottom-right shrink-0">
              <MaxAvatar
                mood={activeMood}
                size="md"
                className="!w-[60px] !h-[80px]"
                asButton
                onClick={() => {
                  retract();
                  onOpenGuide();
                }}
              />
            </div>
          </motion.div>
        ) : !isMobileViewport ? (
          <motion.button
            key="max-corner-docked"
            type="button"
            whileTap={tapScale}
            initial={reducedMotion ? { opacity: 1 } : { x: 40, opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { x: 0, opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { x: 40, opacity: 0 }}
            transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
            onClick={() => {
              playTap();
              showPeek(brain.headline, 7000, { withActionChip: true });
            }}
            className="hidden md:flex pointer-events-auto relative items-center pl-1.5 pr-1.5 py-1.5 rounded-l-full bg-card border border-r-0 border-line shadow-lg hover:pr-2.5 transition-all"
            title="Chamar Max"
            aria-label="Chamar Max"
          >
            <MaxAvatar mood={brain.mood} size="sm" />
            {(MAX_MOOD_META[brain.mood].dotClass || pendingCount > 0) && (
              <span
                className={`absolute top-1 left-1 w-2.5 h-2.5 rounded-full ${
                  MAX_MOOD_META[brain.mood].dotClass ?? 'bg-amber-500'
                } ring-2 ring-card`}
                aria-label={
                  pendingCount > 0
                    ? `${pendingCount} contas a pagar`
                    : MAX_MOOD_META[brain.mood].badgeLabel
                }
              />
            )}
          </motion.button>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
