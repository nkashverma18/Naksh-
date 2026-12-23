import Link from 'next/link';
import { SUPPORT_URL } from '@/lib/links';

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <div className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={28} height={28} />
            <span>VELTRIX</span>
          </div>
          <p>Moderation, security and automation for Discord servers, in one bot.</p>
        </div>
        <nav className="footer-links" aria-label="Footer">
          <Link href="/">Home</Link>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/terms">Terms &amp; Conditions</Link>
          <Link href="/privacy">Privacy Policy</Link>
          {SUPPORT_URL ? <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">Discord Server</a> : null}
        </nav>
      </div>
      <p className="footer-copy">© {new Date().getFullYear()} Veltrix. Not affiliated with or endorsed by Discord Inc.</p>
    </footer>
  );
}
