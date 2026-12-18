import { brand } from '@/brand';
import { PageIntro } from '@/design-system/components/PageParts';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Body, Heading } from '@/design-system/primitives/Typography';
import styles from '@/features/legal/legal.module.css';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Privacy',
  description:
    'How this website handles your information: no cookies, no analytics, no data collection.',
  path: '/privacy',
});

/**
 * Factual description of how the site works technically. The owner must review
 * and replace this with legal text appropriate to their jurisdiction.
 */
export default function PrivacyPage() {
  return (
    <>
      <PageIntro
        eyebrow="Legal"
        title="Privacy"
        lead="This website is designed to collect nothing about you."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Privacy' }]}
      />
      <Section spacing="tight" label="Privacy notice">
        <Container>
          <div className={styles.prose}>
            <p className={styles.reviewNote}>
              Draft notice describing how this site works technically. To be reviewed by{' '}
              {brand.identity.name} before publication as legal text.
            </p>

            <Heading level={2} size="h4">
              No cookies, analytics or tracking
            </Heading>
            <Body>
              This site sets no cookies and uses no analytics, advertising or tracking services. It
              loads no third-party scripts, fonts or embeds — every file is served from this website
              itself.
            </Body>

            <Heading level={2} size="h4">
              Enquiries
            </Heading>
            <Body>
              The enquiry form does not send or store anything. When you prepare an enquiry, it is
              assembled in your browser and opened in your own email app (or copied to your
              clipboard). Information you then email to us is handled as ordinary correspondence.
            </Body>

            <Heading level={2} size="h4">
              Preferences stored on your device
            </Heading>
            <Body>
              If you choose a colour theme or turn on &ldquo;Reduce motion&rdquo;, that choice is
              saved in your browser&rsquo;s local storage so the site remembers it. It never leaves
              your device, and you can clear it at any time through your browser settings.
            </Body>

            <Heading level={2} size="h4">
              Custom Studio designs
            </Heading>
            <Body>
              Rooms you plan in the Custom Studio are saved in your browser&rsquo;s local storage so
              you can pick up where you left off. A share link carries the design inside the link
              itself; nothing is uploaded. When you choose &ldquo;Send this design with an
              enquiry&rdquo;, a text summary is kept in your browser for that tab only (session
              storage) so the enquiry form can include it.
            </Body>
            <Body>
              Images and 3D models you add to the Custom Studio are read on your device and stored
              only in this browser (IndexedDB). They are never uploaded, and share links and
              enquiries never include them; deleting them in the Studio or clearing your site data
              removes them.
            </Body>

            <Heading level={2} size="h4">
              Loading screen
            </Heading>
            <Body>
              A single flag in session storage records that the opening loading screen has been
              shown, so it appears once per visit. It is cleared when you close the tab.
            </Body>

            <Heading level={2} size="h4">
              Offline caching
            </Heading>
            <Body>
              To make repeat visits faster, the site may keep copies of its own static files —
              scripts, images and 3D models — in your browser&rsquo;s cache. These contain no
              personal information.
            </Body>

            <Heading level={2} size="h4">
              Hosting
            </Heading>
            <Body>
              The site is hosted on GitHub Pages. Like any web host, GitHub may process technical
              information such as IP addresses to deliver and secure the service, under its own
              privacy statement.
            </Body>
          </div>
        </Container>
      </Section>
    </>
  );
}
