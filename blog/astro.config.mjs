import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import svelte from '@astrojs/svelte';
import vue from '@astrojs/vue';
import { pluginCollapsibleSections } from '@expressive-code/plugin-collapsible-sections';
import { pluginLineNumbers } from '@expressive-code/plugin-line-numbers';
import tailwindcss from '@tailwindcss/vite';
import expressiveCode from 'astro-expressive-code';
import pagefind from 'astro-pagefind';
// @ts-check
import { defineConfig, passthroughImageService } from 'astro/config';
import { pluginColorChips } from 'expressive-code-color-chips';
import { lookup } from 'mrmime';

import rehypeKatex from 'rehype-katex';

import remarkMath from 'remark-math';

import rehypeImgAttrs from './src/plugins/rehypeImgAttrs.mjs';
import remarkLyricsBlock from './src/plugins/remarkLyricsBlock.mjs';
import remarkMermaidToHtml, { closeMermaidRenderer } from './src/plugins/remarkMermaidToHtml.mjs';
import rocketLoaderOptOut from './src/plugins/rocketLoaderOptOut.mjs';

// https://astro.build/config

const SCSS_Logger = {
  warn(message, options) {
    // Mute "Mixed Declarations" warning
    if (options.deprecation && message.includes('mixed-decls')) {
      return;
    }
    // List all other warnings
    console.warn(`▲ [WARNING]: ${message}`);
  },
};

export default defineConfig({
  // Enable React to support React JSX components.
  site: 'https://www.jun-devlog.win',
  i18n: {
    defaultLocale: 'ko',
    locales: ['ko', 'en', { path: 'jp', codes: ['ja'] }],
    routing: { prefixDefaultLocale: false },
  },
  redirects: {
    '/blog/tasting/sake-guide': '/blog/tasting/nihonshu-guide',
    '/jp/blog/tasting/sake-guide': '/jp/blog/tasting/nihonshu-guide',
    '/en/blog/tasting/sake-guide': '/en/blog/tasting/nihonshu-guide',
    '/blog/tasting/nihonshu-guide-2': '/blog/tasting/nihonshu-guide',
    '/blog/tasting/nihonshu-guide-3': '/blog/tasting/nihonshu-guide',
    '/en/blog/tasting/nihonshu-guide-2': '/en/blog/tasting/nihonshu-guide',
    '/en/blog/tasting/nihonshu-guide-3': '/en/blog/tasting/nihonshu-guide',
    '/jp/blog/tasting/nihonshu-guide-2': '/jp/blog/tasting/nihonshu-guide',
    '/jp/blog/tasting/nihonshu-guide-3': '/jp/blog/tasting/nihonshu-guide',
    '/blog/tasting/beer-guide-2': '/blog/tasting/beer-guide',
    '/blog/tasting/beer-guide-3': '/blog/tasting/beer-guide',
    '/en/blog/tasting/beer-guide-2': '/en/blog/tasting/beer-guide',
    '/en/blog/tasting/beer-guide-3': '/en/blog/tasting/beer-guide',
    '/jp/blog/tasting/beer-guide-2': '/jp/blog/tasting/beer-guide',
    '/jp/blog/tasting/beer-guide-3': '/jp/blog/tasting/beer-guide',
    '/blog/tasting/whisky-guide-2': '/blog/tasting/whisky-guide',
    '/blog/tasting/whisky-guide-3': '/blog/tasting/whisky-guide',
    '/en/blog/tasting/whisky-guide-2': '/en/blog/tasting/whisky-guide',
    '/en/blog/tasting/whisky-guide-3': '/en/blog/tasting/whisky-guide',
    '/jp/blog/tasting/whisky-guide-2': '/jp/blog/tasting/whisky-guide',
    '/jp/blog/tasting/whisky-guide-3': '/jp/blog/tasting/whisky-guide',
    '/jp/project/sake-slide2': '/jp/playground/sake-slide2',
    '/en/project/sake-slide2': '/en/playground/sake-slide2',
    '/jp/project/sake-slide1': '/jp/playground/sake-slide1',
    '/en/project/sake-slide1': '/en/playground/sake-slide1',
    '/jp/project/ai-tetris': '/jp/playground/ai-tetris',
    '/en/project/ai-tetris': '/en/playground/ai-tetris',
    '/project/ai-tetris': '/playground/ai-tetris',
    '/project/sake-slide1': '/playground/sake-slide1',
    '/project/sake-slide2': '/playground/sake-slide2',
  },
  // Astro 7 changed the default to 'jsx', which drops whitespace between inline
  // elements. Pinned to the pre-v7 lossless behaviour; switching to 'jsx' needs a
  // visual pass over the posts first.
  compressHTML: true,
  // ClientRouter turns prefetching on by default. The HTML is not cached at Cloudflare,
  // so Speed Brain refuses every prefetch with a 503 and the console fills with errors.
  prefetch: false,
  integrations: [react(), svelte(), vue(), sitemap({
    filter: (page) => !page.includes('/404'),
  }), expressiveCode({
    themes: ['kanagawa-dragon', 'catppuccin-latte'],
    plugins: [pluginCollapsibleSections(), pluginLineNumbers(), pluginColorChips()],
  }), mdx({}), pagefind(), {
    name: 'static-mermaid',
    hooks: {
      'astro:build:done': closeMermaidRenderer,
      'astro:server:done': closeMermaidRenderer,
    },
  }, rocketLoaderOptOut()],
  image: {
    service: passthroughImageService(),
  },
  markdown: {
    // Astro 7 defaults to the satteri processor; keep the remark/rehype pipeline
    // since mermaid/math/lyrics/katex/img-attrs plugins depend on it. MDX inherits this.
    processor: unified({
      // Invalidate Astro's stored Markdown HTML when migrating the render format.
      remarkPlugins: [[remarkMermaidToHtml, { renderVersion: 2 }], remarkMath, remarkLyricsBlock],
      rehypePlugins: [rehypeKatex, rehypeImgAttrs],
    }),
    syntaxHighlight: false,
  },
  vite: {
    plugins: [
      tailwindcss(),
      {
        name: 'serve-image-assets',
        configureServer(server) {
          server.middlewares.use('/files', (req, res, next) => {
            const filePath = path.join(process.cwd(), 'image-assets', req.url);
            if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
              res.setHeader('Content-Type', lookup(filePath) || 'application/octet-stream');
              res.setHeader('Cache-Control', 'public, max-age=86400');
              fs.createReadStream(filePath).pipe(res);
            }
            else {
              // Proxy to production server (e.g. live2d models on raspi)
              const proxyUrl = `https://www.jun-devlog.win/files${req.url}`;
              https.get(proxyUrl, (proxyRes) => {
                if (proxyRes.statusCode !== 200) { next(); return; }
                res.writeHead(proxyRes.statusCode, {
                  'Content-Type': proxyRes.headers['content-type'] || 'application/octet-stream',
                  'Cache-Control': 'public, max-age=86400',
                });
                proxyRes.pipe(res);
              }).on('error', () => next());
            }
          });
        },
      },
    ],
    ssr: {
      noExternal: ['tegaki'],
    },
    optimizeDeps: {
      exclude: ['tegaki', 'tegaki/react', 'tegaki/fonts/caveat'],
      // pre-bundle framer-motion up front so dev edits don't trigger a mid-session
      // re-optimization (which 504s already-open tabs and kills tegaki islands)
      include: ['framer-motion'],
    },
    css: {
      preprocessorOptions: {
        scss: {
          logger: SCSS_Logger,
        },
      },
    },
  },

});
