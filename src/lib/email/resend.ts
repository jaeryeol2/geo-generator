const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'GEO Generator <onboarding@resend.dev>';

/**
 * Sends the admin-created account's temp password by email via Resend.
 * Returns `sent: false` (never throws) whenever `RESEND_API_KEY` isn't
 * configured yet or the API call fails, so callers can fall back to
 * showing the temp password directly in the admin UI instead.
 */
export const sendTempPasswordEmail = async (
  to: string,
  tempPassword: string,
): Promise<{ sent: boolean }> => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false };
  }

  try {
    const res = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || DEFAULT_FROM,
        to: [to],
        subject: 'GEO Generator 계정이 생성되었습니다',
        html: `
          <p>GEO Generator 계정이 생성되었습니다.</p>
          <p>이메일: <strong>${to}</strong></p>
          <p>초기 비밀번호: <strong>${tempPassword}</strong></p>
          <p>로그인 후 새 비밀번호로 변경해주세요.</p>
        `,
      }),
    });
    return { sent: res.ok };
  } catch {
    return { sent: false };
  }
};
