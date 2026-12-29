import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
// eslint-disable-next-line test/no-import-node-test
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { load } from 'js-yaml';
import sharp from 'sharp';
import {
  formatKstDate,
  importMemo,
  normalizeDateString,
  normalizeVoidTags,
  parseFrontmatter,
} from './import-memo.mjs';

const SCRIPT_PATH = join(dirname(fileURLToPath(import.meta.url)), 'import-memo.mjs');

function makeTempDir(prefix = 'import-memo-test-') {
  return mkdtempSync(join(tmpdir(), prefix));
}

async function createSolidImage(filePath, { width, height, format = 'png', orientation }) {
  mkdirSync(dirname(filePath), { recursive: true });
  let pipeline = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 64, g: 128, b: 192 },
    },
  });
  if (orientation)
    pipeline = pipeline.withMetadata({ orientation });
  if (format === 'jpeg')
    await pipeline.jpeg({ quality: 90 }).toFile(filePath);
  else
    await pipeline.png().toFile(filePath);
}

async function createNoisyPng(filePath, { width, height }) {
  mkdirSync(dirname(filePath), { recursive: true });
  const raw = randomBytes(width * height * 3);
  await sharp(raw, { raw: { width, height, channels: 3 } }).png({ compressionLevel: 0 }).toFile(filePath);
}

function escapeAttrJson(obj) {
  return JSON.stringify(obj)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

describe('import-memo.mjs', () => {
  const tempRoots = [];
  const createWorkspace = () => {
    const root = makeTempDir();
    tempRoots.push(root);
    const blogRoot = join(root, 'blog');
    const memoDir = join(root, 'memo');
    const assetsDir = join(root, 'assets');
    mkdirSync(blogRoot, { recursive: true });
    mkdirSync(memoDir, { recursive: true });
    mkdirSync(assetsDir, { recursive: true });
    return { root, blogRoot, memoDir, assetsDir };
  };

  after(() => {
    for (const dir of tempRoots)
      rmSync(dir, { recursive: true, force: true });
  });

  describe('frontmatter parsing & fallbacks', () => {
    it('parses frontmatter, prefers CLI flags over memo fields, and drops personal-memo-only keys', async () => {
      const { blogRoot, memoDir } = createWorkspace();
      const inputPath = join(memoDir, 'note.md');
      writeFileSync(
        inputPath,
        [
          '---',
          'id: 01JXYZ12345678901234567890',
          'title: Memo Original Title',
          'date: 2026-05-10',
          'created: 2026-05-09T23:00:00+09:00',
          'tags:',
          '  - memo-tag',
          '  - astro',
          'done: false',
          'priority: high',
          'public: false',
          '---',
          '',
          '본문 내용입니다.',
        ].join('\n'),
        'utf8',
      );

      const result = await importMemo({
        slug: 'web/cli-override',
        category: 'Web',
        input: inputPath,
        blogRoot,
        title: 'CLI Title Override',
        created: '2026-06-01',
        tags: 'web, astro, web',
        description: 'SEO summary',
      });

      assert.equal(result.frontmatter.title, 'CLI Title Override');
      assert.equal(result.frontmatter.category, 'Web');
      assert.equal(result.frontmatter.created, '2026-06-01');
      assert.deepEqual(result.frontmatter.tags, ['web', 'astro']);
      assert.equal(result.frontmatter.description, 'SEO summary');
      assert.equal('id' in result.frontmatter, false);
      assert.equal('done' in result.frontmatter, false);
      assert.equal('priority' in result.frontmatter, false);
      assert.equal('public' in result.frontmatter, false);

      const written = readFileSync(result.outputPath, 'utf8');
      const reparsed = parseFrontmatter(written);
      assert.equal(reparsed.data.title, 'CLI Title Override');
      assert.equal(reparsed.data.category, 'Web');
      assert.equal(normalizeDateString(reparsed.data.created), '2026-06-01');
    });

    it('falls back to H1 heading for title and memo created/today KST for created date', async () => {
      const { blogRoot, memoDir } = createWorkspace();
      const inputPath = join(memoDir, 'no-fm.md');
      writeFileSync(inputPath, '# Extracted Heading Title\n\nParagraph text.\n', 'utf8');

      const fixedNow = new Date('2026-12-29T16:30:00.000Z'); // 2026-12-30 01:30 KST
      const result = await importMemo({
        slug: 'diary/h1-fallback',
        category: 'diary', // case-insensitive normalization -> Diary
        input: inputPath,
        blogRoot,
        now: fixedNow,
      });

      assert.equal(result.frontmatter.title, 'Extracted Heading Title');
      assert.equal(result.frontmatter.category, 'Diary');
      assert.equal(result.frontmatter.created, '2026-12-30');
      assert.equal(formatKstDate(fixedNow), '2026-12-30');
      // Leading H1 used as title should be stripped to avoid duplicate H1
      assert.equal(result.mdxContent.includes('# Extracted Heading Title'), false);
      assert.equal(result.mdxContent.includes('Paragraph text.'), true);
    });

    it('falls back to memo frontmatter date before created ISO timestamp', async () => {
      const { blogRoot, memoDir } = createWorkspace();
      const inputPath = join(memoDir, 'dates.md');
      writeFileSync(
        inputPath,
        '---\ntitle: Date Priority\ncreated: 2026-03-01T10:00:00+09:00\ndate: 2026-04-15\n---\n\nBody.\n',
        'utf8',
      );
      const result = await importMemo({
        slug: 'web/date-priority',
        category: 'Web',
        input: inputPath,
        blogRoot,
      });
      assert.equal(result.frontmatter.created, '2026-04-15');
    });
  });

  describe('WebP conversion, EXIF rotation, thumbnails, and ImageLoader rewriting', () => {
    it('converts local images to WebP (<=1600px, no upscaling, EXIF rotated & stripped) and injects ImageLoader', async () => {
      const { blogRoot, memoDir, assetsDir } = createWorkspace();
      await createSolidImage(join(assetsDir, 'wide.png'), { width: 2400, height: 1200 });
      await createSolidImage(join(assetsDir, 'small.png'), { width: 400, height: 300 });
      await createSolidImage(join(assetsDir, 'rotated.jpg'), {
        width: 200,
        height: 100,
        format: 'jpeg',
        orientation: 6, // 90 deg CW -> should normalize to 100x200
      });

      const inputPath = join(memoDir, 'images.md');
      writeFileSync(
        inputPath,
        [
          '---',
          'title: Image Pipeline',
          'date: 2026-12-30',
          '---',
          '',
          '![Wide shot](assets/wide.png)',
          '',
          '<img src="assets/small.png" alt="Small pic" width="200">',
          '',
          '![Rotated](assets/rotated.jpg)',
          '',
          'Duplicate reference: ![Again](assets/wide.png)',
          '',
          '```md',
          '![Do not touch](assets/wide.png)',
          '```',
        ].join('\n'),
        'utf8',
      );

      const result = await importMemo({
        slug: 'web/image-test',
        category: 'Web',
        input: inputPath,
        assetsDir,
        blogRoot,
        autoThumb: true,
      });

      assert.equal(result.images.length, 3);
      assert.equal(result.constructs.imageLoaderInjected, true);

      // 01.webp: 2400x1200 -> 1600x800
      assert.equal(result.images[0].publicUrl, '/images/blog/web/image-test/01.webp');
      assert.equal(result.images[0].width, 1600);
      assert.equal(result.images[0].height, 800);
      const meta01 = await sharp(result.images[0].outputPath).metadata();
      assert.equal(meta01.format, 'webp');
      assert.equal(meta01.width, 1600);
      assert.equal(meta01.height, 800);

      // 02.webp: 400x300 -> stays 400x300 (no upscaling)
      assert.equal(result.images[1].publicUrl, '/images/blog/web/image-test/02.webp');
      assert.equal(result.images[1].width, 400);
      assert.equal(result.images[1].height, 300);

      // 03.webp: 200x100 with EXIF orientation 6 -> 100x200, EXIF stripped
      assert.equal(result.images[2].publicUrl, '/images/blog/web/image-test/03.webp');
      assert.equal(result.images[2].width, 100);
      assert.equal(result.images[2].height, 200);
      const meta03 = await sharp(result.images[2].outputPath).metadata();
      assert.equal(meta03.format, 'webp');
      assert.equal(meta03.width, 100);
      assert.equal(meta03.height, 200);
      assert.equal(meta03.exif, undefined);

      // Auto-thumb generated 512x512 cover WebP
      assert.ok(result.thumbnail);
      assert.equal(result.thumbnail.publicUrl, '/images/blog/web/image-test/thumb.webp');
      assert.equal(result.frontmatter.thumbnail, '/images/blog/web/image-test/thumb.webp');
      const thumbMeta = await sharp(result.thumbnail.outputPath).metadata();
      assert.equal(thumbMeta.format, 'webp');
      assert.equal(thumbMeta.width, 512);
      assert.equal(thumbMeta.height, 512);

      // Check MDX output
      assert.equal(
        result.mdxContent.includes('import ImageLoader from \'@/components/Blog/ImageLoader.astro\';'),
        true,
      );
      assert.equal(
        result.mdxContent.includes('<ImageLoader src="/images/blog/web/image-test/01.webp" alt="Wide shot" width={1600} height={800} />'),
        true,
      );
      assert.equal(
        result.mdxContent.includes('<ImageLoader src="/images/blog/web/image-test/02.webp" alt="Small pic" width={400} height={300} />'),
        true,
      );
      assert.equal(
        result.mdxContent.includes('<ImageLoader src="/images/blog/web/image-test/03.webp" alt="Rotated" width={100} height={200} />'),
        true,
      );
      // Duplicate reused 01.webp
      assert.equal(
        result.mdxContent.includes('<ImageLoader src="/images/blog/web/image-test/01.webp" alt="Again" width={1600} height={800} />'),
        true,
      );
      // Code block image untouched
      assert.equal(result.mdxContent.includes('![Do not touch](assets/wide.png)'), true);
    });

    it('supports explicit --thumbnail and --dry-run without writing any files', async () => {
      const { blogRoot, memoDir, assetsDir } = createWorkspace();
      await createSolidImage(join(assetsDir, 'hero.png'), { width: 800, height: 600 });
      const inputPath = join(memoDir, 'dry.md');
      writeFileSync(inputPath, '---\ntitle: Dry Run\ndate: 2026-12-30\n---\n\n![Hero](assets/hero.png)\n', 'utf8');

      const result = await importMemo({
        slug: 'web/dry-run',
        category: 'Web',
        input: inputPath,
        assetsDir,
        blogRoot,
        thumbnail: 'hero.png',
        dryRun: true,
      });

      assert.equal(result.dryRun, true);
      assert.equal(result.images.length, 1);
      assert.equal(result.thumbnail.width, 512);
      assert.equal(result.frontmatter.thumbnail, '/images/blog/web/dry-run/thumb.webp');
      assert.equal(existsSync(result.outputPath), false);
      assert.equal(existsSync(result.images[0].outputPath), false);
      assert.equal(existsSync(result.thumbnail.outputPath), false);
    });
  });

  describe('MDX void-tag normalization', () => {
    it('normalizes <br>, <hr>, and non-asset <img> tags while preserving code fences and inline code', () => {
      const input = 'Line 1<br>Line 2<BR >\n<hr class="sep">\n<img src="https://example.com/a.png" alt="ext">\n<br />\n';
      const { text, count } = normalizeVoidTags(input);
      assert.equal(count, 4);
      assert.equal(text.includes('<br />Line 2<br />'), true);
      assert.equal(text.includes('<hr class="sep" />'), true);
      assert.equal(text.includes('<img src="https://example.com/a.png" alt="ext" />'), true);
    });

    it('does not touch void tags inside fenced code blocks or inline code spans during import', async () => {
      const { blogRoot, memoDir } = createWorkspace();
      const inputPath = join(memoDir, 'void.md');
      writeFileSync(
        inputPath,
        [
          '---',
          'title: Void Tags',
          'date: 2026-12-30',
          '---',
          '',
          'Hello<br>World and inline `<br>` plus `<img src="x">`.',
          '',
          '<hr>',
          '',
          '<img src="https://example.com/photo.jpg" alt="Photo">',
          '',
          '```html',
          '<div><br><hr><img src="raw.png"></div>',
          '```',
        ].join('\n'),
        'utf8',
      );

      const result = await importMemo({
        slug: 'web/void-tags',
        category: 'Web',
        input: inputPath,
        blogRoot,
      });

      assert.equal(result.constructs.voidTagsNormalized, 3);
      assert.equal(result.mdxContent.includes('Hello<br />World and inline `<br>` plus `<img src="x">`.'), true);
      assert.equal(result.mdxContent.includes('<hr />'), true);
      assert.equal(result.mdxContent.includes('<img src="https://example.com/photo.jpg" alt="Photo" />'), true);
      assert.equal(result.mdxContent.includes('<div><br><hr><img src="raw.png"></div>'), true);
    });
  });

  describe('memo-only constructs', () => {
    it('extracts Excalidraw drawings to sidecar JSON and inserts MDX TODO comment', async () => {
      const { blogRoot, memoDir } = createWorkspace();
      const drawingsDir = join(memoDir, 'custom-drawings');
      const drawingPayload = {
        version: 1,
        scene: {
          elements: [
            { id: '1', type: 'rectangle', text: 'A -> B' },
            { id: '2', type: 'arrow' },
          ],
        },
      };
      const inputPath = join(memoDir, 'drawing.md');
      writeFileSync(
        inputPath,
        [
          '---',
          'title: Architecture Diagram',
          'date: 2026-12-30',
          '---',
          '',
          'Before diagram.',
          '',
          `<div data-memo-drawing="${escapeAttrJson(drawingPayload)}"></div>`,
          '',
          'After diagram.',
        ].join('\n'),
        'utf8',
      );

      const result = await importMemo({
        slug: 'web/drawing-test',
        category: 'Web',
        input: inputPath,
        blogRoot,
        drawingsDir,
      });

      assert.equal(result.constructs.drawings.length, 1);
      assert.equal(result.constructs.drawings[0].elementCount, 2);
      assert.equal(existsSync(result.constructs.drawings[0].outputPath), true);

      const extracted = JSON.parse(readFileSync(result.constructs.drawings[0].outputPath, 'utf8'));
      assert.deepEqual(extracted, drawingPayload);
      assert.equal(result.mdxContent.includes('{/* TODO(memo-drawing #1):'), true);
      assert.equal(result.mdxContent.includes('data-memo-drawing'), false);
      assert.equal(result.warnings.some((w) => w.includes('Excalidraw drawing #1')), true);
    });

    it('parses data-memo-taste-chart into schema-valid Tasting frontmatter fields and scores table', async () => {
      const { blogRoot, memoDir } = createWorkspace();
      const tastePayload = {
        kind: 'sake',
        sakePoint: { amakara: 3, noutan: 4 },
        attributes: {
          brand: '獺祭',
          brewery: '旭酒造',
          prefecture: '山口県',
          tokuteiMeisho: '純米大吟醸',
          riceType: ['山田錦'],
          seimaiBuai: '45%',
          alcohol: '16%',
          nihonshuDo: '+3',
          sando: 1.5,
        },
        flavorTags: ['백도향', '깔끔한 후미'],
        scores: { 향: 5, 단맛: 4, 산미: 3 },
        notes: '차갑게 마시면 긴죠향이 돋보인다.',
      };
      const inputPath = join(memoDir, 'sake.md');
      writeFileSync(
        inputPath,
        [
          '---',
          'title: 獺祭 45',
          'date: 2026-12-30',
          '---',
          '',
          `<div data-memo-taste-chart="${escapeAttrJson(tastePayload)}"></div>`,
        ].join('\n'),
        'utf8',
      );

      const result = await importMemo({
        slug: 'tasting/dassai-test',
        category: 'Tasting',
        input: inputPath,
        blogRoot,
      });

      assert.equal(result.constructs.tasteCharts.length, 1);
      assert.equal(result.frontmatter.drinkKind, 'nihonshu');
      assert.equal(result.frontmatter.brand, '獺祭');
      assert.equal(result.frontmatter.brewery, '旭酒造');
      assert.equal(result.frontmatter.prefecture, '山口県');
      assert.equal(result.frontmatter.tokuteiMeisho, '純米大吟醸');
      assert.deepEqual(result.frontmatter.riceType, ['山田錦']);
      assert.equal(result.frontmatter.seimaiBuai, 45);
      assert.equal(result.frontmatter.alcohol, 16);
      assert.equal(result.frontmatter.nihonshuDo, 3);
      assert.equal(result.frontmatter.sando, 1.5);
      assert.equal(result.frontmatter.amakara, 3);
      assert.equal(result.frontmatter.noutan, 4);
      assert.deepEqual(result.frontmatter.flavorTags, ['백도향', '깔끔한 후미']);

      assert.equal(result.mdxContent.includes('| 향 | 5 |'), true);
      assert.equal(result.mdxContent.includes('차갑게 마시면 긴죠향이 돋보인다.'), true);
      assert.equal(result.mdxContent.includes('data-memo-taste-chart'), false);
    });

    it('ignores invalid prefecture/tokuteiMeisho values from taste chart with warnings', async () => {
      const { blogRoot, memoDir } = createWorkspace();
      const inputPath = join(memoDir, 'bad-tasting.md');
      const payload = {
        kind: 'whisky',
        attributes: { prefecture: 'InvalidPref', tokuteiMeisho: 'UnknownGrade' },
      };
      writeFileSync(
        inputPath,
        `---\ntitle: Bad Tasting\ndate: 2026-12-30\n---\n\n<div data-memo-taste-chart="${escapeAttrJson(payload)}"></div>\n`,
        'utf8',
      );

      const result = await importMemo({
        slug: 'tasting/bad-fields',
        category: 'Tasting',
        input: inputPath,
        blogRoot,
      });

      assert.equal(result.frontmatter.drinkKind, 'whisky');
      assert.equal('prefecture' in result.frontmatter, false);
      assert.equal('tokuteiMeisho' in result.frontmatter, false);
      assert.equal(result.warnings.some((w) => w.includes('InvalidPref')), true);
      assert.equal(result.warnings.some((w) => w.includes('UnknownGrade')), true);
    });

    it('unwraps data-memo-columns cleanly including nested images and code blocks', async () => {
      const { blogRoot, memoDir, assetsDir } = createWorkspace();
      await createSolidImage(join(assetsDir, 'col.png'), { width: 320, height: 240 });
      const inputPath = join(memoDir, 'columns.md');
      writeFileSync(
        inputPath,
        [
          '---',
          'title: Columns Post',
          'date: 2026-12-30',
          '---',
          '',
          '<div data-memo-columns="2">',
          '<div data-memo-column>',
          'Left column with ![Pic](assets/col.png)',
          '</div>',
          '<div data-memo-column>',
          '',
          '```ts',
          'const x = 1;',
          '```',
          '',
          '</div>',
          '</div>',
        ].join('\n'),
        'utf8',
      );

      const result = await importMemo({
        slug: 'web/columns-test',
        category: 'Web',
        input: inputPath,
        assetsDir,
        blogRoot,
      });

      assert.equal(result.constructs.columnsUnwrapped, 1);
      assert.equal(result.mdxContent.includes('data-memo-columns'), false);
      assert.equal(result.mdxContent.includes('data-memo-column'), false);
      assert.equal(
        result.mdxContent.includes('Left column with <ImageLoader src="/images/blog/web/columns-test/01.webp" alt="Pic" width={320} height={240} />'),
        true,
      );
      assert.equal(result.mdxContent.includes('const x = 1;'), true);
    });

    it('strips /m/<ulid> internal links to plain labels and strips /api/attachments/<ulid> with warnings', async () => {
      const { blogRoot, memoDir } = createWorkspace();
      const inputPath = join(memoDir, 'links.md');
      writeFileSync(
        inputPath,
        [
          '---',
          'title: Link Cleanup',
          'date: 2026-12-30',
          '---',
          '',
          'See [관련 메모](/m/01JXYZ00000000000000000001) and [외부 공개](https://example.com/blog/m/keep).',
          '',
          'HTML link: <a href="/m/01JXYZ00000000000000000002">또 다른 메모</a>.',
          '',
          'Attachment: [spec.pdf](/api/attachments/01JXYZ00000000000000000003) end.',
          '',
          'HTML attachment: <a href="/api/attachments/01JXYZ00000000000000000004">archive.zip</a> done.',
          '',
          'Inline code `/m/01KEEP` and `/api/attachments/01KEEP` stay intact.',
        ].join('\n'),
        'utf8',
      );

      const result = await importMemo({
        slug: 'web/links-test',
        category: 'Web',
        input: inputPath,
        blogRoot,
      });

      assert.equal(result.constructs.internalLinks.length, 2);
      assert.equal(result.constructs.attachments.length, 2);
      assert.equal(result.mdxContent.includes('See 관련 메모 and [외부 공개](https://example.com/blog/m/keep).'), true);
      assert.equal(result.mdxContent.includes('HTML link: 또 다른 메모.'), true);
      assert.equal(result.mdxContent.includes('/api/attachments/01JXYZ'), false);
      assert.equal(result.mdxContent.includes('Inline code `/m/01KEEP` and `/api/attachments/01KEEP` stay intact.'), true);
      assert.equal(result.warnings.some((w) => w.includes('/m/01JXYZ00000000000000000001')), true);
      assert.equal(result.warnings.some((w) => w.includes('/api/attachments/01JXYZ00000000000000000003')), true);
    });
  });

  describe('3MB image budget warning', () => {
    it('warns clearly when total generated image size exceeds 3MB', async () => {
      const { blogRoot, memoDir, assetsDir } = createWorkspace();
      // High-entropy 1600x1600 random-pixel PNGs encode to ~1.7MB+ WebP each -> 2 images > 3MB
      await createNoisyPng(join(assetsDir, 'noisy1.png'), { width: 1600, height: 1600 });
      await createNoisyPng(join(assetsDir, 'noisy2.png'), { width: 1600, height: 1600 });

      const inputPath = join(memoDir, 'heavy.md');
      writeFileSync(
        inputPath,
        '---\ntitle: Heavy Post\ndate: 2026-12-30\n---\n\n![N1](assets/noisy1.png)\n\n![N2](assets/noisy2.png)\n',
        'utf8',
      );

      const result = await importMemo({
        slug: 'travel/heavy-post',
        category: 'Travel',
        input: inputPath,
        assetsDir,
        blogRoot,
        dryRun: true,
      });

      assert.equal(result.totalImageBytes > 3 * 1024 * 1024, true, `expected >3MB, got ${result.totalImageBytes}`);
      assert.equal(result.overImageBudget, true);
      assert.equal(result.warnings.some((w) => w.includes('exceeds the 3.00 MB budget')), true);
    });
  });

  describe('CLI execution', () => {
    it('prints valid structured JSON report to stdout and writes output files', async () => {
      const { blogRoot, memoDir, assetsDir } = createWorkspace();
      await createSolidImage(join(assetsDir, 'cli.png'), { width: 640, height: 480 });
      const inputPath = join(memoDir, 'cli-memo.md');
      writeFileSync(
        inputPath,
        '---\ntitle: CLI Run\ndate: 2026-12-30\n---\n\n![CLI img](assets/cli.png)\n',
        'utf8',
      );

      const stdout = execFileSync(
        process.execPath,
        [
          SCRIPT_PATH,
          '--slug',
          'web/cli-e2e',
          '--category',
          'Web',
          '--input',
          inputPath,
          '--assets-dir',
          assetsDir,
          '--blog-root',
          blogRoot,
          '--tags',
          'cli,test',
          '--thumbnail',
          'cli.png',
        ],
        { encoding: 'utf8' },
      );

      const report = JSON.parse(stdout);
      assert.equal(report.slug, 'web/cli-e2e');
      assert.equal(report.frontmatter.title, 'CLI Run');
      assert.deepEqual(report.frontmatter.tags, ['cli', 'test']);
      assert.equal(report.frontmatter.thumbnail, '/images/blog/web/cli-e2e/thumb.webp');
      assert.equal(report.images.length, 1);
      assert.equal(existsSync(report.outputPath), true);

      const written = readFileSync(report.outputPath, 'utf8');
      const fm = load(written.match(/^---\n([\s\S]*?)\n---/)[1]);
      assert.equal(fm.title, 'CLI Run');
    });
  });
});
