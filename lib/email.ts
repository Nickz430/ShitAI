import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = process.env.RESEND_FROM_EMAIL ?? "noreply@shiftpilot.app";

export async function sendWelcomeEmail(to: string, name: string) {
  return resend.emails.send({
    from: FROM,
    to,
    subject: "Welcome to ShiftPilot!",
    html: `
      <h1>Welcome to ShiftPilot, ${name}!</h1>
      <p>Your account is ready. Start building smarter schedules today.</p>
      <p><a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard">Go to Dashboard</a></p>
    `,
  });
}

export async function sendScheduleEmail(
  to: string[],
  employeeName: string,
  orgName: string,
  period: string,
  shiftsHtml: string
) {
  return resend.emails.send({
    from: FROM,
    to,
    subject: `Your Schedule for ${period} — ${orgName}`,
    html: `
      <h1>Hi ${employeeName},</h1>
      <p>Your upcoming schedule for <strong>${period}</strong> at <strong>${orgName}</strong> is ready.</p>
      ${shiftsHtml}
      <p>Please contact your scheduler if you have any questions.</p>
    `,
  });
}

export async function sendSchedulePublishedEmail(
  to: string,
  orgName: string,
  period: string
) {
  return resend.emails.send({
    from: FROM,
    to,
    subject: `Schedule Published — ${period}`,
    html: `
      <p>The schedule for <strong>${period}</strong> at <strong>${orgName}</strong> has been published.</p>
      <p><a href="${process.env.NEXT_PUBLIC_APP_URL}/calendar">View Schedule</a></p>
    `,
  });
}
