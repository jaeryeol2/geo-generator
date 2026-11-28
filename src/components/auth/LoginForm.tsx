'use client';

import { internalApiFetch } from '@/lib/http/api-fetch';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';

interface LoginFormProps {
  redirectTo: string;
}

const REMEMBERED_EMAIL_KEY = 'geo-generator:remembered-email';

const subscribeRememberedEmail = (callback: () => void) => {
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
};

const getRememberedEmailSnapshot = (): string => {
  try {
    return localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
};

const getRememberedEmailServerSnapshot = (): string => '';

export function LoginForm({ redirectTo }: Readonly<LoginFormProps>) {
  const router = useRouter();
  const rememberedEmail = useSyncExternalStore(
    subscribeRememberedEmail,
    getRememberedEmailSnapshot,
    getRememberedEmailServerSnapshot,
  );
  const [emailOverride, setEmailOverride] = useState<string | null>(null);
  const [rememberOverride, setRememberOverride] = useState<boolean | null>(null);
  const email = emailOverride ?? rememberedEmail;
  const rememberEmail = rememberOverride ?? rememberedEmail !== '';
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await internalApiFetch('/api/auth/login', {
        method: 'post',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        setError('이메일 또는 비밀번호가 올바르지 않습니다.');
        return;
      }
      if (rememberEmail) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
      } else {
        localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }
      router.replace(redirectTo);
      router.refresh();
    } catch {
      setError('로그인 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg p-6 space-y-4"
    >
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          로그인
        </h1>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
          GEO Generator에 접속하려면 로그인하세요.
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="text-xs font-semibold text-zinc-800 dark:text-zinc-200"
        >
          이메일
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmailOverride(e.target.value)}
          className="w-full text-sm bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="password"
          className="text-xs font-semibold text-zinc-800 dark:text-zinc-200"
        >
          비밀번호
        </label>
        <input
          id="password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full text-sm bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
        />
      </div>

      <div className="flex items-center gap-2">
        <input
          id="rememberEmail"
          type="checkbox"
          checked={rememberEmail}
          onChange={(e) => setRememberOverride(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-zinc-300 dark:border-zinc-700"
        />
        <label
          htmlFor="rememberEmail"
          className="text-xs text-zinc-600 dark:text-zinc-400"
        >
          계정 저장
        </label>
      </div>

      {error && (
        <p className="text-xs font-semibold text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full text-sm font-semibold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-pill px-3 py-2.5 disabled:opacity-50 cursor-pointer active:scale-[0.97] transition-transform"
      >
        {isSubmitting ? '로그인 중...' : '로그인'}
      </button>
    </form>
  );
}
