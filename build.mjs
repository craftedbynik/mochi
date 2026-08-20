import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

const common = {
  bundle: true,
  minify: true,
  target: ['chrome111'],
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info',
};

// content script: CSS is imported as text and injected into the shadow root
await esbuild.build({
  ...common,
  entryPoints: ['src/content/index.tsx'],
  outfile: 'dist/content.js',
  loader: { '.css': 'text' },
});

await esbuild.build({
  ...common,
  entryPoints: ['src/background.ts'],
  outfile: 'dist/background.js',
});

await esbuild.build({
  ...common,
  entryPoints: [{ in: 'src/popup/main.tsx', out: 'popup' }],
  outdir: 'dist',
});

// onboarding: CSS imports bundle into dist/onboarding.css
await esbuild.build({
  ...common,
  entryPoints: [{ in: 'src/onboarding/main.tsx', out: 'onboarding' }],
  outdir: 'dist',
});

cpSync('src/manifest.json', 'dist/manifest.json');
cpSync('src/history-patch.js', 'dist/history-patch.js');
cpSync('src/onboarding/onboarding.html', 'dist/onboarding.html');
cpSync('src/popup/popup.html', 'dist/popup.html');
cpSync('src/dev/dev.html', 'dist/dev.html');
for (const f of readdirSync('src/assets')) cpSync(`src/assets/${f}`, `dist/${f}`);
cpSync('src/dev/dev-shim.js', 'dist/dev-shim.js');
