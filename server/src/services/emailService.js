import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const testOutbox = [];
const developmentDirectory = path.resolve(process.cwd(), '.dev-emails');

async function sendWithSmtp({ to, subject, text }) {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
  });
  await transport.sendMail({ from: env.EMAIL_FROM, to, subject, text });
}

async function sendToDevelopmentFile({ to, subject, text }) {
  await mkdir(developmentDirectory, { recursive: true });
  const filename = `${Date.now()}-${randomUUID()}.json`;
  await writeFile(
    path.join(developmentDirectory, filename),
    JSON.stringify({ to, subject, text, createdAt: new Date().toISOString() }, null, 2),
    { flag: 'wx', mode: 0o600 },
  );
}

export const emailService = {
  async sendPasswordReset({ to, token }) {
    const resetUrl = new URL(env.PASSWORD_RESET_BASE_URL);
    resetUrl.searchParams.set('token', token);
    const message = {
      to,
      subject: 'Reset your BuildTrack password',
      text: `Use this one-time link to reset your BuildTrack password: ${resetUrl.toString()}\n\nIf you did not request this, ignore this email.`,
    };

    if (env.NODE_ENV === 'test') {
      testOutbox.push(message);
      return;
    }
    if (env.NODE_ENV === 'production') {
      await sendWithSmtp(message);
      return;
    }
    await sendToDevelopmentFile(message);
  },
};

export function getTestOutbox() {
  return testOutbox;
}
