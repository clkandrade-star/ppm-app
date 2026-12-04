import './globals.css';
import Link from 'next/link';

export const metadata = {
  title: 'PPM Final Quality & Item Tracking',
  description: 'Pacific Precision Manufacturing – Group 4 production item tracking and inspection',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">Skip to main content</a>
        <header className="site-header">
          <div className="wrap header-inner">
                        <Link href="/" className="brand">PPM · Final Quality</Link>
            <nav aria-label="Main">
              <ul>
                <li><Link href="/">Production orders</Link></li>
                <li><Link href="/track">Track an item</Link></li>
              </ul>
            </nav>
          </div>
        </header>
        <main id="main" className="wrap" tabIndex={-1}>{children}</main>
        <footer className="wrap site-footer">
          <p>Pacific Precision Manufacturing · ISBA 3720 Group 4</p>
        </footer>
      </body>
    </html>
  );
}
