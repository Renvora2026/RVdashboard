const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

const escapeHtml = (str) =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const isBrevoConfigured = () =>
  Boolean((process.env.BREVO_API_KEY || '').trim() && (process.env.BREVO_SENDER_EMAIL || '').trim());

export const sendAdminOtpEmail = async ({ toEmail, toName, otp, expiresInMinutes = 10 }) => {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const senderEmail = (process.env.BREVO_SENDER_EMAIL || '').trim();
  const senderName = (process.env.BREVO_SENDER_NAME || 'Renvora Tech').trim();
  const safeName = escapeHtml(toName || 'Admin');
  const safeOtp = escapeHtml(otp);

  if (!apiKey || !senderEmail) {
    throw new Error('Brevo email is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL in .env.');
  }

  const payload = {
    sender: {
      name: senderName,
      email: senderEmail,
    },
    to: [
      {
        email: toEmail,
        name: toName || 'Admin',
      },
    ],
    subject: 'Your Renvora Tech Password Reset OTP',
    textContent: `Hello ${toName || 'Admin'},\n\nYour one-time verification code to reset your Renvora Tech Admin Portal password is: ${otp}\n\nThis code expires in ${expiresInMinutes} minutes. Do not share it with anyone.\n`,
    htmlContent: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="margin: 0 0 12px; color: #0f172a;">Renvora Tech — Password Reset Verification</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.5;">
          Hello ${safeName},<br />
          Use the following 6-digit one-time password (OTP) to reset your Admin Portal password:
        </p>
        <div style="margin: 20px 0; padding: 14px 20px; background: #f1f5f9; border-radius: 8px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #0f172a;">
          ${safeOtp}
        </div>
        <p style="color: #64748b; font-size: 12px; margin: 0;">
          This code expires in ${expiresInMinutes} minutes. If you did not request a password reset, you can safely ignore this email.
        </p>
      </div>
    `,
  };

  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    throw new Error(`Brevo API error (${response.status}): ${bodyText || response.statusText}`);
  }

  return response.json().catch(() => ({}));
};
