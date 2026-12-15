import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name: 'legacy-html-links',
    enforce: 'post',
    generateBundle(_, bundle) {
      // Preserve bookmarked HTML URLs on static hosts.
      for (const page of ['movies', 'shows', 'checkout', 'bookings', 'admin', 'staff-validation']) {
        this.emitFile({ type: 'asset', fileName: page + '.html', source: bundle['index.html'].source });
      }
    },
  }],
});
