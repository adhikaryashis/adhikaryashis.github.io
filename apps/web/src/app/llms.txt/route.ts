import { brand, isPlaceholder } from '@/brand';
import { galleryEnvironments } from '@/content/environments';
import { projects } from '@/content/projects';
import { DISCIPLINE_LABELS, servicesByDiscipline } from '@/content/services';
import { absoluteUrl, routePath } from '@/lib/site';

/**
 * /llms.txt (https://llmstxt.org): a plain-markdown map of the site for
 * language models, generated at build time from the same typed content as the
 * pages. Brand values that are still placeholders are left out, and sample
 * work is described as sample work.
 */
export const dynamic = 'force-static';

const link = (title: string, path: string, note?: string) =>
  `- [${title}](${absoluteUrl(routePath(path))})${note ? `: ${note}` : ''}`;

export function GET(): Response {
  const name = isPlaceholder(brand.identity.name) ? null : brand.identity.name;
  const lines: string[] = [
    `# ${name ?? 'Interior architecture, interior design and turnkey execution studio'}`,
    '',
    `> ${brand.identity.descriptor}`,
    '',
    'This is a static website. Every project shown is a sample concept study, clearly labelled, and none of them is completed client work. Enquiries are composed in the visitor’s own email app; the site has no forms backend, no analytics and no cookies.',
    '',
    '## Explore',
    link('Home', '/'),
    link('Approach', '/about', 'how the studio works, from first conversation to handover'),
    link('Services', '/services', 'every service, grouped by discipline'),
    link('Projects', '/projects', 'sample concept studies, filterable by category'),
    link(
      'Materials',
      '/materials',
      'a small selection of finishes; the full library is far larger and confirmed per project',
    ),
    link(
      '3D Gallery',
      '/gallery',
      'real-time 3D environments with lighting, finishes and points of interest',
    ),
    link(
      'Custom Studio',
      '/studio',
      'plan your own room in 3D in the browser and send it with an enquiry',
    ),
    link('Start a project', '/contact', 'compose an enquiry in your own email app'),
    '',
  ];
  for (const group of servicesByDiscipline()) {
    lines.push(`## Services: ${DISCIPLINE_LABELS[group.discipline].label}`);
    for (const service of group.services)
      lines.push(link(service.title, `/services/${service.slug}`, service.summary));
    lines.push('');
  }
  lines.push('## Sample concept studies');
  for (const project of projects)
    lines.push(
      link(project.title, `/projects/${project.slug}`, `${project.summary} (sample concept)`),
    );
  lines.push('', '## 3D environments');
  for (const environment of galleryEnvironments) {
    lines.push(
      link(
        environment.title,
        `/gallery/${environment.id}`,
        `${environment.summary} (sample concept environment)`,
      ),
    );
  }
  lines.push(
    '',
    '## Optional',
    link(
      'Privacy',
      '/privacy',
      'what the site stores (only preferences and Custom Studio designs, in the visitor’s browser)',
    ),
    `- [Sitemap](${absoluteUrl('/sitemap.xml')})`,
    `- Site designed and engineered by [${brand.credit.name}](${brand.credit.url})`,
    '',
  );
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
