import { AUTH_COOKIE_NAME, signAuthToken } from '@/lib/auth/jwt';
import { verifyPassword } from '@/lib/auth/password';
import { prisma } from '@/lib/db/prisma';
import { getClientIp } from '@/lib/http/get-client-ip';
import { NextRequest, NextResponse } from 'next/server';

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days, matches signAuthToken's default expiry

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password } = body;

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      return NextResponse.json(
        { error: '이메일과 비밀번호를 입력해주세요.' },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    const isValid = user ? await verifyPassword(password, user.passwordHash) : false;

    if (!user || !isValid) {
      return NextResponse.json(
        { error: '이메일 또는 비밀번호가 올바르지 않습니다.' },
        { status: 401 },
      );
    }

    if (user.accessExpiresAt && user.accessExpiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        { error: '계정이 만료되었습니다. 관리자에게 문의하세요.' },
        { status: 403 },
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginIp: getClientIp(req) },
    });

    const token = await signAuthToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      tokenVersion: user.tokenVersion,
    });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: '로그인 중 오류가 발생했습니다.' },
      { status: 500 },
    );
  }
}
