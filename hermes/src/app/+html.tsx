import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// The page is drawn before the app runs, so useColors() isn't available here.
// eslint-disable-next-line no-restricted-imports
import { darkColors, lightColors } from '@/theme/colors';

// The page around the web version, which people open on their phones for the demo. It fills the
// screen (notch included: safe areas pad it), can be added to the home screen, and is painted in
// the app's background before the app loads, so there's no white flash in dark mode. Text fields
// draw their own focus border, so the browser's is hidden.
const background = `
body { background-color: ${lightColors.background}; overscroll-behavior: none; }
@media (prefers-color-scheme: dark) { body { background-color: ${darkColors.background}; } }
input:focus, textarea:focus { outline: none; }
`;

export default function Root({ children }: PropsWithChildren) {
  // The app's scripts and styles, which Expo hands over to be placed in the page.
  const { htmlAttributes, headNodes, bodyAttributes, bodyNodes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover"
        />
        <title>Hermes</title>
        <meta name="description" content="Plan a trip: things to do, weather and places to stay." />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content={lightColors.background}
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: dark)"
          content={darkColors.background}
        />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Hermes" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: background }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
