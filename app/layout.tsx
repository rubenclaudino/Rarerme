import type { Metadata, Viewport } from 'next';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import './globals.css';
import '@/content/movements.css';

export const metadata: Metadata = {
  title: 'RarerMe: how rare are you?',
  description: 'Answer quick questions and see how many people stand with you.',
};
export const viewport: Viewport = { themeColor: '#ffc42e' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
