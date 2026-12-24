import type { ReactNode } from 'react';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import '@fontsource-variable/atkinson-hyperlegible-mono/wght.css';
import './globals.css';

export const metadata = {
  metadataBase: new URL("https://anudeepb.tech"),
  title: 'Fifteen or Fifty',
  description: 'Captions that flag the risky numbers and let the speaker tap the right one.',
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: [{ media: '(prefers-color-scheme: light)', color: '#0E7C7B' }, { media: '(prefers-color-scheme: dark)', color: '#0B1416' }] };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body data-speech="off">{children}</body>
    </html>
  );
}
