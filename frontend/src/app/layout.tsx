import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'eRTMAC-NWIS — Nearby Wells Intelligence System',
  description: 'AI-Powered Offset Well Knowledge and Decision Support Platform',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
