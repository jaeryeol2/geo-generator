import { requireUserSession } from '@/lib/auth/require-admin';
import { NextRequest, NextResponse } from 'next/server';
import { appFetch } from 'app-fetch';

const checkOllamaAvailable = async (): Promise<boolean> => {
  const endpoint = (
    process.env.OLLAMA_ENDPOINT || 'http://localhost:11434'
  ).trim();
  try {
    const res = await appFetch(`${endpoint}/api/tags`, { timeout: 1500 });
    return res.ok;
  } catch {
    return false;
  }
};

export async function GET(req: NextRequest) {
  if (!(await requireUserSession(req))) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }

  const geminiAvailable = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openaiAvailable = Boolean(process.env.OPENAI_API_KEY?.trim());
  const claudeAvailable = Boolean(
    process.env.ANTHROPIC_API_KEY?.trim() || process.env.CLAUDE_API_KEY?.trim(),
  );
  const ollamaAvailable = await checkOllamaAvailable();

  return NextResponse.json({
    gemini: geminiAvailable,
    openai: openaiAvailable,
    claude: claudeAvailable,
    ollama: ollamaAvailable,
  });
}
