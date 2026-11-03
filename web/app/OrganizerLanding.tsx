'use client';

import { ScrollProgress } from './_components/ScrollProgress/ScrollProgress';
import { SiteNav } from './_components/SiteNav/SiteNav';
import { Audiences } from './_sections/Audiences';
import { BeforeAfter } from './_sections/BeforeAfter';
import { FaqSection } from './_sections/FaqSection';
import { Features } from './_sections/Features';
import { FinalCta } from './_sections/FinalCta';
import { Hero } from './_sections/Hero';
import { HowItWorks } from './_sections/HowItWorks';
import { Pricing } from './_sections/Pricing';
import { SiteFooter } from './_sections/SiteFooter';
import { LINKS, NAV_LINKS, PRICING_ENABLED } from './landing.data';
import styles from './Landing.module.css';

const navLinks = NAV_LINKS.filter(l => PRICING_ENABLED || !l.pricing);

/** Лендинг для организаторов (описание — pages/landing.md). Метаданные и разметка — page.tsx. */
export function OrganizerLanding() {
  return (
    <div className={styles.page}>
      <ScrollProgress />
      <SiteNav links={navLinks} loginHref={LINKS.cabinet} startHref={LINKS.start} />
      <main id="top">
        <Hero />
        <BeforeAfter />
        <Features />
        <HowItWorks />
        <Audiences />
        {PRICING_ENABLED ? <Pricing /> : null}
        <FaqSection />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  );
}
