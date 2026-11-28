import { requireAdminSession } from '@/lib/auth/require-admin';
import { prisma } from '@/lib/db/prisma';
import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const session = await requireAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: '권한이 없습니다.' }, { status: 403 });
  }

  const { id } = await params;

  try {
    const body = await req.json();
    const { expiresAt, forceLogout } = body;

    const data: Prisma.UserUpdateInput = {};

    if ('expiresAt' in body) {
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
      data.accessExpiresAt = accessExpiresAt;
    }

    if (forceLogout) {
      data.tokenVersion = { increment: 1 };
    }

    const user = await prisma.user.update({
      where: { id },
      data,
      select: { id: true, email: true, accessExpiresAt: true, tokenVersion: true },
    });

    return NextResponse.json(user);
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2025'
    ) {
      return NextResponse.json(
        { error: '존재하지 않는 계정입니다.' },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { error: '만료일 갱신 중 오류가 발생했습니다.' },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const session = await requireAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: '권한이 없습니다.' }, { status: 403 });
  }

  const { id } = await params;

  if (id === session.sub) {
    return NextResponse.json(
      { error: '본인 계정은 삭제할 수 없습니다.' },
      { status: 400 },
    );
  }

  try {
    const target = await prisma.user.findUnique({
      where: { id },
      select: { role: true },
    });
    if (!target) {
      return NextResponse.json(
        { error: '존재하지 않는 계정입니다.' },
        { status: 404 },
      );
    }
    if (target.role === 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'SUPER_ADMIN 계정은 삭제할 수 없습니다.' },
        { status: 403 },
      );
    }

    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2025'
    ) {
      return NextResponse.json(
        { error: '존재하지 않는 계정입니다.' },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { error: '계정 삭제 중 오류가 발생했습니다.' },
      { status: 500 },
    );
  }
}
