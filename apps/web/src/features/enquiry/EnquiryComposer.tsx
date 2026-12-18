'use client';

import {
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Button } from '@/design-system/primitives/Button';
import { Icon } from '@/design-system/icons/Icon';
import {
  BUDGET_RANGES,
  buildEnquiryEmail,
  DESCRIPTION_MAX,
  EMPTY_ENQUIRY,
  orderedErrors,
  PROJECT_TYPES,
  PROPERTY_TYPES,
  validateEnquiry,
  type ComposedEnquiry,
  type EnquiryErrors,
  type EnquiryField,
  type EnquiryInput,
} from './logic/enquiry';
import { STUDIO_ENQUIRY_KEY } from '@/features/studio/logic/keys';
import styles from './enquiry.module.css';

interface EnquiryComposerProps {
  /** Configured studio address, or null while the brand contact is a placeholder. */
  to: string | null;
  phone: string | null;
  serviceOptions: string[];
}

type CopyState = 'idle' | 'copied' | 'failed';

/** The query string and sessionStorage do not change while the page is open. */
const subscribeNever = () => () => {};
const noStudioSummary = () => null;

/** Design summary left by the Custom Studio, when the visitor arrived from it. */
function readStudioSummary(): string | null {
  if (new URLSearchParams(window.location.search).get('from') !== 'studio') return null;
  try {
    return window.sessionStorage.getItem(STUDIO_ENQUIRY_KEY) || null;
  } catch {
    return null; // storage unavailable: the form still works without the attachment
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Email composer: validates, then prepares a message the visitor sends from
 * their own mail app. Never claims anything was sent; stores and transmits nothing.
 */
export function EnquiryComposer({ to, phone, serviceOptions }: EnquiryComposerProps) {
  const id = useId();
  const [values, setValues] = useState<EnquiryInput>(EMPTY_ENQUIRY);
  const [errors, setErrors] = useState<EnquiryErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [composed, setComposed] = useState<ComposedEnquiry | null>(null);
  const [copy, setCopy] = useState<{ enquiry: CopyState; address: CopyState }>({
    enquiry: 'idle',
    address: 'idle',
  });
  const summaryRef = useRef<HTMLDivElement>(null);
  const reviewRef = useRef<HTMLHeadingElement>(null);
  const disabled = to === null;
  // Arriving from the Custom Studio: attach the design summary it left in sessionStorage.
  // The server snapshot is null, so the attachment is applied once, right after hydration
  // (state adjusted during render, not in an effect).
  const studioSummary = useSyncExternalStore(subscribeNever, readStudioSummary, noStudioSummary);
  const [fromStudio, setFromStudio] = useState(false);
  if (studioSummary && !fromStudio) {
    setFromStudio(true);
    setValues((current) =>
      current.description
        ? current
        : { ...current, description: `${studioSummary}\n\n`.slice(0, DESCRIPTION_MAX) },
    );
  }

  const fieldId = (field: EnquiryField) => `${id}-${field}`;
  const errorId = (field: EnquiryField) => `${id}-${field}-error`;

  const update =
    (field: EnquiryField) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const next = { ...values, [field]: event.target.value };
      setValues(next);
      setComposed(null);
      if (submitted) setErrors(validateEnquiry(next));
    };

  const toggleService = (service: string) => (event: ChangeEvent<HTMLInputElement>) => {
    const services = event.target.checked
      ? [...values.services, service]
      : values.services.filter((s) => s !== service);
    setValues({ ...values, services });
    setComposed(null);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!to) return;
    setSubmitted(true);
    const nextErrors = validateEnquiry(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setComposed(null);
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setComposed(buildEnquiryEmail(values, to));
    setCopy({ enquiry: 'idle', address: 'idle' });
    requestAnimationFrame(() => reviewRef.current?.focus());
  };

  const describedBy = (field: EnquiryField, hint?: string) =>
    [hint, errors[field] ? errorId(field) : null].filter(Boolean).join(' ') || undefined;

  const errorList = orderedErrors(errors);

  const field = (
    name: EnquiryField,
    label: string,
    control: ReactNode,
    options: { optional?: boolean; hint?: string } = {},
  ) => (
    <div className={styles.field} data-invalid={errors[name] ? '' : undefined}>
      <label htmlFor={fieldId(name)} className={styles.label}>
        {label}
        {options.optional ? <span className={styles.optional}> (optional)</span> : null}
      </label>
      {options.hint ? (
        <p id={`${fieldId(name)}-hint`} className={styles.hint}>
          {options.hint}
        </p>
      ) : null}
      {errors[name] ? (
        <p id={errorId(name)} className={styles.error}>
          <Icon name="alert" size={14} />
          {errors[name]}
        </p>
      ) : null}
      {control}
    </div>
  );

  const inputProps = (name: EnquiryField, hint?: string) => ({
    id: fieldId(name),
    name,
    value: values[name] as string,
    onChange: update(name),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': describedBy(name, hint ? `${fieldId(name)}-hint` : undefined),
    disabled,
    className: styles.input,
  });

  return (
    <div className={styles.composer}>
      {disabled ? (
        <div className={styles.notice} role="note">
          <Icon name="info" size={18} />
          <p>
            The enquiry composer opens once the studio&rsquo;s contact email is configured. Until
            then, please use the direct contact details on this page.
          </p>
        </div>
      ) : null}

      {errorList.length > 0 ? (
        <div
          ref={summaryRef}
          className={styles.summary}
          tabIndex={-1}
          role="alert"
          aria-labelledby={`${id}-summary-title`}
        >
          <h2 id={`${id}-summary-title`} className={styles.summaryTitle}>
            {errorList.length === 1
              ? 'There is 1 thing to fix'
              : `There are ${errorList.length} things to fix`}
          </h2>
          <ul>
            {errorList.map((error) => (
              <li key={error.field}>
                <a href={`#${fieldId(error.field)}`}>{error.message}</a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {fromStudio ? (
        <p className={styles.studioNotice} role="status">
          <Icon name="cube" size={16} /> Your Custom Studio design is attached in the project
          description below. Add anything else you&rsquo;d like us to know.
        </p>
      ) : null}
      <form
        className={styles.form}
        onSubmit={onSubmit}
        noValidate
        aria-describedby={`${id}-privacy`}
      >
        <fieldset className={styles.group} disabled={disabled}>
          <legend className={styles.legend}>
            <span className={styles.legendIndex}>01</span> About you
          </legend>
          <div className={styles.row}>
            {field(
              'name',
              'Name',
              <input type="text" autoComplete="name" {...inputProps('name')} />,
            )}
            {field(
              'email',
              'Email',
              <input
                type="email"
                autoComplete="email"
                inputMode="email"
                {...inputProps('email')}
              />,
            )}
          </div>
          <div className={styles.row}>
            {field(
              'phone',
              'Phone',
              <input type="tel" autoComplete="tel" inputMode="tel" {...inputProps('phone')} />,
              { optional: true },
            )}
            {field(
              'location',
              'Project location',
              <input type="text" autoComplete="address-level2" {...inputProps('location')} />,
              {
                optional: true,
              },
            )}
          </div>
        </fieldset>

        <fieldset className={styles.group} disabled={disabled}>
          <legend className={styles.legend}>
            <span className={styles.legendIndex}>02</span> The project
          </legend>
          <div className={styles.row}>
            {field(
              'propertyType',
              'Property type',
              <select {...inputProps('propertyType')}>
                <option value="">Choose…</option>
                {PROPERTY_TYPES.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>,
            )}
            {field(
              'projectType',
              'Project type',
              <select {...inputProps('projectType')}>
                <option value="">Choose…</option>
                {PROJECT_TYPES.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>,
            )}
          </div>
          <div className={styles.row}>
            {field(
              'area',
              'Approximate area',
              <input type="text" {...inputProps('area', 'hint')} />,
              {
                optional: true,
                hint: 'For example “120 m²” or “three rooms”.',
              },
            )}
            {field(
              'budget',
              'Budget range',
              <select {...inputProps('budget')}>
                <option value="">Choose…</option>
                {BUDGET_RANGES.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>,
              { optional: true },
            )}
          </div>
        </fieldset>

        <fieldset className={styles.group} disabled={disabled}>
          <legend className={styles.legend}>
            <span className={styles.legendIndex}>03</span> Services of interest{' '}
            <span className={styles.optional}>(optional)</span>
          </legend>
          <div className={styles.checks}>
            {serviceOptions.map((service) => (
              <label key={service} className={styles.check}>
                <input
                  type="checkbox"
                  checked={values.services.includes(service)}
                  onChange={toggleService(service)}
                />
                <span>{service}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className={styles.group} disabled={disabled}>
          <legend className={styles.legend}>
            <span className={styles.legendIndex}>04</span> Description
          </legend>
          {field(
            'description',
            'Tell us about the space and what you hope to change',
            <textarea rows={6} {...inputProps('description', 'hint')} />,
            {
              hint: 'How the space is used today, what is not working, and anything you already know you want.',
            },
          )}
        </fieldset>

        <p id={`${id}-privacy`} className={styles.privacy}>
          Nothing is sent or stored by this website. Preparing your enquiry opens it in your own
          email app, where you can review it before sending.
        </p>

        <div className={styles.submitRow}>
          <Button type="submit" icon="mail" disabled={disabled}>
            Prepare enquiry
          </Button>
        </div>
      </form>

      {composed && to ? (
        <section className={styles.review} aria-labelledby={`${id}-review-title`}>
          <h2
            id={`${id}-review-title`}
            ref={reviewRef}
            tabIndex={-1}
            className={styles.reviewTitle}
          >
            Your enquiry is ready
          </h2>
          <p className={styles.reviewLead}>
            Your email app should open with your enquiry ready to send.{' '}
            <strong>Nothing has been sent yet</strong> — please review it and press send in your
            email app.
          </p>
          {composed.truncated ? (
            <p className={styles.hint}>
              Your description is long, so it is shortened in the email link. Use &ldquo;Copy
              enquiry&rdquo; to paste the full text.
            </p>
          ) : null}
          <div className={styles.reviewActions}>
            <a className={styles.primaryAction} href={composed.href}>
              <Icon name="mail" size={16} />
              Open in email app
            </a>
            <Button
              variant="secondary"
              icon={copy.enquiry === 'copied' ? 'check' : 'copy'}
              onClick={async () =>
                setCopy({
                  ...copy,
                  enquiry: (await copyText(
                    `To: ${to}\nSubject: ${composed.subject}\n\n${composed.body}`,
                  ))
                    ? 'copied'
                    : 'failed',
                })
              }
            >
              {copy.enquiry === 'copied' ? 'Enquiry copied' : 'Copy enquiry'}
            </Button>
            <Button
              variant="secondary"
              icon={copy.address === 'copied' ? 'check' : 'copy'}
              onClick={async () =>
                setCopy({ ...copy, address: (await copyText(to)) ? 'copied' : 'failed' })
              }
            >
              {copy.address === 'copied' ? 'Address copied' : 'Copy address'}
            </Button>
            {phone ? (
              <a className={styles.secondaryAction} href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                <Icon name="phone" size={16} />
                Call
              </a>
            ) : null}
          </div>
          <p className={styles.status} role="status" aria-live="polite">
            {copy.enquiry === 'copied' ? 'Enquiry copied to your clipboard. ' : ''}
            {copy.address === 'copied' ? 'Email address copied to your clipboard. ' : ''}
            {copy.enquiry === 'failed' || copy.address === 'failed'
              ? 'Copying is not available in this browser — select the text below instead.'
              : ''}
          </p>
          <details className={styles.preview}>
            <summary>Preview the message</summary>
            <pre
              className={styles.previewText}
            >{`To: ${to}\nSubject: ${composed.subject}\n\n${composed.body}`}</pre>
          </details>
        </section>
      ) : null}
    </div>
  );
}
