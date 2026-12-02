import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AppStateProvider } from '@/context/AppStateContext';
import Navbar from '@/components/Navbar';
import AiChatDrawer from '@/components/AiChatDrawer';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'YatraBus — Bus Ticket Booking & Admin Portal',
  description:
    'Search intercity buses, pick seats on interactive seat maps, manage bookings, and administer fleet operations.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className={`${inter.className} min-h-screen bg-[#F7F9FC] text-[#0F172A]`}>
        <AppStateProvider>
          <Navbar />
          <main>{children}</main>
          <AiChatDrawer />
        </AppStateProvider>
      </body>
    </html>
  );
}
