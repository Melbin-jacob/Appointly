import { expect } from '@playwright/test';

interface MailpitSearch {
  messages: { ID: string; To: { Address: string }[] }[];
}
interface MailpitMessage {
  HTML: string;
  Text: string;
}

const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

/** Wait for the newest email to `to` and return the first link that contains `match`. */
export async function linkFromEmail(to: string, match: string): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
        const search = (await res.json()) as MailpitSearch;
        const first = search.messages[0];
        if (!first) return undefined;
        const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${first.ID}`)).json()) as MailpitMessage;
        const hrefs = [...msg.HTML.matchAll(/href="([^"]+)"/g)].map((m) =>
          (m[1] ?? '').replaceAll('&amp;', '&'),
        );
        link = hrefs.find((h) => h.includes(match));
        return link;
      },
      { timeout: 20_000, message: `email to ${to} with a ${match} link` },
    )
    .toBeTruthy();
  return link ?? '';
}

interface MailpitSummary {
  ID: string;
  Subject: string;
}

/** All emails to `to`, newest first (subjects only). */
export async function emailsTo(to: string): Promise<MailpitSummary[]> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  return ((await res.json()) as { messages: MailpitSummary[] }).messages;
}

/** Wait for an email to `to` whose subject contains `subject`; returns its plain-text body. */
export async function emailText(to: string, subject: string): Promise<string> {
  let id: string | undefined;
  await expect
    .poll(
      async () => {
        id = (await emailsTo(to)).find((m) => m.Subject.includes(subject))?.ID;
        return id;
      },
      { timeout: 20_000, message: `email to ${to} with subject containing "${subject}"` },
    )
    .toBeTruthy();
  const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${id ?? ''}`)).json()) as MailpitMessage;
  return msg.Text;
}

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}
