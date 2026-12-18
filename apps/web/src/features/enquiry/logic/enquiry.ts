/**
 * Enquiry composer logic — pure, dependency-free (ships in the contact island).
 * Nothing is sent or stored: the output is a mailto: link the visitor opens in
 * their own mail app, plus a plain-text copy for webmail users.
 */

export const PROPERTY_TYPES = [
  'Apartment',
  'House or villa',
  'Hospitality',
  'Workplace',
  'Retail',
  'Other',
] as const;
export const PROJECT_TYPES = [
  'New interior / fit-out',
  'Renovation',
  'Refurbishment',
  'Furnishing and styling',
  'Not sure yet',
] as const;
export const BUDGET_RANGES = [
  'Still forming',
  'Focused scope',
  'Mid-range',
  'Premium',
  'Prefer to discuss',
] as const;

export interface EnquiryInput {
  name: string;
  email: string;
  phone: string;
  location: string;
  propertyType: string;
  projectType: string;
  area: string;
  budget: string;
  services: string[];
  description: string;
}

export type EnquiryField = keyof EnquiryInput;
export type EnquiryErrors = Partial<Record<EnquiryField, string>>;

export const EMPTY_ENQUIRY: EnquiryInput = {
  name: '',
  email: '',
  phone: '',
  location: '',
  propertyType: '',
  projectType: '',
  area: '',
  budget: '',
  services: [],
  description: '',
};

/** Conservative total mailto URL length that common mail clients and OSes accept. */
export const MAILTO_BUDGET = 1800;
export const DESCRIPTION_MIN = 20;
export const DESCRIPTION_MAX = 4000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+()\d\s.-]{6,24}$/;

/** Field order — the error summary lists errors in the same order as the form. */
export const FIELD_ORDER: EnquiryField[] = [
  'name',
  'email',
  'phone',
  'location',
  'propertyType',
  'projectType',
  'area',
  'budget',
  'services',
  'description',
];

export function validateEnquiry(input: EnquiryInput): EnquiryErrors {
  const errors: EnquiryErrors = {};
  const name = input.name.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  const description = input.description.trim();

  if (!name) errors.name = 'Enter your name.';
  else if (name.length > 120) errors.name = 'Name must be 120 characters or fewer.';

  if (!email) errors.email = 'Enter your email address so we can reply.';
  else if (!EMAIL.test(email))
    errors.email = 'Enter an email address in the format name@example.com.';

  if (phone && !PHONE.test(phone))
    errors.phone = 'Enter a phone number using digits, spaces and + ( ) - only.';

  if (!input.propertyType) errors.propertyType = 'Choose the type of property.';
  if (!input.projectType) errors.projectType = 'Choose the type of project.';

  if (!description) errors.description = 'Tell us a little about the project.';
  else if (description.length < DESCRIPTION_MIN)
    errors.description = `Add a little more detail — at least ${DESCRIPTION_MIN} characters.`;
  else if (description.length > DESCRIPTION_MAX)
    errors.description = `Keep the description under ${DESCRIPTION_MAX} characters.`;

  return errors;
}

export function orderedErrors(
  errors: EnquiryErrors,
): Array<{ field: EnquiryField; message: string }> {
  return FIELD_ORDER.flatMap((field) => (errors[field] ? [{ field, message: errors[field] }] : []));
}

export interface ComposedEnquiry {
  subject: string;
  /** Full plain-text body (for copy-to-clipboard). */
  body: string;
  /** mailto: URL, within MAILTO_BUDGET; may carry a shortened description. */
  href: string;
  /** True when the description in `href` was shortened to fit. */
  truncated: boolean;
}

function bodyText(input: EnquiryInput, description: string): string {
  const line = (label: string, value: string) =>
    value.trim() ? `${label}: ${value.trim()}` : null;
  return [
    'Hello,',
    '',
    'I would like to discuss a project.',
    '',
    line('Name', input.name),
    line('Email', input.email),
    line('Phone', input.phone),
    line('Location', input.location),
    line('Property type', input.propertyType),
    line('Project type', input.projectType),
    line('Approximate area', input.area),
    line('Budget', input.budget),
    input.services.length ? `Services of interest: ${input.services.join(', ')}` : null,
    '',
    'About the project:',
    description.trim(),
    '',
    'Thank you.',
  ]
    .filter((value): value is string => value !== null)
    .join('\n');
}

function mailto(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Builds the email. If the encoded link would exceed the mailto budget, the
 * description is shortened in the link (with a note) — the copyable `body`
 * always carries the complete text.
 */
export function buildEnquiryEmail(input: EnquiryInput, to: string): ComposedEnquiry {
  const subject = `Project enquiry — ${input.projectType || 'Interior project'}${input.name.trim() ? ` — ${input.name.trim()}` : ''}`;
  const body = bodyText(input, input.description);
  const full = mailto(to, subject, body);
  if (full.length <= MAILTO_BUDGET) return { subject, body, href: full, truncated: false };

  const note =
    '… [Shortened to fit your mail app — the full description is on your clipboard if you used "Copy enquiry".]';
  const description = input.description.trim();
  // Binary search the longest description prefix that fits the budget.
  let low = 0;
  let high = description.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = mailto(to, subject, bodyText(input, description.slice(0, mid) + note));
    if (candidate.length <= MAILTO_BUDGET) low = mid;
    else high = mid - 1;
  }
  const href = mailto(to, subject, bodyText(input, description.slice(0, low).trimEnd() + note));
  return { subject, body, href, truncated: true };
}
