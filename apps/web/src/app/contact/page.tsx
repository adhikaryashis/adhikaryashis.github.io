import {
  brand,
  configuredEmail,
  configuredPhone,
  configuredSocialLinks,
  isPlaceholder,
  locationLine,
} from '@/brand';
import { services } from '@/content/services';
import { PageIntro, SpecList } from '@/design-system/components/PageParts';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Accent, Body, Eyebrow, Heading } from '@/design-system/primitives/Typography';
import { EnquiryComposer } from '@/features/enquiry/EnquiryComposer';
import styles from '@/features/enquiry/contact.module.css';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Start a project',
  description:
    'Tell us about your space. Prepare a structured enquiry and send it from your own email app.',
  path: '/contact',
});

function Placeholder({ value }: { value: string }) {
  return isPlaceholder(value) || /\[[A-Z][A-Z -]*\]/.test(value) ? (
    <span className={styles.placeholder}>{value}</span>
  ) : (
    <>{value}</>
  );
}

export default function ContactPage() {
  const email = configuredEmail();
  const phone = configuredPhone();
  const social = configuredSocialLinks();

  return (
    <>
      <PageIntro
        eyebrow="Contact"
        index="07"
        title={
          <>
            Start a <Accent>project</Accent>.
          </>
        }
        lead="Tell us about the space, how it is used today and what you hope will change. Prepare your enquiry here, then send it from your own email app."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Contact' }]}
      />
      <Section spacing="tight" labelledBy="enquiry-heading">
        <Container className={styles.layout}>
          <div className={styles.formColumn}>
            <h2 id="enquiry-heading" className="visually-hidden">
              Enquiry
            </h2>
            <EnquiryComposer
              to={email}
              phone={phone}
              serviceOptions={services.map((service) => service.title)}
            />
          </div>
          <aside className={styles.aside} aria-labelledby="direct-heading">
            <Eyebrow>Direct contact</Eyebrow>
            <Heading level={2} size="h4" id="direct-heading">
              Prefer to write or call directly?
            </Heading>
            <SpecList
              items={[
                {
                  label: 'Email',
                  value: email ? (
                    <a href={`mailto:${email}`}>{email}</a>
                  ) : (
                    <Placeholder value={brand.contact.email} />
                  ),
                },
                {
                  label: 'Phone',
                  value: phone ? (
                    <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>
                  ) : (
                    <Placeholder value={brand.contact.phone} />
                  ),
                },
                { label: 'Studio', value: <Placeholder value={locationLine()} /> },
                { label: 'Hours', value: <Placeholder value={brand.contact.hours} /> },
              ]}
            />
            {social.length ? (
              <ul className={styles.social}>
                {social.map((link) => (
                  <li key={link.platform}>
                    <a href={link.url} rel="noopener noreferrer" target="_blank">
                      {link.platform}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className={styles.next}>
              <Eyebrow>What happens next</Eyebrow>
              <ol>
                <li>
                  <Body>We read every enquiry and reply by email.</Body>
                </li>
                <li>
                  <Body>If it is a good fit, we arrange a consultation to discuss the brief.</Body>
                </li>
                <li>
                  <Body>We follow with a proposal describing scope, process and next steps.</Body>
                </li>
              </ol>
            </div>
          </aside>
        </Container>
      </Section>
    </>
  );
}
