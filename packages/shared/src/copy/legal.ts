/**
 * Legal pages (D-17): a corrected DRAFT of the prototype's AI-written text, aligned with what the product does.
 * Not lawyer-reviewed (PRD §7.3 #13) — the pages show a draft banner and are not indexed until review.
 *
 * Placeholders: {product} {entity} {support} {privacy} {billing} {legal} {trialDays} {currency}.
 * A body item that is an array renders as a bullet list.
 */
export type LegalBody = readonly (string | readonly string[])[];
export interface LegalSection {
  readonly id: string;
  readonly heading: string;
  readonly body: LegalBody;
}
export interface LegalPage {
  readonly title: string;
  readonly description: string;
  readonly intro: string;
  readonly sections: readonly LegalSection[];
}

/** Date of this draft (YYYY-MM-DD). Change it with any edit to the text below. */
export const LEGAL_DRAFT_DATE = '2026-12-25';

const terms: LegalPage = {
  title: 'Terms of Service',
  description: 'The agreement between {entity} and businesses that use {product}.',
  intro:
    'These Terms of Service (“Terms”) are an agreement between {entity} (“we”, “us”) and the business or person that creates a {product} account (“you”). By creating an account or using {product} (the “Service”), you agree to these Terms. If you don’t agree, don’t use the Service.',
  sections: [
    {
      id: 'service',
      heading: '1. The Service',
      body: [
        '{product} is an online appointment-booking service for small businesses. It includes a public booking page and website widget for your clients, an admin area for owners, a staff portal, notifications, a waitlist, reviews and related tools.',
        '{product} is a tool. You run your business: you decide which bookings to accept, the services and prices you offer, and the policies you show your clients.',
      ],
    },
    {
      id: 'account',
      heading: '2. Your account',
      body: [
        'You must give accurate information, keep your password private, and be at least the age of majority where you live. You are responsible for what happens under your account, including what your team members do with the access you give them.',
        'You may invite team members. Each invitation gives the person access to your business in the staff portal; you can remove that access at any time.',
      ],
    },
    {
      id: 'clients',
      heading: '3. Your clients’ information',
      body: [
        'When your clients book with you, they give their name, email address and, if they choose, a phone number and a note. You control that information and are responsible for using it lawfully. We process it on your behalf to run the Service, as described in our Privacy Policy.',
        'The Service records each client’s attendance at your business (visits, no-shows and late cancellations) so you can see a reliability badge. You agree to use it only to manage bookings at your business, and to treat clients fairly when you rely on it.',
        'We send your clients the messages the Service needs: booking codes, confirmations, updates, reminders and one review request after a completed visit. Text messages are sent only if the add-on is on and the client agreed. You must not use the Service to send marketing messages to clients without the consent Canada’s Anti-Spam Legislation (CASL) requires.',
      ],
    },
    {
      id: 'trial-billing',
      heading: '4. Trial, prices and billing',
      body: [
        'New accounts get a {trialDays}-day free trial. No payment card is needed for the trial. When it ends, your account becomes read-only until you start a paid plan.',
        'Prices are shown on our pricing page, in Canadian dollars ({currency}), before applicable taxes (GST, HST or QST). Paid plans are billed monthly in advance, on the 1st of each month, for your business and for each team member listed on that date. Adding or removing team members changes the amount from the next bill.',
        'By starting a paid plan you authorize us, through our payment processor, to charge your payment method each month until you cancel. If a payment fails, we may limit the Service to read-only until it is resolved. We will give at least 30 days’ notice of any price change by email.',
      ],
    },
    {
      id: 'acceptable-use',
      heading: '5. Acceptable use',
      body: [
        'You agree not to:',
        [
          'use the Service for anything unlawful, or for services you are not allowed to offer;',
          'impersonate another business or person, or create bookings that are not genuine;',
          'send unsolicited commercial messages in breach of CASL or similar laws;',
          'try to get into other accounts or our systems, test their security without our written permission, or disrupt the Service;',
          'copy, resell or reverse-engineer the Service, except where the law allows it.',
        ],
      ],
    },
    {
      id: 'ip',
      heading: '6. Our property and your content',
      body: [
        'We own the Service, its software, design and trademarks. While your account is in good standing, we give you a limited, non-exclusive, non-transferable right to use it for your business.',
        'You own the content you add (your business details, services, photos and client records). You give us permission to host, copy and display it only as needed to run the Service for you.',
      ],
    },
    {
      id: 'availability',
      heading: '7. Availability and changes',
      body: [
        'We work to keep the Service available and your data safe, but we can’t promise it will be uninterrupted or error-free. We may change features; if a change materially reduces what a paid plan includes, we will tell you in advance and you may cancel.',
      ],
    },
    {
      id: 'liability',
      heading: '8. Limitation of liability',
      body: [
        'To the extent the law allows, we are not liable for indirect, incidental, special or consequential losses, such as lost profits, revenue or goodwill, or for bookings that are missed or double-entered outside the Service. Our total liability for any claim is limited to the fees you paid us in the 12 months before the claim. Nothing in these Terms limits rights you have under consumer protection law that cannot be waived.',
      ],
    },
    {
      id: 'disclaimer',
      heading: '9. Disclaimer',
      body: [
        'Except as these Terms say otherwise and to the extent the law allows, the Service is provided “as is” and “as available”, without warranties of merchantability, fitness for a particular purpose or non-infringement.',
      ],
    },
    {
      id: 'indemnity',
      heading: '10. Indemnity',
      body: [
        'You agree to cover our reasonable costs and losses from claims by third parties (including your clients and team members) that arise from your breach of these Terms or your misuse of the Service, including reasonable legal fees.',
      ],
    },
    {
      id: 'termination',
      heading: '11. Cancelling and closing accounts',
      body: [
        'You can cancel at any time, as described in our Cancellation and Refund Policy, and export your clients and appointments as CSV files before you go.',
        'We may suspend or close an account that seriously or repeatedly breaches these Terms, puts others at risk, or doesn’t pay. Except in urgent cases, we will tell you first and give you a chance to fix the problem. For any other reason, we will give at least 30 days’ notice and a chance to export your data.',
      ],
    },
    {
      id: 'law',
      heading: '12. Governing law',
      body: [
        'These Terms are governed by the laws of Ontario and the federal laws of Canada that apply there. The courts in Toronto, Ontario have jurisdiction, except where a law that protects you gives you the right to go to your local courts.',
      ],
    },
    {
      id: 'changes',
      heading: '13. Changes to these Terms',
      body: [
        'We may update these Terms. For material changes we will email account owners at least 30 days before they take effect. Questions: {legal}.',
      ],
    },
  ],
};

const privacy: LegalPage = {
  title: 'Privacy Policy',
  description: 'How {product} collects, uses and protects personal information.',
  intro:
    'This policy explains what personal information {entity} handles when you use {product}: as an account holder (a business owner or team member), and as a client who books with a business through {product}. It is written for Canadian privacy law, including PIPEDA and Quebec’s Law 25.',
  sections: [
    {
      id: 'roles',
      heading: '1. Who is responsible',
      body: [
        'For account holders’ information, we are responsible. For clients’ information, the business you book with is responsible, and we handle it on its behalf as a service provider. Questions about how a business uses your information should go to that business first; you can also contact us.',
        'Our person in charge of the protection of personal information can be reached at {privacy}.',
      ],
    },
    {
      id: 'collect',
      heading: '2. What we collect',
      body: [
        'From account holders:',
        [
          'name, email address, password (stored hashed by our authentication provider) and, for team members, profile details and photo you choose to add;',
          'business details: name, address, phone, hours, services, prices, policies and logo;',
          'billing details handled by our payment processor (we don’t store full card numbers);',
          'technical information: IP address, browser, device and app version, sign-in times, and error reports.',
        ],
        'From clients who book online:',
        [
          'name, email address and, if you choose, a phone number and a note for the business;',
          'your bookings with that business, their status, and your attendance (visits, no-shows and late cancellations);',
          'notes, tags or a block the business adds about you, and any rating or comment you leave;',
          'the date you agreed to emails or text messages, and your IP address when booking (to prevent abuse).',
        ],
      ],
    },
    {
      id: 'use',
      heading: '3. How we use it',
      body: [
        [
          'to run the Service: show free times, send booking codes, confirmations, updates and reminders, and notify the right team member;',
          'to help a business see a client’s attendance at that business (never shared with other businesses);',
          'to send one review request after a completed visit, if you booked online;',
          'to bill businesses, give support, keep the Service secure and prevent spam or fraud (for example, bot checks and rate limits);',
          'to meet legal obligations.',
        ],
        'We don’t sell personal information and we don’t use clients’ information for our own marketing. Product emails to account holders that are not about your account are sent only with consent and always include an unsubscribe link.',
      ],
    },
    {
      id: 'providers',
      heading: '4. Service providers and where data is stored',
      body: [
        'Our main database and application servers are in Canada (Montréal region). We use these service providers, under contracts that protect the information:',
        [
          'Supabase — database, sign-in and file storage (Canada);',
          'Vercel — hosting of the web app (Canada for application code; its content network serves pages worldwide);',
          'Stripe — payments for businesses;',
          'Resend — sending email;',
          'Twilio — text messages, only for businesses with the add-on and clients who agreed;',
          'Expo — push notifications to the mobile app;',
          'Cloudflare Turnstile — checking that booking requests come from a person;',
          'Upstash — temporary counters for rate limits (IP addresses);',
          'Sentry — error reports, if enabled;',
          'PostHog — product analytics on account holders’ use of the app, if enabled.',
        ],
        'Some of these providers may process information outside Canada, for example in the United States, where it may be accessible to authorities under local law. Before using a provider outside Quebec or Canada, we assess the protection the information will receive.',
      ],
    },
    {
      id: 'cookies',
      heading: '5. Cookies and similar technology',
      body: [
        'We use cookies that are needed to keep you signed in and to complete sign-up and invitations. Your light or dark theme is saved in your browser. Cloudflare Turnstile may use technology needed to tell people from bots. We don’t use advertising cookies. If we turn on product analytics, it will be limited to account holders, and we will ask where the law requires it.',
      ],
    },
    {
      id: 'retention',
      heading: '6. How long we keep it',
      body: [
        'Account information is kept while the account is active and for up to 90 days after it is closed, so it can be restored or exported. A business’s appointment records are kept for at least 2 years for normal record-keeping, unless the law requires otherwise or the business deletes them sooner. Email verification codes expire within minutes. Backups are overwritten on a rolling basis.',
      ],
    },
    {
      id: 'rights',
      heading: '7. Your rights',
      body: [
        'You can ask to access or correct your personal information, withdraw consent (for example, to text messages), or ask for deletion where the law allows. Under Quebec law you can also ask for your information in a structured, commonly used technology format. Businesses can export their clients and appointments as CSV files at any time.',
        'Clients: contact the business you booked with, or write to {privacy} and we will pass on or answer your request. We answer within 30 days. If you are not satisfied, you may complain to the Office of the Privacy Commissioner of Canada or, in Quebec, the Commission d’accès à l’information.',
      ],
    },
    {
      id: 'security',
      heading: '8. Security',
      body: [
        'Information is encrypted in transit (HTTPS) and stored with our providers’ encryption at rest. Access is limited by role: each business only sees its own data, and team members only see the clients they have served. No system is perfectly secure; if a breach creates a risk of serious harm, we will notify affected people and the regulators as the law requires.',
      ],
    },
    {
      id: 'children',
      heading: '9. Children',
      body: [
        'Accounts are for adults running a business. A parent or guardian can book on behalf of a child; the Service is not designed to collect information directly from children.',
      ],
    },
    {
      id: 'changes',
      heading: '10. Changes and contact',
      body: [
        'We will post updates here and, for significant changes, email account owners. Privacy questions or requests: {privacy}.',
      ],
    },
  ],
};

const cancellation: LegalPage = {
  title: 'Cancellation and Refund Policy',
  description: 'How cancelling a {product} subscription and refunds work.',
  intro:
    'This policy covers cancelling a {product} subscription. Cancelling an appointment with a business is covered by that business’s own policy, shown on its booking page.',
  sections: [
    {
      id: 'trial',
      heading: '1. Free trial',
      body: [
        'New accounts get a {trialDays}-day free trial with no payment card. If you don’t start a paid plan, the account becomes read-only when the trial ends: you can still sign in, see and export your data, but you can’t take new bookings. We keep a trial account’s data for 30 days after the trial ends, then may delete it after an email reminder.',
      ],
    },
    {
      id: 'cancel',
      heading: '2. Cancelling a paid plan',
      body: [
        'You can cancel at any time from your billing settings or by writing to {support}. Cancellation takes effect at the end of the month you have already paid for; until then the Service works as normal. Your booking page stops taking new bookings when the plan ends.',
      ],
    },
    {
      id: 'refunds',
      heading: '3. Refunds',
      body: [
        'Monthly fees are not refunded for partial months or unused team-member seats, except:',
        [
          'if we charged you in error — we will refund the amount within 10 business days of confirming the error;',
          'where a consumer protection law, such as Ontario’s Consumer Protection Act, 2002 or Quebec’s Consumer Protection Act, gives you a right to a refund.',
        ],
        'Billing questions: {billing}.',
      ],
    },
    {
      id: 'after',
      heading: '4. After cancelling',
      body: [
        'Export your clients and appointments as CSV files before your plan ends. After the plan ends your data is kept for up to 90 days so you can come back, then deleted, except appointment records we must keep as described in the Privacy Policy.',
      ],
    },
  ],
};

export const legalCopy = {
  draftBanner:
    'Draft, pending legal review. This text has not been reviewed by a lawyer yet and may change before launch.',
  updated: 'Draft of {date}',
  contents: 'On this page',
  questions: 'Questions: {email}',
  nav: { terms: 'Terms', privacy: 'Privacy', cancellation: 'Cancellation and refunds' },
  // Shown in other languages: the documents stay in English until the legal review (D-19).
  englishOnly:
    'This document is available in English only for now. Translations will follow after legal review.',
  agreeSignup: 'By creating an account you agree to the {terms} and the {privacy}.',
  termsLink: 'Terms of Service',
  privacyLink: 'Privacy Policy',
  bookingPrivacy: 'How {product} handles your information',
  pages: { terms, privacy, cancellation },
} as const;

export type LegalPageId = keyof typeof legalCopy.pages;
