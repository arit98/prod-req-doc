import nodemailer from 'nodemailer';

export interface VerificationEmailParams {
  to: string;
  fullName: string;
  verifyUrl: string;
}

function getTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) {
    return nodemailer.createTransport({ jsonTransport: true });
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  return nodemailer.createTransport({
    host,
    port,
    secure,
    ...(user && pass ? { auth: { user, pass } } : {}),
  });
}

/**
 * Sends an email verification link to a newly registered user.
 *
 * When `SMTP_HOST` is configured, delivers via SMTP. Otherwise falls back to
 * nodemailer's JSON transport and logs the verification URL for local dev.
 */
export async function sendVerificationEmail({
  to,
  fullName,
  verifyUrl,
}: VerificationEmailParams): Promise<void> {
  const from = process.env.SMTP_FROM?.trim() || 'Digital Heroes <noreply@digitalheroes.local>';
  const transporter = getTransporter();

  const subject = 'Verify your Digital Heroes account';
  const text = [
    `Hi ${fullName},`,
    '',
    'Thanks for signing up for Digital Heroes.',
    'Please verify your email address before signing in by opening the link below:',
    '',
    verifyUrl,
    '',
    'This link expires in 24 hours.',
  ].join('\n');

  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; color: #111;">
      <h2 style="margin-bottom: 12px;">Verify your email address</h2>
      <p>Hi ${escapeHtml(fullName)},</p>
      <p>Thanks for signing up for Digital Heroes. Please verify your email address before signing in:</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(verifyUrl)}" style="background: #ff5500; color: #fff; padding: 10px 18px; text-decoration: none; font-weight: 600; display: inline-block;">
          Verify email address
        </a>
      </p>
      <p style="font-size: 13px; color: #555;">Or copy and paste this URL into your browser:<br />${escapeHtml(verifyUrl)}</p>
      <p style="font-size: 12px; color: #777;">This link expires in 24 hours.</p>
    </div>
  `.trim();

  await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });

  if (!process.env.SMTP_HOST?.trim()) {
    console.info(`[smtp] Verification email (dev/no-SMTP) for ${to}: ${verifyUrl}`);
  }
}

export interface PasswordResetEmailParams {
  to: string;
  fullName: string;
  resetUrl: string;
}

/**
 * Sends a password reset link to a user who requested one.
 *
 * When `SMTP_HOST` is configured, delivers via SMTP. Otherwise falls back to
 * nodemailer's JSON transport and logs the reset URL for local dev.
 */
export async function sendPasswordResetEmail({
  to,
  fullName,
  resetUrl,
}: PasswordResetEmailParams): Promise<void> {
  const from = process.env.SMTP_FROM?.trim() || 'Digital Heroes <noreply@digitalheroes.local>';
  const transporter = getTransporter();

  const subject = 'Reset your Digital Heroes password';
  const text = [
    `Hi ${fullName},`,
    '',
    'We received a request to reset your Digital Heroes password.',
    'Open the link below to choose a new password:',
    '',
    resetUrl,
    '',
    'This link expires in 1 hour. If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; color: #111;">
      <h2 style="margin-bottom: 12px;">Reset your password</h2>
      <p>Hi ${escapeHtml(fullName)},</p>
      <p>We received a request to reset your Digital Heroes password. Click the button below to choose a new password:</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(resetUrl)}" style="background: #ff5500; color: #fff; padding: 10px 18px; text-decoration: none; font-weight: 600; display: inline-block;">
          Reset password
        </a>
      </p>
      <p style="font-size: 13px; color: #555;">Or copy and paste this URL into your browser:<br />${escapeHtml(resetUrl)}</p>
      <p style="font-size: 12px; color: #777;">This link expires in 1 hour. If you did not request this, you can safely ignore this email.</p>
    </div>
  `.trim();

  await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });

  if (!process.env.SMTP_HOST?.trim()) {
    console.info(`[smtp] Password reset email (dev/no-SMTP) for ${to}: ${resetUrl}`);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
