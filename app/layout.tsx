import type { Metadata } from 'next';
import { Fredoka, Nunito_Sans } from 'next/font/google';
import './globals.css';

const fredoka = Fredoka({
  variable: '--font-zoomigo-display',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const nunito = Nunito_Sans({
  variable: '--font-zoomigo-body',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://zoomigo.cybe1990.chatgpt.site'),
  title: 'Zoomigo — Your friendly travel Companion.',
  description:
    'School taxi trips, drivers and payments — beautifully organised for every family.',
  openGraph: {
    title: 'Zoomigo',
    description: 'Every school day, beautifully organised.',
    images: ['/zoomigo-logo.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Zoomigo',
    description: 'Every school day, beautifully organised.',
    images: ['/zoomigo-logo.png'],
  },
  icons: { icon: '/zoomigo-logo.png', apple: '/zoomigo-logo.png' },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${fredoka.variable} ${nunito.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
