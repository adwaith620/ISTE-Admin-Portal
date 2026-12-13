import nodemailer from "nodemailer";

export async function sendPasswordResetEmail(toEmail: string, resetUrl: string): Promise<void> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error(
      "Google SMTP is not configured. Add GMAIL_USER and GMAIL_APP_PASSWORD to .env.local.",
    );
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"ISTE · Athena Admin" <${user}>`,
    to: toEmail,
    subject: "Reset your ISTE · Athena Admin password",
    text: `You requested a password reset for ISTE · Athena Admin.\n\nOpen this link to create a new password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #18181b;">
        <h2 style="font-size: 18px; font-weight: 600; margin: 0 0 12px;">Reset your password</h2>
        <p style="font-size: 14px; line-height: 1.5; color: #52525b; margin: 0 0 20px;">
          You requested a password reset for your <strong>ISTE · Athena Admin</strong> account. Click the button below to create a new password.
        </p>
        <a href="${resetUrl}" style="display: inline-block; background: #18181b; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 500; padding: 10px 18px; border-radius: 6px;">
          Create New Password
        </a>
        <p style="font-size: 12px; line-height: 1.5; color: #71717a; margin: 20px 0 0;">
          If the button doesn't work, copy and paste this link:<br/>
          <span style="word-break: break-all; color: #18181b;">${resetUrl}</span>
        </p>
      </div>
    `,
  });
}
