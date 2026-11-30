import './globals.css';

export const metadata = {
  metadataBase: new URL('https://www.policyengine.org'),
  title: 'PolicyEngine household documentation',
  description: 'Documentation for the PolicyEngine household API and Python packages.',
  icons: {
    icon: 'https://www.policyengine.org/favicon.ico',
    apple: 'https://www.policyengine.org/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
        <script
          async
          src="https://www.googletagmanager.com/gtag/js?id=G-2YHG89FY0N"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'G-2YHG89FY0N');
            `,
          }}
        />
        {process.env.VERCEL === '1' && (
          <script defer src="/_vercel/insights/script.js" />
        )}
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
