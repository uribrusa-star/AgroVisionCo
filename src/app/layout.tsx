import type { Metadata, Viewport } from 'next';
import { Inter, Outfit } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { AppContextProvider } from '@/context/app-data-context.tsx';
import { InternalUserFlag } from '@/components/internal-user-flag';
import { ThemeProvider } from "@/components/theme-provider";

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://agrovista.com.ar'),
  title: {
    default: 'Software para productores de frutilla | AgroVista',
    template: '%s | AgroVista',
  },
  description:
    'Controlá cosechas, sanidad y costos de tus lotes de frutilla. Trazabilidad con QR, bitácora agronómica y mapa satelital. Probá la demo gratis.',
  applicationName: 'AgroVista',
  authors: [{ name: 'AgroVista Team' }],
  keywords: [
    'AgroVista',
    'trazabilidad agrícola',
    'gestión de cosechas',
    'frutillas',
    'Coronda',
    'análisis agrícola',
    'software agrícola'
  ],
  openGraph: {
    title: 'AgroVista: software para productores de frutilla',
    description:
      'Cosechas, sanidad, costos y trazabilidad con QR para tus lotes de frutilla.',
    url: 'https://agrovista.com.ar',
    siteName: 'AgroVista',
    images: [
      {
        url: '/og-banner.png',
        width: 1200,
        height: 630,
        alt: 'AgroVista: gestión agrícola inteligente para frutilla'
      }
    ],
    locale: 'es_AR',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AgroVista: software para productores de frutilla',
    description:
      'Cosechas, sanidad, costos y trazabilidad con QR para tus lotes de frutilla.',
    images: ['/og-banner.png'],
  },
  verification: {
    google: '9fVymkKNPnIwlFEHpMcb4ks8lH8J0ByU9uc165H2EMs',
  },
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/logo.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'AgroVista',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-AR" className={`${inter.variable} ${outfit.variable} scroll-smooth`} suppressHydrationWarning>
      <head>
        <link rel="icon" href="/logo.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="AgroVista" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <AppContextProvider>
            <InternalUserFlag />
            {children}
            <Toaster />
          </AppContextProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
