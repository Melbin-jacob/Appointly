/**
 * Marketing site copy (landing, pricing, site header/footer). `{product}`, `{entity}` and email placeholders are
 * filled from `BRAND` at render time; prices come from `PRICING` (never typed here).
 */
export const marketingCopy = {
  nav: {
    label: 'Site',
    pricing: 'Pricing',
    signIn: 'Sign in',
    startTrial: 'Start free trial',
    home: '{product} home',
  },
  footer: {
    product: 'Product',
    legal: 'Legal',
    contact: 'Contact',
    support: 'Support: {email}',
    privacy: 'Privacy: {email}',
    copyright: '© {year} {entity}',
    madeIn: 'Hosted in Canada.',
  },
  landing: {
    metaTitle: 'Online booking for barbers, salons, vets and workshops',
    metaDescription:
      'Online booking, a staff portal and no-show protection for small appointment businesses. {trialDays}-day free trial, no credit card needed.',
    heroTitle: 'Bookings that go to the right person — and no-shows you see coming.',
    heroBody:
      'Online booking, a staff portal and no-show protection for barbers, salons, vets and workshops.',
    trialNote: '{trialDays}-day free trial · No credit card needed',
    seePricing: 'See pricing',
    featuresTitle: 'Everything a small team needs to take bookings',
    features: [
      {
        icon: '📅',
        title: 'Your own booking page',
        body: 'Clients pick a service, a team member (or anyone) and a free time. Share the link or QR code, or add a Book now button to your website.',
      },
      {
        icon: '🙋',
        title: 'Requests go to the right person',
        body: 'Each request goes to the team member it’s for. They accept or decline; you can always decide yourself.',
      },
      {
        icon: '⏱️',
        title: 'First come, first served',
        body: 'A request holds its time while it waits for an answer, so two clients can never get the same slot.',
      },
      {
        icon: '🛡️',
        title: 'No-show protection',
        body: 'After each visit your team taps ✓ or ✕. Clients with repeated no-shows get a red badge before you accept their next booking.',
      },
      {
        icon: '✉️',
        title: 'Confirmations and reminders',
        body: 'Clients confirm their email with a code, then get updates and a reminder. Text-message reminders are an optional add-on.',
      },
      {
        icon: '⭐',
        title: 'Waitlist and reviews',
        body: 'Fully booked? Clients can join your waitlist. After a visit they can rate it once, from their booking link.',
      },
    ],
    stepsTitle: 'Up and running in an afternoon',
    steps: [
      { title: 'Set up', body: 'Add your hours, services and team. Special days beat your weekly hours.' },
      {
        title: 'Share',
        body: 'Send your booking link, print the QR code or paste the widget into your site.',
      },
      { title: 'Book', body: 'Requests arrive for the right person. Accept, decline, and see who shows up.' },
    ],
    forTitle: 'Made for appointment businesses with 1–10 people',
    forList: ['Barbershops', 'Hair and beauty salons', 'Vet clinics', 'Workshops and studios'],
    pricingTitle: 'Simple pricing',
    pricingBody:
      '{business} a month for your business, plus {staff} a month for each team member. Before tax.',
    ctaTitle: 'Try it free for {trialDays} days',
    ctaBody: 'No credit card needed. After the trial your account stays readable until you choose a plan.',
  },
  pricing: {
    metaTitle: 'Pricing',
    metaDescription:
      '{business} a month for your business plus {staff} a month per team member, in Canadian dollars. {trialDays}-day free trial, no credit card needed.',
    title: 'Pricing',
    intro: 'One plan with everything included. You pay for your business and for each team member you list.',
    businessTitle: 'Your business',
    businessHint: 'About {perDay} a day',
    staffTitle: 'Each team member',
    staffHint: 'About {perDay} a day · with or without a login',
    perMonth: '/ month',
    currencyNote:
      'Prices in Canadian dollars (CAD), before tax. Sales tax (GST/HST/QST) is added where it applies.',
    calculatorTitle: 'What would I pay?',
    calculatorLabel: 'Team members (not counting you)',
    fewer: 'One fewer team member',
    more: 'One more team member',
    calculatorResult: '{price} a month',
    calculatorBreakdown: '{business} for your business + {n} × {staff}',
    examplesTitle: 'Examples',
    examplesCaption: 'Monthly price by team size, before tax',
    teamHeader: 'Team',
    priceHeader: 'Per month',
    teamSize: { one: 'You + {n} team member', other: 'You + {n} team members' },
    teamSoloLabel: 'Just you',
    includedTitle: 'Included',
    included: [
      'Booking page, QR code and website widget',
      'Unlimited bookings and clients',
      'Staff portal: requests, hours, time off',
      'No-show tracking and client notes',
      'Email confirmations and reminders',
      'Waitlist and reviews',
      'Calendar, analytics and CSV export',
      'Data hosted in Canada',
    ],
    faqTitle: 'Questions',
    faq: [
      {
        q: 'Do I need a credit card for the trial?',
        a: 'No. The trial lasts {trialDays} days. When it ends, your account becomes read-only until you choose a plan — nothing is deleted.',
      },
      {
        q: 'When am I billed?',
        a: 'Monthly, on the 1st of each month, in advance.',
      },
      {
        q: 'What happens when I add or remove a team member?',
        a: 'The change applies from your next bill. Everyone listed as a team member counts, whether or not they sign in.',
      },
      {
        q: 'Can I cancel any time?',
        a: 'Yes. Cancelling takes effect at the end of the month you’ve paid for. See the cancellation and refund policy for details.',
      },
      {
        q: 'Are text-message reminders included?',
        a: 'Email is included. Text messages are an optional add-on; contact {support} to turn them on.',
      },
    ],
    cancellationLink: 'Cancellation and refund policy',
  },
} as const;
