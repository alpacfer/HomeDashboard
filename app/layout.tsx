import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || 'http://localhost:3000'),
  title: 'HomeDashboard',
  description: 'Time, weather and local departures around the square.',
  openGraph: {
    title: 'HomeDashboard',
    description: 'Time, weather and local departures around the square.',
    images: [{ url: '/og.png', width: 1280, height: 720, alt: 'Time, weather and departures' }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'HomeDashboard',
    description: 'Time, weather and local departures around the square.',
    images: ['/og.png'],
  },
  icons: { icon: '/favicon.svg' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#1a1c2c' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
