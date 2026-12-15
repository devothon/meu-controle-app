import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Smartphone,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { isCloudConfigured, supabase, translateAuthError } from '../services/supabase';
import { playTap } from '../utils/soundEngine';
import { BottomSheetModal } from './motion/BottomSheetModal';
import { SPRING_SNAPPY, useAppMotion } from './motion/useAppMotion';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (msg: string) => void;
}

export function AuthModal({ isOpen, onClose, onAuthSuccess }: AuthModalProps) {
  const { reducedMotion } = useAppMotion();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const resetMessages = () => {
    setError('');
    setInfoMessage('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!supabase) {
      setError('A nuvem ainda não foi configurada nas variáveis de ambiente.');
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Informe seu e-mail.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'forgot') {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: window.location.origin,
        });
        if (resetErr) {
          setError(translateAuthError(resetErr.message));
        } else {
          setInfoMessage(
            'Enviamos um link de recuperação para o seu e-mail! Confira a caixa de entrada e o spam.'
          );
        }
        return;
      }

      if (password.length < 6) {
        setError('Sua senha precisa ter pelo menos 6 caracteres.');
        return;
      }

      if (mode === 'login') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) {
          setError(translateAuthError(signInErr.message));
          return;
        }
        onAuthSuccess('Bem-vindo de volta! Sincronizando seus dados...');
        onClose();
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (signUpErr) {
          setError(translateAuthError(signUpErr.message));
          return;
        }
        if (data.session) {
          onAuthSuccess('Conta criada com sucesso! Sincronização ativada.');
          onClose();
        } else {
          setInfoMessage(
            'Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme lá e depois clique em Entrar.'
          );
          setMode('login');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="sm:max-w-md"
      panelClassName="px-5 pb-5 pt-2 sm:p-6 max-h-[92vh] overflow-y-auto space-y-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-ink tracking-tight">
              {mode === 'forgot'
                ? 'Recuperar senha'
                : mode === 'signup'
                  ? 'Criar conta gratuita'
                  : 'Sincronizar na nuvem'}
            </h2>
            <p className="text-xs text-ink-muted">
              Use no computador e no celular sempre atualizados
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition"
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {!isCloudConfigured ? (
        <div className="rounded-2xl bg-subtle border border-line p-4 space-y-2.5 text-xs sm:text-sm text-ink-secondary">
          <p className="font-extrabold text-ink">Nuvem ainda não configurada neste ambiente</p>
          <p>
            O aplicativo está operando normalmente no <strong>modo local</strong> (tudo salvo com
            segurança neste aparelho).
          </p>
          <p className="text-xs text-ink-muted">
            Para ligar a sincronização com o Supabase, siga os 4 passos do arquivo{' '}
            <code>SETUP_NUVEM.md</code> na raiz do projeto.
          </p>
        </div>
      ) : (
        <>
          {mode !== 'forgot' && (
            <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-subtle border border-line">
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setMode('login');
                  resetMessages();
                }}
                className={`relative py-2 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition ${
                  mode === 'login' ? 'text-accent-fg' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {mode === 'login' && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                    className="absolute inset-0 rounded-xl bg-accent shadow-sm"
                  />
                )}
                <span className="relative z-10">Entrar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setMode('signup');
                  resetMessages();
                }}
                className={`relative py-2 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition ${
                  mode === 'signup' ? 'text-accent-fg' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {mode === 'signup' && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                    className="absolute inset-0 rounded-xl bg-accent shadow-sm"
                  />
                )}
                <span className="relative z-10">Criar conta</span>
              </button>
            </div>
          )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-bold text-ink-secondary mb-1.5"
                >
                  Seu e-mail
                </label>
                <div className="relative flex items-center">
                  <Mail className="w-4 h-4 text-ink-muted absolute left-3.5" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-subtle border border-line text-base font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="auth-password"
                      className="text-xs font-bold text-ink-secondary"
                    >
                      Senha
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          resetMessages();
                        }}
                        className="text-xs font-bold text-accent-soft-ink hover:underline"
                      >
                        Esqueci minha senha
                      </button>
                    )}
                  </div>

                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-ink-muted absolute left-3.5" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo de 6 caracteres"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-subtle border border-line text-base font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 text-ink-muted hover:text-ink"
                      aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs font-semibold text-rose-500">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {infoMessage && (
                <div className="flex items-start gap-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs font-semibold text-emerald-500">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg font-bold text-base py-3.5 rounded-2xl shadow-md transition"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : mode === 'forgot' ? (
                  <KeyRound className="w-5 h-5" />
                ) : (
                  <Cloud className="w-5 h-5" />
                )}
                <span>
                  {mode === 'forgot'
                    ? 'Enviar link de recuperação'
                    : mode === 'signup'
                      ? 'Criar minha conta'
                      : 'Entrar e sincronizar'}
                </span>
              </button>

              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    resetMessages();
                  }}
                  className="w-full text-center text-xs font-bold text-ink-muted hover:text-ink py-1"
                >
                  Voltar para o login
                </button>
              )}
            </form>
          </>
        )}

        <div className="pt-2 border-t border-line-subtle">
          <button
            type="button"
            onClick={onClose}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-subtle hover:opacity-90 text-xs sm:text-sm font-bold text-ink-secondary transition"
          >
            <Smartphone className="w-4 h-4" />
            Continuar sem conta (só neste aparelho)
          </button>
        </div>
    </BottomSheetModal>
  );
}

export default AuthModal;
