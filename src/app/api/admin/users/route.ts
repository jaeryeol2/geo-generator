import { generateTempPassword, hashPassword } from '@/lib/auth/password';
import { requireAdminSession } from '@/lib/auth/require-admin';
import { prisma } from '@/lib/db/prisma';
import { sendTempPasswordEmail } from '@/lib/email/resend';
import { Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';

const VALID_CREATE_ROLES = new Set<Role>(['ADMIN', 'USER']);

export async function GET(req: NextRequest) {
  const session = await requireAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: '권한이 없습니다.' }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    where: { role: { not: 'SUPER_ADMIN' } },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      role: true,
      mustChangePassword: true,
      accessExpiresAt: true,
      lastLoginIp: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: '권한이 없습니다.' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { email, role, expiresAt } = body;

    if (!email || typeof email !== 'string') {
      return NextResponse.json(
        { error: '이메일을 입력해주세요.' },
        { status: 400 },
      );
    }

    let accessExpiresAt: Date | null = null;
    if (expiresAt) {
      const parsed = new Date(expiresAt);
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json(
          { error: '만료일 형식이 올바르지 않습니다.' },
          { status: 400 },
        );
      }
      accessExpiresAt = parsed;
    }

    const resolvedRole: Role = VALID_CREATE_ROLES.has(role) ? role : 'USER';
    const tempPassword = generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: resolvedRole,
        accessExpiresAt,
        mustChangePassword: true,
      },
    });

    const { sent } = await sendTempPasswordEmail(user.email, tempPassword);

    return NextResponse.json({
      id: user.id,
      email: user.email,
      role: user.role,
      accessExpiresAt: user.accessExpiresAt,
      emailSent: sent,
      // Only handed back when delivery failed/unconfigured, so the admin
      // can relay it manually - never exposed once the email went out.
      tempPassword: sent ? undefined : tempPassword,
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      return NextResponse.json(
        { error: '이미 존재하는 이메일입니다.' },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: '계정 생성 중 오류가 발생했습니다.' },
      { status: 500 },
    );
  }
}
