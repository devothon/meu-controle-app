import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isCloudConfigured: boolean = Boolean(
  rawUrl && rawAnonKey && /^https?:\/\//i.test(rawUrl)
);

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/** Traduz mensagens técnicas do Supabase Auth para português simples e acolhedor */
export function translateAuthError(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();

  if (msg.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos. Confira os dados e tente novamente.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Esse e-mail já tem uma conta cadastrada. Mude para "Entrar" logo acima!';
  }
  if (msg.includes('password should be at least')) {
    return 'Sua senha precisa ter pelo menos 6 caracteres.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Confirme o link que enviamos para o seu e-mail antes de entrar (ou desative a confirmação no painel do Supabase).';
  }
  if (msg.includes('unable to validate email') || msg.includes('invalid format')) {
    return 'Digite um endereço de e-mail válido.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('security purposes')) {
    return 'Muitas tentativas seguidas. Aguarde um minutinho antes de tentar de novo.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Sem conexão com a internet no momento. Seus dados continuam salvos neste aparelho!';
  }

  return 'Não foi possível concluir agora. Verifique seus dados e tente novamente.';
}
