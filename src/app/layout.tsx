import type { Metadata, Viewport } from 'next';
import './globals.css';
import { NafasProvider } from '@/lib/store';
import { NafasMotionProvider } from '@/components/motion/NafasMotionProvider';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || (process.env.DEPLOY_TARGET === 'gh-pages' ? '/nafas-iraq' : '');

export const metadata: Metadata = {
  metadataBase: new URL('https://mahamadfared1029-spec.github.io/nafas-iraq/'),
  title: 'نَفَس | NAFAS — للبيئة الاجتماعية (خلّي العراق يتنفس)',
  description: 'المنظومة التكنولوجية المجتمعية لحماية وتوثيق بيئة العراق، وتحويل الوعي البيئي إلى أثر ميداني موثق بسواعد أهل الرافدين.',
  keywords: ['العراق', 'بيئة', 'تشجير', 'تطوع', 'دجلة', 'الفرات', 'نَفَس', 'NAFAS', 'Mesopotamia', 'Iraq Environment', 'للبيئة الاجتماعية'],
  authors: [{ name: 'NAFAS Initiative' }],
  referrer: 'strict-origin-when-cross-origin',
  icons: {
    icon: [
      { url: `${BASE_PATH}/favicon.png`, type: 'image/png' },
      { url: `${BASE_PATH}/brand/nafas-logo.png`, type: 'image/png' }
    ],
    apple: `${BASE_PATH}/apple-touch-icon.png`,
    shortcut: `${BASE_PATH}/favicon.ico`,
  },
  openGraph: {
    title: 'نَفَس | NAFAS — للبيئة الاجتماعية',
    description: 'المنظومة التكنولوجية المجتمعية الميدانية لتوثيق وحماية بيئة العراق.',
    images: [
      {
        url: 'https://mahamadfared1029-spec.github.io/nafas-iraq/brand/nafas-official-logo.png',
        width: 1024,
        height: 1008,
        alt: 'شعار نَفَس الرسمي — للبيئة الاجتماعية',
      },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'NGO',
      '@id': 'https://mahamadfared1029-spec.github.io/nafas-iraq/#organization',
      'name': 'نَفَس العراق | NAFAS Iraq',
      'alternateName': ['NAFAS', 'نَفَس للبيئة الاجتماعية', 'Mesopotamia Green Breath'],
      'url': 'https://mahamadfared1029-spec.github.io/nafas-iraq/',
      'logo': 'https://mahamadfared1029-spec.github.io/nafas-iraq/brand/nafas-official-logo.png',
      'description': 'المنظومة التكنولوجية المجتمعية لحماية وتوثيق بيئة العراق، وتحويل الوعي البيئي إلى أثر ميداني موثق بسواعد أهل الرافدين.',
      'areaServed': {
        '@type': 'Country',
        'name': 'Iraq'
      }
    },
    {
      '@type': 'WebSite',
      '@id': 'https://mahamadfared1029-spec.github.io/nafas-iraq/#website',
      'url': 'https://mahamadfared1029-spec.github.io/nafas-iraq/',
      'name': 'نَفَس العراق',
      'inLanguage': ['ar-IQ', 'ckb', 'en'],
      'publisher': {
        '@id': 'https://mahamadfared1029-spec.github.io/nafas-iraq/#organization'
      }
    }
  ]
};

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co https://images.unsplash.com https://server.arcgisonline.com https://*.arcgisonline.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://api.mapbox.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://fonts.googleapis.com https://fonts.gstatic.com https://server.arcgisonline.com https://*.arcgisonline.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://api.mapbox.com",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join('; ');

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar-IQ" dir="rtl" className="scroll-smooth">
      <head>
        <meta httpEquiv="Content-Security-Policy" content={CONTENT_SECURITY_POLICY} />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
      </head>
      <body className="min-h-screen flex flex-col bg-nafas-cream/40 text-nafas-ink">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
        <NafasMotionProvider>
          <NafasProvider>
            {children}
          </NafasProvider>
        </NafasMotionProvider>
      </body>
    </html>
  );
}
