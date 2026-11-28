'use client';

import { internalApiFetch } from '@/lib/http/api-fetch';
import { DatePicker } from '@/components/ui/DatePicker';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CreateUserForm } from './CreateUserForm';

interface UserRow {
  id: string;
  email: string;
  role: 'ADMIN' | 'USER';
  mustChangePassword: boolean;
  accessExpiresAt: string | null;
  lastLoginIp: string | null;
  createdAt: string;
}

const toDateInputValue = (iso: string | null): string =>
  iso ? iso.slice(0, 10) : '';

const isExpired = (iso: string | null): boolean =>
  iso !== null && new Date(iso).getTime() < Date.now();

interface UserRowItemProps {
  user: UserRow;
  onUpdated: () => void;
}

function UserRowItem({ user, onUpdated }: Readonly<UserRowItemProps>) {
  const [expiresAt, setExpiresAt] = useState(
    toDateInputValue(user.accessExpiresAt),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expired = isExpired(user.accessExpiresAt);

  const handleSave = async () => {
    setError(null);
    setIsSaving(true);
    try {
      const res = await internalApiFetch(`/api/admin/users/${user.id}`, {
        method: 'patch',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresAt: expiresAt || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '갱신에 실패했습니다.');
        return;
      }
      onUpdated();
    } catch {
      setError('갱신 중 오류가 발생했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`${user.email} 계정을 삭제하시겠습니까?`)) return;
    setError(null);
    setIsDeleting(true);
    try {
      const res = await internalApiFetch(`/api/admin/users/${user.id}`, {
        method: 'delete',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '삭제에 실패했습니다.');
        return;
      }
      onUpdated();
    } catch {
      setError('삭제 중 오류가 발생했습니다.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <tr className="border-b border-zinc-100 dark:border-zinc-800">
      <td className="py-2.5 pr-4 text-sm text-zinc-900 dark:text-zinc-100">
        {user.email}
      </td>
      <td className="py-2.5 pr-4 text-xs font-bold text-zinc-600 dark:text-zinc-400">
        {user.role}
      </td>
      <td className="py-2.5 pr-4 text-xs">
        {user.mustChangePassword ? (
          <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 font-bold">
            초기 비번 미변경
          </span>
        ) : (
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-bold">
            정상
          </span>
        )}
        {expired && (
          <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-400 font-bold">
            만료됨
          </span>
        )}
      </td>
      <td className="py-2.5 pr-4 text-xs text-zinc-600 dark:text-zinc-400">
        {user.lastLoginIp ?? '-'}
      </td>
      <td className="py-2.5">
        <div className="flex items-center gap-2">
          <DatePicker
            id={`expiry-${user.id}`}
            ariaLabel={`${user.email} 만료일`}
            value={expiresAt}
            onChange={setExpiresAt}
            placeholder="무기한"
            className="w-36"
          />
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="text-xs font-bold px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? '저장 중...' : '저장'}
          </button>
        </div>
        {error && (
          <p className="text-[11px] font-semibold text-red-600 dark:text-red-400 mt-1">
            {error}
          </p>
        )}
      </td>
      <td className="py-2.5 pl-4">
        <button
          type="button"
          onClick={handleDelete}
          disabled={isDeleting}
          className="text-xs font-bold px-2.5 py-1 rounded-lg bg-red-100 dark:bg-red-950/60 hover:bg-red-200 dark:hover:bg-red-900 text-red-700 dark:text-red-400 disabled:opacity-50 cursor-pointer"
        >
          {isDeleting ? '삭제 중...' : '삭제'}
        </button>
      </td>
    </tr>
  );
}

export function UserManagementPanel() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // `isLoading` starts `true` and is only cleared here - refetches after a
  // create/update just swap the table contents once the response lands,
  // with no synchronous setState before the first `await` (required so the
  // mount effect below doesn't trip react-hooks/set-state-in-effect).
  const fetchUsers = useCallback(async () => {
    try {
      const res = await internalApiFetch('/api/admin/users');
      const data = await res.json();
      if (res.ok) setUsers(data.users);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return users;
    return users.filter((user) => user.email.toLowerCase().includes(query));
  }, [users, searchQuery]);

  const renderTableBody = () => {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center min-h-40">
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            불러오는 중...
          </p>
        </div>
      );
    }

    if (filteredUsers.length === 0) {
      return (
        <div className="flex items-center justify-center min-h-40">
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            조회 데이터가 없습니다
          </p>
        </div>
      );
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="py-2 pr-4 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                이메일
              </th>
              <th className="py-2 pr-4 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                권한
              </th>
              <th className="py-2 pr-4 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                상태
              </th>
              <th className="py-2 pr-4 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                최근 로그인 IP
              </th>
              <th className="py-2 pr-4 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                만료일
              </th>
              <th className="py-2 pl-4 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                삭제
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((user) => (
              <UserRowItem key={user.id} user={user} onUpdated={fetchUsers} />
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="w-full max-w-3xl space-y-8">
      <div className="flex justify-center">
        <CreateUserForm onCreated={fetchUsers} />
      </div>

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg p-6">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            전체 계정 ({filteredUsers.length}/{users.length})
          </h2>
          <input
            type="search"
            aria-label="이메일 검색"
            placeholder="이메일 검색..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-zinc-900 dark:text-zinc-100 focus:outline-hidden w-48"
          />
        </div>
        {renderTableBody()}
      </div>
    </div>
  );
}
