import { defineConfig } from 'vite';

/** Puts scripts and styles inside index.html, so the page opens by a double click, without a server. */
const singleFile = () => ({
  name: 'single-file', enforce: 'post',
  generateBundle(_, bundle) {
    const html = Object.values(bundle).find((f) => f.fileName.endsWith('.html')); let page = html.source;
    for (const [name, f] of Object.entries(bundle)) {
      const tag = f.type === 'chunk' ? new RegExp(`\\s*<script[^>]*src="[^"]*${f.fileName}"[^>]*></script>`) : f.fileName.endsWith('.css') ? new RegExp(`\\s*<link[^>]*href="[^"]*${f.fileName}"[^>]*>`) : null;
      if (!tag || !tag.test(page)) continue;
      page = page.replace(tag, ''); delete bundle[name];
      if (f.type === 'chunk') page = page.replace('</body>', () => `<script type="module">${f.code.replace(/<\/script/g, '<\\/script')}</script>\n</body>`); // the text is on screen before the model arrives
      else page = page.replace('</head>', () => `<style>${f.source}</style>\n</head>`);
    }
    html.source = page;
  },
});

// npm run build: landing as one file in dist/. npm run build:viewer: the model viewer in dist-viewer/. es2022: top level await
export default defineConfig(({ mode }) => mode === 'viewer'
  ? { base: './', build: { target: 'es2022', outDir: 'dist-viewer', chunkSizeWarningLimit: 900, rollupOptions: { input: 'viewer.html' } } }
  : { base: './', build: { target: 'es2022', copyPublicDir: false, assetsInlineLimit: () => true, cssCodeSplit: false, chunkSizeWarningLimit: 9000 }, plugins: [singleFile()] });
