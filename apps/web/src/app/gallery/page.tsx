import { galleryEnvironments } from '@/content/environments';
import { CtaBand, PageIntro } from '@/design-system/components/PageParts';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Accent } from '@/design-system/primitives/Typography';
import { EnvironmentCard } from '@/features/gallery/EnvironmentCard';
import styles from '@/features/gallery/gallery.module.css';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Virtual Design Gallery',
  description:
    'Explore interior environments in real time: change materials, move through the day’s light and walk between connected rooms.',
  path: '/gallery',
});

export default function GalleryPage() {
  return (
    <>
      <PageIntro
        eyebrow="Virtual Design Gallery"
        index="05"
        title={
          <>
            Rooms you can <Accent>walk into</Accent>.
          </>
        }
        lead="Each environment is a sample concept you can explore: switch finishes, follow the light from morning to night, read the design notes and move between connected spaces."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: '3D Gallery' }]}
      />
      <Section spacing="tight" label="Environments">
        <Container>
          <div className={styles.cards}>
            {galleryEnvironments.map((environment, i) => (
              <EnvironmentCard key={environment.id} environment={environment} index={i} />
            ))}
          </div>
        </Container>
      </Section>
      <CtaBand body="Interactive environments are part of how we review designs with clients. Tell us about your space and we can explore it together." />
    </>
  );
}
