import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';
import MainNav from '@/components/main-nav';
import Footer from '@/components/footer';
import { currentUser } from '@/lib/session';
import { logout } from './actions';
import { publicBase } from '@/lib/public-url';

export const metadata: Metadata = {
  metadataBase: new URL(publicBase()),
  title: 'Plugin Health | Supertext',
  description: 'Which Supertext plugin and system versions each installation runs.',
  robots: { index: false, follow: false },
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' } },
};

export const viewport: Viewport = { themeColor: '#003230' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const signedIn = user !== null;
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>
        <header className="top">
          <Link href="/" className="brand" aria-label="Supertext Plugin Health">
            <img src="/supertext-logo.svg" alt="Supertext" width={122} height={22} />
            <span className="for">Plugin Health</span>
          </Link>
          {signedIn && <MainNav />}
          <span className="spacer" />
          {user && (user.name || user.email) && (
            <span className="who" title={user.email}>
              {user.name ?? user.email}
            </span>
          )}
          {!signedIn && (
            <nav className="public-nav" aria-label="Start page">
              <a href="/#features">Features</a>
              <a href="/#tracked">What we track</a>
              <a href="https://integrations.supertext.com" target="_blank" rel="noopener">
                Integrations
              </a>
              <Link className="button login-button" href="/login">
                Login
              </Link>
            </nav>
          )}
          {signedIn && (
            <form action={logout}>
              <button type="submit">Sign out</button>
            </form>
          )}
        </header>
        <main>{children}</main>
        <Footer signedIn={signedIn} />
      </body>
    </html>
  );
}
