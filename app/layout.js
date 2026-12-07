import './globals.css';
import { ToastProvider } from '@/components/Toast';
import { APP_NAME } from '@/lib/games';

export const metadata = {
  title: APP_NAME,
  description: 'Self-hosted HoYoLAB Daily Auto Check-in Dashboard for Honkai: Star Rail & Petit Planet'
};

export const viewport = {
  width: 'device-width',
  initialScale: 1
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
