import type { ReactNode } from 'react';
import { Footer } from './Footer';
import { Nav } from './Nav';

export function LegalLayout({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <>
      <Nav />
      <main className="legal">
        <h1>{title}</h1>
        <p className="legal-meta">Last updated: {updated}</p>
        <p className="legal-note">
          Items in <mark>[BRACKETS]</mark> are placeholders the operator must fill in before launch.
        </p>
        {children}
      </main>
      <Footer />
    </>
  );
}
