import type { Metadata, Viewport } from 'next';
import { Inter, Sora } from 'next/font/google';
import { GestureFx } from '@/components/GestureFx';
import { ScrollProgress } from '@/components/ScrollProgress';
import { Spotlight } from '@/components/Spotlight';
import './globals.css';

const sora = Sora({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const inter = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Veltrix — Discord Server Management', template: '%s · Veltrix' },
  description: 'Veltrix is a multipurpose Discord bot for moderation, security, automation, tickets and logging, with a web dashboard.',
  icons: { icon: '/icon.png', apple: '/apple-touch-icon.png' },
  openGraph: { title: 'Veltrix', description: 'The Ultimate Discord Server Management Experience.', images: ['/banner.jpg'] },
};

export const viewport: Viewport = { themeColor: '#05030a', colorScheme: 'dark' };

// Marks returning visitors before first paint so the curtain intro never flashes for them.
const introScript = `try{if(sessionStorage.getItem('vx_intro'))document.documentElement.dataset.intro='seen'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sora.variable} ${inter.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: introScript }} /></head>
      <body>
        {children}
        <ScrollProgress />
        <GestureFx />
        <Spotlight />
      </body>
    </html>
  );
}
