import { CurtainIntro } from '@/components/CurtainIntro';
import { Footer } from '@/components/Footer';
import { Nav } from '@/components/Nav';
import { DashboardPromo, Docs, Features, Hero, Marquee, Security, StatsBand, Updates } from '@/components/Sections';

export default function Home() {
  return (
    <>
      <CurtainIntro />
      <Nav />
      <main>
        <Hero />
        <Marquee />
        <StatsBand />
        <Features />
        <Security />
        <DashboardPromo />
        <Updates />
        <Docs />
      </main>
      <Footer />
    </>
  );
}
