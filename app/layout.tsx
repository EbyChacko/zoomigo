import type { Metadata } from 'next';
import { Nunito } from 'next/font/google';
import './globals.css';

const nunito = Nunito({ variable: '--font-schoolrun', subsets: ['latin'] });

export const metadata: Metadata = {
  metadataBase: new URL('https://schoolrun-kids-taxi.social-iris-4437.chatgpt.site'),
  title: 'SchoolRun — Safe rides, happy days',
  description: 'School taxi trips, drivers and payments — beautifully organised for every family.',
  openGraph: {
    title: 'SchoolRun',
    description: 'Every school day, beautifully organised.',
    images: ['/og.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SchoolRun',
    description: 'Every school day, beautifully organised.',
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body className={`${nunito.variable} antialiased`}>{children}</body></html>;
}
