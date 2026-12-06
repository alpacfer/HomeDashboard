import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || 'http://localhost:3000'),
  title: 'Today is a level',
  description: 'Time, weather and local departures, as a platform game that plays itself.',
  openGraph: {
    title: 'Today is a level',
    description: 'Time, weather and local departures, as a platform game that plays itself.',
    images: [{ url: '/og.png', width: 1280, height: 720, alt: 'Time, weather and departures' }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Today is a level',
    description: 'Time, weather and local departures, as a platform game that plays itself.',
    images: ['/og.png'],
  },
  icons: { icon: '/favicon.svg' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#1a1c2c' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
