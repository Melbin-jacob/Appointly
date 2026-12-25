/**
 * Form validation messages used by the shared Zod schemas. Schemas emit the English text (also what API clients
 * see in `details`); form fields translate it through the active locale's `validation` table by key
 * (`translateValidation`). Zod's own default messages follow the locale via `zodLocale` (web `CopyProvider`).
 */
export const validationCopy = {
  nothingToUpdate: 'Nothing to update',
  checkDates: 'Check the dates',
  setHoursOrClosed: 'Set opening and closing times, or mark the day closed',
  onePerWeekday: 'One entry per weekday',
  validPhone: 'Enter a valid phone number',
  endOnOrAfterStart: 'End date must be on or after the start date',
  usernameChars: 'Use lowercase letters, numbers and hyphens',
  lettersAndNumbers: 'Use letters and numbers',
  minPassword: 'Use at least 10 characters',
  amountFormat: 'Use an amount like 20 or 20.50',
  priceFormat: 'Use a price like 35 or 35.50',
  colourFormat: 'Use a colour like #B8862B',
  currencyFormat: 'Use a 3-letter currency code',
  monthFormat: 'Use YYYY-MM',
  unknownTimeZone: 'Unknown time zone',
  startBeforeEnd: 'Start must be before end',
  pickTeamMember: 'Pick at least one team member',
  pickStaffMember: 'Pick at least one staff member',
  pickTime: 'Pick a time',
  openBeforeClose: 'Opening time must be before closing time',
  invalidPushToken: 'Invalid push token',
  invalidLink: 'Invalid link',
  invalidInviteLink: 'Invalid invite link',
  invalidIdempotencyKey: 'Invalid Idempotency-Key',
  enterFee: 'Enter the fee',
  enterCode: 'Enter the 6-digit code',
  validEmail: 'Enter a valid email address',
  clientOrNew: 'Choose an existing client or enter a new one',
  chooseClient: 'Choose a client',
  chooseStars: 'Choose 1 to 5 stars',
  maxPercentage: 'A percentage can be at most 100',
} as const;

export type ValidationKey = keyof typeof validationCopy;
