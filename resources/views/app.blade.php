<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <meta name="theme-color" content="#0b57d0" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Adm. Guru" />
    <meta name="csrf-token" content="{{ csrf_token() }}" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="icon" href="/favicon.ico?v=20261218" sizes="any" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=20261218" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=20261218" />
    <title>Jurnal Pembelajaran & Administrasi Guru Madrasah</title>
    @viteReactRefresh
    @vite(['resources/js/main.tsx'])
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
