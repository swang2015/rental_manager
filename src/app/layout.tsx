import type { Metadata } from 'next';
import { FlashMessage } from '@/components/flash-message';
import { getFlash } from '@/lib/notifications';
import './globals.css';

export const metadata: Metadata = {
  title: 'Rental Management',
  description: 'Multi-tenant rental management for landlords, managers, and tenants.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const flash = await getFlash();

  return (
    <html lang="en">
      <body>
        <FlashMessage flash={flash} />
        {children}
      </body>
    </html>
  );
}
