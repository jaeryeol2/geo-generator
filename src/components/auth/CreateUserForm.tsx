'use client';

import { internalApiFetch } from '@/lib/http/api-fetch';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { useState } from 'react';

const ROLE_OPTIONS = [
  { value: 'USER' as const, label: 'USER' },
  { value: 'ADMIN' as const, label: 'ADMIN' },
];

interface CreateUserFormProps {
  onCreated: () => void;
}

interface CreatedResult {
  email: string;
  emailSent: boolean;
  tempPassword?: string;
}

export function CreateUserForm({ onCreated }: Readonly<CreateUserFormProps>) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'USER'>('USER');
  const [expiresAt, setExpiresAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreatedResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setIsSubmitting(true);
    try {
      const res = await internalApiFetch('/api/admin/users', {
        method: 'post',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          role,
          expiresAt: expiresAt || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '계정 생성에 실패했습니다.');
        return;
      }
      setResult({
        email: data.email,
        emailSent: data.emailSent,
        tempPassword: data.tempPassword,
      });
      setEmail('');
      setRole('USER');
      setExpiresAt('');
      onCreated();
    } catch {
      setError('계정 생성 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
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
          계정 생성
        </h1>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
          새 사용자 계정을 만듭니다. 초기 비밀번호는 자동 생성되어 이메일로
          전달됩니다. (관리자 전용)
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="new-email"
          className="text-xs font-semibold text-zinc-800 dark:text-zinc-200"
        >
          이메일
        </label>
        <input
          id="new-email"
          type="email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full text-sm bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="new-role"
          className="text-xs font-semibold text-zinc-800 dark:text-zinc-200"
        >
          권한
        </label>
        <Select
          id="new-role"
          value={role}
          onChange={(next) => setRole(next)}
          options={ROLE_OPTIONS}
          ariaLabel="권한"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="new-expires-at"
          className="text-xs font-semibold text-zinc-800 dark:text-zinc-200"
        >
          계정 만료일 (선택, 비워두면 무기한)
        </label>
        <DatePicker
          id="new-expires-at"
          value={expiresAt}
          onChange={setExpiresAt}
          ariaLabel="계정 만료일"
          placeholder="무기한"
        />
      </div>

      {error && (
        <p className="text-xs font-semibold text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {result && (
        <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 space-y-1">
          <p>{result.email} 계정이 생성되었습니다.</p>
          {result.emailSent ? (
            <p>초기 비밀번호를 이메일로 발송했습니다.</p>
          ) : (
            <p className="text-amber-700 dark:text-amber-400">
              이메일 발송이 설정되지 않아 자동 전송하지 못했습니다. 임시
              비밀번호를 직접 전달해주세요: <strong>{result.tempPassword}</strong>
            </p>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full text-sm font-semibold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-pill px-3 py-2.5 disabled:opacity-50 cursor-pointer active:scale-[0.97] transition-transform"
      >
        {isSubmitting ? '생성 중...' : '계정 생성'}
      </button>
    </form>
  );
}
