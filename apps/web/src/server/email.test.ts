import { afterEach, describe, expect, it, vi } from 'vitest';

let env: Record<string, string | undefined> = {};
vi.mock('@/server/env', () => ({ serverEnv: () => env }));
vi.mock('./env', () => ({ serverEnv: () => env }));

const { sendEmail } = await import('./email');

const mail = { to: 'a@example.com', subject: 'S', text: 'T', html: '<p>T</p>', kind: 'test' };

function stubFetch() {
  const fetchMock = vi.fn((_url: URL | string, _init?: RequestInit) =>
    Promise.resolve(new Response('{}', { status: 200 })),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sendEmail transports', () => {
  it('without Resend or Mailpit, sends nothing', async () => {
    env = {};
    const f = stubFetch();
    await expect(sendEmail(mail)).resolves.toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('in local dev, delivers to Mailpit', async () => {
    env = { MAILPIT_URL: 'http://127.0.0.1:54324' };
    const f = stubFetch();
    await expect(sendEmail(mail)).resolves.toBe(true);
    const [url, init] = f.mock.calls[0] ?? [];
    expect(String(url)).toBe('http://127.0.0.1:54324/api/v1/send');
    expect(JSON.parse(init?.body as string)).toMatchObject({
      To: [{ Email: 'a@example.com' }],
      Subject: 'S',
      Text: 'T',
      HTML: '<p>T</p>',
    });
  });

  it('never uses Mailpit in production, and Resend wins when configured', async () => {
    env = { MAILPIT_URL: 'http://127.0.0.1:54324', VERCEL_ENV: 'production' };
    const f = stubFetch();
    await expect(sendEmail(mail)).resolves.toBe(false);
    expect(f).not.toHaveBeenCalled();

    env = { MAILPIT_URL: 'http://127.0.0.1:54324', RESEND_API_KEY: 're_test' };
    await sendEmail(mail);
    expect(String(f.mock.calls[0]?.[0])).toBe('https://api.resend.com/emails');
  });
});
