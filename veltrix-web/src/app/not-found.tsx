import Link from 'next/link';
import { Footer } from '@/components/Footer';
import { Nav } from '@/components/Nav';

export default function NotFound() {
  return (
    <>
      <Nav />
      <main className="center-page">
        <h1>404</h1>
        <p>That page does not exist.</p>
        <Link href="/" className="btn btn-primary">Back to Home</Link>
      </main>
      <Footer />
    </>
  );
}
