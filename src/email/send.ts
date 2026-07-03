import { Resend } from "resend";
import type { Config } from "../config.js";

export async function sendDigest(
  config: Config["email"],
  digest: { subject: string; html: string; text: string },
): Promise<void> {
  const resend = new Resend(config.resendApiKey);
  const { error } = await resend.emails.send({
    from: config.from,
    to: config.to,
    subject: digest.subject,
    html: digest.html,
    text: digest.text,
  });
  if (error) throw new Error(`Resend send failed: ${JSON.stringify(error)}`);
}
