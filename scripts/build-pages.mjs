import { build } from 'vite';

process.env.VITE_STATIC_MODE = 'true';
await build({
  mode: 'pages',
  base: './'
});
