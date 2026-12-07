'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { LogIn, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { useAuthSpace } from '@/contexts/AuthSpaceContext';
import { isFirebaseConfigured } from '@/lib/firebase';

const DEV_LOGIN_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === 'true';

const DEV_SHORTCUTS = [
  { label: 'Eduardo', email: 'eduardo@exemplo.com', name: 'Eduardo' },
  { label: 'Beatriz', email: 'beatriz@exemplo.com', name: 'Beatriz' },
];

export default function LoginPage() {
  const router = useRouter();
  const {
    user,
    isLoadingAuth,
    authError,
    loginWithGoogle,
    loginWithDevUser,
  } = useAuthSpace();

  const [devEmail, setDevEmail] = useState('');
  const [devName, setDevName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoadingAuth && user) {
      router.replace('/');
    }
  }, [isLoadingAuth, router, user]);

  async function handleGoogleLogin() {
    setError(null);
    setIsSubmitting(true);
    try {
      await loginWithGoogle();
      router.replace('/');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível entrar com sua conta Google.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDevLogin(email: string, name?: string) {
    setError(null);
    setIsSubmitting(true);
    try {
      await loginWithDevUser(email, name);
      router.replace('/');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível conectar ao backend com acesso de desenvolvimento.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDevFormSubmit(event: FormEvent) {
    event.preventDefault();
    await handleDevLogin(devEmail, devName);
  }

  const displayError = error ?? authError;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
            <Wallet className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bem-vindo ao Financeiro
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Controle pessoal e compartilhado, com agenda de contas e passo a
            passo de pagamento.
          </p>
        </div>

        {displayError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {displayError}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={isSubmitting || isLoadingAuth}
            onClick={handleGoogleLogin}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            Entrar com Google
          </button>

          {!isFirebaseConfigured && (
            <p className="text-center text-xs text-slate-500">
              Login Google requer configuração do Firebase no{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5">.env.local</code>.
            </p>
          )}
        </div>

        {DEV_LOGIN_ENABLED && (
          <div className="space-y-4 border-t border-slate-200 pt-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              <span>Acesso rápido (Desenvolvimento)</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {DEV_SHORTCUTS.map((preset) => (
                <button
                  key={preset.email}
                  type="button"
                  disabled={isSubmitting || isLoadingAuth}
                  onClick={() => handleDevLogin(preset.email, preset.name)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                  {preset.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleDevFormSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  E-mail
                </label>
                <input
                  type="email"
                  required
                  value={devEmail}
                  onChange={(e) => setDevEmail(e.target.value)}
                  placeholder="seuemail@exemplo.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nome (opcional)
                </label>
                <input
                  type="text"
                  value={devName}
                  onChange={(e) => setDevName(e.target.value)}
                  placeholder="Como prefere ser chamado"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || isLoadingAuth}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {isSubmitting ? 'Entrando...' : 'Entrar com e-mail de dev'}
              </button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
