import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { BriefForm } from '@/components/brief/BriefForm';
import { Container } from '@/components/ui/Container';
import { getBrief, getBriefSlugs } from '@/lib/briefs';
import { routing } from '@/i18n/routing';
import { siteConfig } from '@/lib/site';

// Briefs are read from src/content/briefs/*.json at build time. A new file needs a redeploy.
export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => getBriefSlugs().map((slug) => ({ locale, slug })));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const brief = getBrief(slug);
  if (!brief) return {};
  const t = await getTranslations({ locale: brief.locale, namespace: 'brief' });
  return {
    title: t('metaTitle'),
    // Unlisted: reachable only by the link sent to the client.
    robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
    alternates: { canonical: null, languages: {} },
    openGraph: null,
  };
}

export default async function BriefPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!(routing.locales as readonly string[]).includes(locale)) notFound();

  const brief = getBrief(slug);
  if (!brief) notFound();

  setRequestLocale(locale);
  // The form speaks the brief's language even when the visitor's browser sent them to /en.
  const messages = (await import(`@/messages/${brief.locale}.json`)).default;

  return (
    <main id="main" lang={brief.locale} className="brief-page pb-24 pt-8 sm:pt-12">
      <Container className="max-w-2xl">
        <NextIntlClientProvider locale={brief.locale} messages={{ brief: messages.brief }}>
          <BriefForm brief={brief} contactEmail={siteConfig.email} />
        </NextIntlClientProvider>
      </Container>
    </main>
  );
}
