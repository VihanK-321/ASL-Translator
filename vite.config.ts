import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

/**
 * Writes dist/sw.js, the offline copy: it lists every built file so the installed app opens with no internet.
 * The version changes whenever any file does, so browsers pick up each new release.
 */
function offlineCopy(): Plugin {
  let outDir = 'dist';
  return {
    name: 'easy-asl-offline-copy',
    apply: 'build',
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
          const full = path.join(dir, e.name);
          if (e.isDirectory()) walk(full);
          else files.push('/' + path.relative(outDir, full).split(path.sep).join('/'));
        }
      };
      walk(outDir);
      const keep = files.filter((f) => f !== '/sw.js' && !f.endsWith('.map') && !f.split('/').some((p) => p.startsWith('.'))).sort();
      const template = fs.readFileSync(path.resolve(__dirname, 'offline/sw-template.js'), 'utf8');
      const hash = crypto.createHash('sha256').update(template);
      for (const f of keep) hash.update(f).update(fs.readFileSync(path.join(outDir, f)));
      const sw = template
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(['/', ...keep]));
      fs.writeFileSync(path.join(outDir, 'sw.js'), sw);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), offlineCopy()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
