import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Solasta — Autonomous Multi-Agent AI',
  description: 'Multi-agent autonomous execution system with ASI:One protocol',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
