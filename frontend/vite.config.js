import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { compression } from "vite-plugin-compression2";
import { copyFileSync } from 'fs';
import { resolve } from 'path';

// App build only: re-encode bundled PNG/JPEG images (same pixel size, so
// layouts and the AI Designer are unaffected) to cut the app's image weight
// roughly 3x. Palette PNG at quality 90 is visually indistinguishable here.
function appImageOptimizer() {
  return {
    name: 'app-image-optimizer',
    apply: 'build',
    async generateBundle(_options, bundle) {
      const sharp = (await import('sharp')).default;
      let before = 0, after = 0;
      for (const asset of Object.values(bundle)) {
        if (asset.type !== 'asset' || !/\.(png|jpe?g)$/i.test(asset.fileName)) continue;
        const src = Buffer.from(asset.source);
        if (src.length < 40 * 1024) continue;
        const out = /\.png$/i.test(asset.fileName)
          ? await sharp(src).png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toBuffer()
          : await sharp(src).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
        before += src.length;
        if (out.length < src.length) { asset.source = out; after += out.length; } else { after += src.length; }
      }
      if (before) console.log(`[app-image-optimizer] ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
    },
  };
}

// https://vitejs.dev/config/
// `vite build --mode app` = Capacitor (Android/iOS) build. It skips the
// .gz/.br copies: they are only for nginx, and Android's asset merger treats
// `x.js.gz` as a duplicate of `x.js` and fails the build.
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode === 'app' ? [appImageOptimizer()] : [
      compression({
        algorithm: 'gzip',
        exclude: [/\.(br)$/, /\.(gz)$/],
        threshold: 1024,
      }),
      compression({
        algorithm: 'brotliCompress',
        exclude: [/\.(br)$/, /\.(gz)$/],
        threshold: 1024,
      }),
    ]),
    // imagetools disabled — import is missing; re-enable after adding:
    // import imagetools from 'vite-imagetools'
    // imagetools({
    //   defaultDirectives: new URLSearchParams([
    //     ['format', 'webp'],
    //     ['quality', '75'],
    //   ]),
    //   include: /\.(jpe?g|png|gif|tiff|webp)$/i,
    //   exclude: [/node_modules/, /\.svg$/],
    //   silent: true,
    //   failOnError: false,
    //   extendURL: (url, { searchParams }) => {
    //     searchParams.set('v', Date.now());
    //     return url;
    //   },
    // }),
    {
      name: 'copy-seo-files',
      closeBundle() {
        // Copy robots.txt
        copyFileSync(
          resolve(__dirname, 'robots.txt'),
          resolve(__dirname, 'dist/robots.txt')
        );
        // Copy sitemap.xml
        copyFileSync(
          resolve(__dirname, 'sitemap.xml'),
          resolve(__dirname, 'dist/sitemap.xml')
        );
        // Copy sitemap-main.xml
        copyFileSync(
          resolve(__dirname, 'sitemap-main.xml'),
          resolve(__dirname, 'dist/sitemap-main.xml')
        );
      }
    }
  ],
  server: {
    port: 5173,
    host: true,
    headers: {
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'X-XSS-Protection': '1; mode=block',
    },
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://127.0.0.1:4000',
        changeOrigin: true,
        secure: false
      }
    },
    hmr: {
      host: 'localhost',
      overlay: false
    }
  },
  build: {
    minify: "terser",
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        // Object-form manualChunks is safe — Rollup resolves ordering automatically.
        // Avoid function-form: it caused TDZ crashes ("Cannot access 't' before init")
        // because circular chunk deps could not be deterministically ordered.
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-swiper': ['swiper'],
          'vendor-mui': ['@mui/material', '@emotion/react', '@emotion/styled'],
        },
        assetFileNames: (assetInfo) => {
          if (assetInfo.name === 'style.css') return 'assets/css/[name]-[hash][extname]';
          if (assetInfo.name === 'main.js') return 'assets/js/[name]-[hash][extname]';
          if (/\.(png|jpe?g|gif|svg|webp)$/.test(assetInfo.name)) {
            return 'assets/images/[name]-[hash][extname]';
          }
          return 'assets/[name]-[hash][extname]';
        },
      },
    },
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    emptyOutDir: true,
    cssCodeSplit: true,
    reportCompressedSize: false,
    // The app runs in Android's evergreen Chromium WebView: ship modern JS
    // (smaller, faster to parse). The website keeps es2015 for old browsers.
    target: mode === 'app' ? 'es2020' : 'es2015',
    terserOptions: {
      compress: {
        drop_console: false,
        drop_debugger: true,
        pure_funcs: ['console.log', 'console.info', 'console.debug'],
        passes: 2,
        dead_code: true,
        global_defs: {
          'process.env.NODE_ENV': '"production"'
        }
      },
      mangle: {
        safari10: true
      },
      format: {
        comments: false,
        ascii_only: true
      },
    },
  },
  optimizeDeps: {
    include: [
      "react", 
      "react-dom", 
      "react-router-dom", 
      "react-toastify",
      "@headlessui/react",
      "@heroicons/react",
      "axios",
      "lodash"
    ],
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
    esbuildOptions: {
      target: 'es2015',
      treeShaking: true,
      minify: true,
    }
  },
  base: '/',
  preview: {
    port: 5173,
    strictPort: true,
    host: true,
  },
}));
