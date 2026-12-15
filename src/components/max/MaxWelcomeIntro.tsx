import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Flag } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ThemeKey } from '../../types';
import { triggerCelebration } from '../../utils/celebration';
import { getTodayISO } from '../../utils/format';
import { playTap } from '../../utils/soundEngine';
import { registerOpenModal } from '../motion/BottomSheetModal';
import { EASE_OUT_FAST, useAppMotion } from '../motion/useAppMotion';
import { MaxAvatar } from './MaxAvatar';
import { MaxMood } from './maxBrain';

export const MAX_INTRO_SEEN_KEY = 'meu-controle-max-intro-seen';
export const MAX_DAILY_GREET_KEY = 'meu-controle-max-daily-greet';

interface MaxWelcomeIntroProps {
  isOpen: boolean;
  theme: ThemeKey;
  onClose: () => void;
}

const INTRO_STEPS: Array<{
  mood: MaxMood;
  buttonLabel: string;
}> = [
  { mood: 'hero', buttonLabel: 'Prazer, Max!' },
  { mood: 'pitstop', buttonLabel: 'Show, continua!' },
  { mood: 'privacy', buttonLabel: 'Bora acelerar!' },
];

export function MaxWelcomeIntro({ isOpen, theme, onClose }: MaxWelcomeIntroProps) {
  const { reducedMotion, tapScale } = useAppMotion();
  const [step, setStep] = useState(0);
  const [isFinishing, setIsFinishing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep(0);
    setIsFinishing(false);
    const unregister = registerOpenModal();
    return () => {
      unregister();
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const markSeenAndToday = () => {
    try {
      window.localStorage.setItem(MAX_INTRO_SEEN_KEY, 'true');
      window.localStorage.setItem(MAX_DAILY_GREET_KEY, getTodayISO());
    } catch {
      // ignora indisponibilidade de storage
    }
  };

  const handleSkip = () => {
    if (isFinishing) return;
    playTap();
    markSeenAndToday();
    onClose();
  };

  const handleNext = () => {
    if (isFinishing) return;
    if (step < INTRO_STEPS.length - 1) {
      playTap();
      setStep((prev) => prev + 1);
      return;
    }

    setIsFinishing(true);
    markSeenAndToday();
    triggerCelebration(theme);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 650);
  };

  const currentMood: MaxMood = isFinishing ? 'celebrating' : INTRO_STEPS[step].mood;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="max-welcome-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.22 }}
          className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md"
        >
          <motion.div
            key="max-welcome-card"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 8 }}
            transition={reducedMotion ? { duration: 0 } : EASE_OUT_FAST}
            className="w-full max-w-sm bg-card text-ink rounded-3xl border border-line shadow-2xl p-5 sm:p-6 relative overflow-hidden space-y-4"
          >
            {/* Topo: Indicador de 3 passos + botão Pular */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-1">
                {INTRO_STEPS.map((_, idx) => {
                  const filled = isFinishing || idx <= step;
                  return (
                    <span
                      key={idx}
                      className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                        filled ? 'bg-accent' : 'bg-subtle'
                      }`}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleSkip}
                disabled={isFinishing}
                className="text-xs font-bold text-ink-muted hover:text-ink px-3 py-2 min-h-[36px] rounded-xl hover:bg-subtle transition disabled:opacity-40"
              >
                Pular
              </button>
            </div>

            {/* Palco do Max */}
            <div className="relative flex flex-col items-center justify-center pt-1">
              <div
                aria-hidden="true"
                className="w-36 h-36 rounded-full bg-accent-soft/75 blur-2xl absolute top-2 pointer-events-none"
              />
              <MaxAvatar mood={currentMood} size="lg" asButton />
            </div>

            {/* Balão de fala estilo HQ moderno com setinha apontando para o Max */}
            <div className="relative bg-elevated border border-line rounded-2xl p-4 text-center shadow-sm">
              <span
                aria-hidden="true"
                className="w-3.5 h-3.5 bg-elevated border-l border-t border-line rotate-45 absolute -top-[7px] left-1/2 -translate-x-1/2"
              />

              <AnimatePresence mode="wait">
                <motion.div
                  key={isFinishing ? 'finish' : step}
                  initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={reducedMotion ? { duration: 0 } : { duration: 0.18 }}
                  className="space-y-1.5"
                >
                  {isFinishing ? (
                    <>
                      <p className="text-sm sm:text-base font-extrabold text-ink leading-snug">
                        Largada autorizada! Vamos fazer um excelente mês juntos!
                      </p>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        Estarei ali no canto direito sempre que você precisar.
                      </p>
                    </>
                  ) : step === 0 ? (
                    <>
                      <p className="text-sm sm:text-base font-extrabold text-ink leading-snug">
                        E aí! Eu sou o <strong className="text-accent-soft-ink">Max</strong>, seu
                        piloto e companheiro aqui no app.
                      </p>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        Vou correr do seu lado para deixar suas contas, gastos e investimentos
                        sempre no ritmo certo.
                      </p>
                    </>
                  ) : step === 1 ? (
                    <>
                      <p className="text-sm sm:text-base font-extrabold text-ink leading-snug">
                        Fico de olho na pista pra você não precisar fazer conta de cabeça.
                      </p>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        Aviso quando uma conta entra no box, mostro quanto dá para gastar por dia e
                        abro atalhos rápidos quando precisar.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm sm:text-base font-extrabold text-ink leading-snug">
                        E relaxa: ativou o Modo Privacidade? Eu abaixo a viseira na hora! Pronto para
                        a largada?
                      </p>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        Sempre que quiser falar comigo, é só tocar em mim no cantinho da tela.
                      </p>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Botão principal do passo */}
            <motion.button
              type="button"
              whileTap={tapScale}
              disabled={isFinishing}
              onClick={handleNext}
              className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg font-extrabold text-sm sm:text-base py-3.5 px-5 rounded-2xl shadow-md transition disabled:opacity-80"
            >
              {isFinishing ? (
                <>
                  <Flag className="w-4 h-4" />
                  <span>Acelerando...</span>
                </>
              ) : (
                <>
                  <span>{INTRO_STEPS[step].buttonLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
