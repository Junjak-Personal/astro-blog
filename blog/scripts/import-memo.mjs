#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { dump, load } from 'js-yaml';
import sharp from 'sharp';

export const ALLOWED_CATEGORIES = ['Web', 'Diary', 'Game', 'Music', 'Tasting', 'Travel'];
export const DEFAULT_IMAGE_BUDGET_BYTES = 3 * 1024 * 1024; // 3MB
export const MAX_IMAGE_WIDTH = 1600;
export const WEBP_QUALITY = 80;
export const THUMB_SIZE = 512;

export const DRINK_KINDS = new Set(['nihonshu', 'whisky', 'beer', 'other']);
export const LYRICS_TYPES = new Set(['jpop', 'kpop', 'pop']);
export const TOKUTEI_MEISHO = new Set([
  '純米大吟醸',
  '大吟醸',
  '純米吟醸',
  '吟醸',
  '特別純米',
  '特別本醸造',
  '純米',
  '本醸造',
  '普通酒',
]);
export const PREFECTURES = new Set([
  '北海道',
  '青森県',
  '岩手県',
  '宮城県',
  '秋田県',
  '山形県',
  '福島県',
  '茨城県',
  '栃木県',
  '群馬県',
  '埼玉県',
  '千葉県',
  '東京都',
  '神奈川県',
  '新潟県',
  '富山県',
  '石川県',
  '福井県',
  '山梨県',
  '長野県',
  '岐阜県',
  '静岡県',
  '愛知県',
  '三重県',
  '滋賀県',
  '京都府',
  '大阪府',
  '兵庫県',
  '奈良県',
  '和歌山県',
  '鳥取県',
  '島根県',
  '岡山県',
  '広島県',
  '山口県',
  '徳島県',
  '香川県',
  '愛媛県',
  '高知県',
  '福岡県',
  '佐賀県',
  '長崎県',
  '熊本県',
  '大分県',
  '宮崎県',
  '鹿児島県',
  '沖縄県',
]);

const DEFAULT_BLOG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const IMAGE_LOADER_IMPORT = 'import ImageLoader from \'@/components/Blog/ImageLoader.astro\';';

export function formatKstDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function normalizeDateString(value) {
  if (value === undefined || value === null || value === '')
    return undefined;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime()))
      return undefined;
    return formatKstDate(value);
  }
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str))
    return str;
  if (/^\d{4}-\d{2}-\d{2}T.*[+-]\d{2}:?\d{2}$/.test(str))
    return str.slice(0, 10);
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime()))
    return formatKstDate(parsed);
  return undefined;
}

export function normalizeSlug(rawSlug) {
  if (!rawSlug || typeof rawSlug !== 'string')
    throw new Error('Missing required option: --slug');
  let slug = rawSlug.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  slug = slug.replace(/\.(?:mdx|md)$/i, '');
  if (!slug)
    throw new Error(`Invalid --slug: "${rawSlug}"`);
  const segments = slug.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..')
      throw new Error(`Invalid --slug segment in "${rawSlug}"`);
  }
  return segments.join('/');
}

export function normalizeCategory(rawCategory) {
  if (!rawCategory || typeof rawCategory !== 'string')
    return undefined;
  const trimmed = rawCategory.trim();
  const matched = ALLOWED_CATEGORIES.find((c) => c.toLowerCase() === trimmed.toLowerCase());
  if (!matched) {
    throw new Error(
      `Invalid --category "${rawCategory}". Expected one of: ${ALLOWED_CATEGORIES.join(', ')}`,
    );
  }
  return matched;
}

export function parseFrontmatter(source) {
  const normalized = source.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---[^\S\n]*\n(?:([\s\S]*?)\n)?---[^\S\n]*(?:\n|$)/);
  if (!match)
    return { data: {}, body: normalized };
  const parsed = match[1] ? load(match[1]) : {};
  const data = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  const body = normalized.slice(match[0].length);
  return { data, body };
}

export function decodeHtmlEntities(str) {
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, '\'')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function splitByCodeFences(markdown) {
  const lines = markdown.split('\n');
  const segments = [];
  let buffer = [];
  let activeFence = null;

  const flush = (type) => {
    if (buffer.length > 0) {
      segments.push({ type, content: buffer.join('\n') });
      buffer = [];
    }
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})([^`~]*)$/);
    if (!activeFence && fenceMatch) {
      flush('text');
      activeFence = { char: fenceMatch[1][0], length: fenceMatch[1].length };
      buffer.push(line);
    }
    else if (activeFence) {
      buffer.push(line);
      if (
        fenceMatch
        && fenceMatch[1][0] === activeFence.char
        && fenceMatch[1].length >= activeFence.length
        && !fenceMatch[2].trim()
      ) {
        flush('code');
        activeFence = null;
      }
    }
    else {
      buffer.push(line);
    }
  }

  flush(activeFence ? 'code' : 'text');
  return segments;
}

export function joinSegments(segments) {
  return segments.map((s) => s.content).join('\n');
}

export function maskInlineCode(text) {
  const tokens = [];
  let sentinel = 'IM_INLINECODE';
  while (text.includes(sentinel))
    sentinel = `${sentinel}_X`;
  const masked = text.replace(/(`+)([\s\S]*?)\1/g, (match) => {
    const idx = tokens.length;
    tokens.push(match);
    return `@@${sentinel}_${idx}@@`;
  });
  const restoreRegex = new RegExp(`@@${sentinel}_(\\d+)@@`, 'g');
  return {
    masked,
    restore: (input) => input.replace(restoreRegex, (_, i) => tokens[Number(i)]),
  };
}

/**
 * Quote-aware HTML tag scanner starting at an index where text[start] === '<'.
 * Returns { end, tagName, isClosing, isSelfClosing, rawAttrs } or null.
 */
export function scanHtmlTag(text, start) {
  if (text[start] !== '<')
    return null;
  let i = start + 1;
  let isClosing = false;
  if (text[i] === '/') {
    isClosing = true;
    i++;
  }
  const nameStart = i;
  while (i < text.length && /[a-z0-9:-]/i.test(text[i])) i++;
  if (i === nameStart)
    return null;
  const tagName = text.slice(nameStart, i);
  const attrsStart = i;
  let quote = null;
  while (i < text.length) {
    const ch = text[i];
    if (quote) {
      if (ch === quote)
        quote = null;
    }
    else if (ch === '"' || ch === '\'') {
      quote = ch;
    }
    else if (ch === '>') {
      let attrsEnd = i;
      let isSelfClosing = false;
      if (!isClosing) {
        let j = i - 1;
        while (j >= attrsStart && /\s/.test(text[j])) j--;
        if (j >= attrsStart && text[j] === '/') {
          isSelfClosing = true;
          attrsEnd = j;
        }
      }
      return {
        start,
        end: i + 1,
        tagName,
        isClosing,
        isSelfClosing,
        rawAttrs: text.slice(attrsStart, attrsEnd),
      };
    }
    i++;
  }
  return null;
}

export function parseHtmlAttributes(rawAttrs) {
  const attrs = {};
  const regex = /([a-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gi;
  for (const match of rawAttrs.matchAll(regex)) {
    const key = match[1].toLowerCase();
    const rawValue = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(rawValue);
  }
  return attrs;
}

function findCodeFenceRanges(text) {
  const ranges = [];
  const lines = text.split('\n');
  let offset = 0;
  let activeFence = null;
  let fenceStart = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineEnd = offset + line.length;
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})([^`~]*)$/);
    if (!activeFence && fenceMatch) {
      activeFence = { char: fenceMatch[1][0], length: fenceMatch[1].length };
      fenceStart = offset;
    }
    else if (
      activeFence
      && fenceMatch
      && fenceMatch[1][0] === activeFence.char
      && fenceMatch[1].length >= activeFence.length
      && !fenceMatch[2].trim()
    ) {
      ranges.push([fenceStart, lineEnd]);
      activeFence = null;
      fenceStart = -1;
    }
    offset = lineEnd + 1;
  }

  if (activeFence && fenceStart !== -1)
    ranges.push([fenceStart, text.length]);

  return ranges;
}

function isInsideRanges(index, ranges) {
  for (const [start, end] of ranges) {
    if (index >= start && index < end)
      return true;
    if (start > index)
      break;
  }
  return false;
}

/**
 * Finds top-level balanced <div>...</div> blocks matching a predicate on parsed attributes.
 * Skips tags occurring inside fenced code blocks.
 */
export function findBalancedDivs(text, predicate) {
  const fenceRanges = findCodeFenceRanges(text);
  const matches = [];
  let cursor = 0;

  while (cursor < text.length) {
    const openIdx = text.indexOf('<', cursor);
    if (openIdx === -1)
      break;
    if (isInsideRanges(openIdx, fenceRanges)) {
      cursor = openIdx + 1;
      continue;
    }
    const tag = scanHtmlTag(text, openIdx);
    if (!tag || tag.isClosing || tag.tagName.toLowerCase() !== 'div') {
      cursor = openIdx + 1;
      continue;
    }
    const attrs = parseHtmlAttributes(tag.rawAttrs);
    if (!predicate(attrs, tag)) {
      cursor = tag.end;
      continue;
    }
    if (tag.isSelfClosing) {
      matches.push({
        start: tag.start,
        end: tag.end,
        attrs,
        inner: '',
      });
      cursor = tag.end;
      continue;
    }

    // Walk nested divs to locate matching </div>
    let depth = 1;
    let scan = tag.end;
    let closeStart = -1;
    let closeEnd = -1;
    while (scan < text.length && depth > 0) {
      const nextLt = text.indexOf('<', scan);
      if (nextLt === -1)
        break;
      if (isInsideRanges(nextLt, fenceRanges)) {
        scan = nextLt + 1;
        continue;
      }
      const nextTag = scanHtmlTag(text, nextLt);
      if (!nextTag) {
        scan = nextLt + 1;
        continue;
      }
      if (nextTag.tagName.toLowerCase() === 'div') {
        if (nextTag.isClosing) {
          depth--;
          if (depth === 0) {
            closeStart = nextTag.start;
            closeEnd = nextTag.end;
            break;
          }
        }
        else if (!nextTag.isSelfClosing) {
          depth++;
        }
      }
      scan = nextTag.end;
    }

    if (depth === 0 && closeEnd !== -1) {
      matches.push({
        start: tag.start,
        end: closeEnd,
        attrs,
        inner: text.slice(tag.end, closeStart),
      });
      cursor = closeEnd;
    }
    else {
      // Unclosed div — skip past opening tag to avoid infinite loop
      cursor = tag.end;
    }
  }

  return matches;
}

export function unwrapMemoColumns(text) {
  const blocks = findBalancedDivs(text, (attrs) => 'data-memo-columns' in attrs);
  if (blocks.length === 0)
    return { text, count: 0 };

  let result = '';
  let lastIndex = 0;
  for (const block of blocks) {
    result += text.slice(lastIndex, block.start);
    const columns = findBalancedDivs(block.inner, (attrs) => 'data-memo-column' in attrs);
    let unwrapped;
    if (columns.length > 0) {
      unwrapped = columns
        .map((col) => col.inner.trim())
        .filter(Boolean)
        .join('\n\n');
    }
    else {
      unwrapped = block.inner.trim();
    }
    result += unwrapped;
    lastIndex = block.end;
  }
  result += text.slice(lastIndex);
  return { text: result, count: blocks.length };
}

function parseNumeric(value) {
  if (typeof value === 'number' && Number.isFinite(value))
    return value;
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/[%℃度]+$/, '').replace(/^\+/, '');
    if (!cleaned)
      return undefined;
    const num = Number(cleaned);
    if (Number.isFinite(num))
      return num;
  }
  return undefined;
}

function clampInt(value, min, max) {
  const rounded = Math.round(value);
  return Math.min(max, Math.max(min, rounded));
}

function mapDrinkKind(raw) {
  if (!raw || typeof raw !== 'string')
    return undefined;
  const key = raw.trim().toLowerCase();
  if (['nihonshu', 'sake', '사케', '니혼슈', '日本酒'].includes(key))
    return 'nihonshu';
  if (['whisky', 'whiskey', '위스키', 'ウイスキー'].includes(key))
    return 'whisky';
  if (['beer', '맥주', 'ビール'].includes(key))
    return 'beer';
  if (key === 'other' || key === '기타')
    return 'other';
  return 'other';
}

function mapSakeAxisValue(val) {
  const num = parseNumeric(val);
  if (num === undefined)
    return undefined;
  if (num >= 1 && num <= 8)
    return clampInt(num, 1, 8);
  if (num >= 0 && num <= 1)
    return clampInt(1 + num * 7, 1, 8);
  if (num >= -1 && num <= 1)
    return clampInt(1 + ((num + 1) / 2) * 7, 1, 8);
  if (num >= 0 && num <= 100)
    return clampInt(1 + (num / 100) * 7, 1, 8);
  return clampInt(num, 1, 8);
}

export function mapTasteChartToFrontmatter(parsed, warnings = []) {
  const fields = {};
  if (!parsed || typeof parsed !== 'object')
    return { fields, scoresTable: '' };

  const attrs = parsed.attributes && typeof parsed.attributes === 'object' ? parsed.attributes : {};
  const pick = (key) => parsed[key] ?? attrs[key];

  const drinkKind = mapDrinkKind(pick('drinkKind') ?? pick('kind'));
  if (drinkKind && DRINK_KINDS.has(drinkKind))
    fields.drinkKind = drinkKind;

  for (const strKey of ['brewery', 'brand', 'yomigana', 'brandYomigana', 'breweryYomigana']) {
    const val = pick(strKey);
    if (typeof val === 'string' && val.trim())
      fields[strKey] = val.trim();
  }

  const prefecture = pick('prefecture');
  if (typeof prefecture === 'string' && prefecture.trim()) {
    if (PREFECTURES.has(prefecture.trim()))
      fields.prefecture = prefecture.trim();
    else
      warnings.push(`Ignored invalid tasting prefecture "${prefecture}" (must be one of the 47 Japanese prefectures)`);
  }

  const tokuteiMeisho = pick('tokuteiMeisho');
  if (typeof tokuteiMeisho === 'string' && tokuteiMeisho.trim()) {
    if (TOKUTEI_MEISHO.has(tokuteiMeisho.trim()))
      fields.tokuteiMeisho = tokuteiMeisho.trim();
    else
      warnings.push(`Ignored invalid tokuteiMeisho "${tokuteiMeisho}"`);
  }

  const rawRice = pick('riceType');
  if (Array.isArray(rawRice)) {
    const list = rawRice.map((r) => String(r).trim()).filter(Boolean);
    if (list.length > 0)
      fields.riceType = list;
  }
  else if (typeof rawRice === 'string' && rawRice.trim()) {
    fields.riceType = rawRice.split(/[,/]/).map((r) => r.trim()).filter(Boolean);
  }

  const seimaiBuai = parseNumeric(pick('seimaiBuai'));
  if (seimaiBuai !== undefined && seimaiBuai >= 0 && seimaiBuai <= 100)
    fields.seimaiBuai = Math.round(seimaiBuai);

  const alcohol = parseNumeric(pick('alcohol'));
  if (alcohol !== undefined && alcohol >= 0)
    fields.alcohol = alcohol;

  const nihonshuDo = parseNumeric(pick('nihonshuDo'));
  if (nihonshuDo !== undefined)
    fields.nihonshuDo = nihonshuDo;

  const sando = parseNumeric(pick('sando'));
  if (sando !== undefined && sando >= 0)
    fields.sando = sando;

  const sakePoint = parsed.sakePoint && typeof parsed.sakePoint === 'object' ? parsed.sakePoint : {};
  const amakaraRaw = pick('amakara') ?? sakePoint.amakara ?? sakePoint.x;
  const noutanRaw = pick('noutan') ?? sakePoint.noutan ?? sakePoint.y;

  const amakara = mapSakeAxisValue(amakaraRaw);
  if (amakara !== undefined)
    fields.amakara = amakara;

  const noutan = mapSakeAxisValue(noutanRaw);
  if (noutan !== undefined)
    fields.noutan = noutan;

  // Flavor tags from flavorTags / flavors / notes (when array)
  const flavorCandidates = [];
  for (const src of [pick('flavorTags'), pick('flavors'), Array.isArray(parsed.notes) ? parsed.notes : undefined]) {
    if (Array.isArray(src)) {
      for (const item of src) {
        if (typeof item === 'string' && item.trim())
          flavorCandidates.push(item.trim());
      }
    }
    else if (typeof src === 'string' && src.trim()) {
      for (const part of src.split(',')) {
        if (part.trim())
          flavorCandidates.push(part.trim());
      }
    }
  }
  if (flavorCandidates.length > 0)
    fields.flavorTags = [...new Set(flavorCandidates)];

  // Build optional markdown table for radar/numeric scores or prose notes
  const lines = [];
  if (parsed.scores) {
    const entries = Array.isArray(parsed.scores)
      ? parsed.scores
          .filter((s) => s && typeof s === 'object' && (s.label || s.name))
          .map((s) => [String(s.label ?? s.name), s.value ?? s.score ?? ''])
      : typeof parsed.scores === 'object'
        ? Object.entries(parsed.scores)
        : [];
    if (entries.length > 0) {
      lines.push('| 항목 | 점수 |', '| --- | --- |');
      for (const [label, score] of entries) {
        lines.push(`| ${String(label).replace(/\|/g, '\\|')} | ${String(score).replace(/\|/g, '\\|')} |`);
      }
    }
  }
  if (typeof parsed.notes === 'string' && parsed.notes.trim()) {
    if (lines.length > 0)
      lines.push('');
    lines.push(parsed.notes.trim());
  }

  return { fields, scoresTable: lines.join('\n') };
}

export function extractMemoDrawings(text, { drawingsDir, dryRun, drawingsState, warnings }) {
  const blocks = findBalancedDivs(text, (attrs) => 'data-memo-drawing' in attrs);
  if (blocks.length === 0)
    return text;

  let result = '';
  let lastIndex = 0;

  for (const block of blocks) {
    result += text.slice(lastIndex, block.start);
    drawingsState.counter += 1;
    const index = drawingsState.counter;
    const filename = `drawing-${String(index).padStart(2, '0')}.excalidraw.json`;
    const outputPath = join(drawingsDir, filename);
    const rawJson = block.attrs['data-memo-drawing'] ?? '';

    let parsed = null;
    let elementCount = null;
    let serialized = rawJson;
    try {
      parsed = JSON.parse(rawJson);
      serialized = `${JSON.stringify(parsed, null, 2)}\n`;
      if (Array.isArray(parsed?.scene?.elements))
        elementCount = parsed.scene.elements.length;
      else if (Array.isArray(parsed?.elements))
        elementCount = parsed.elements.length;
    }
    catch (error) {
      warnings.push(`Drawing #${index} contained invalid JSON (${error.message}); extracted raw attribute payload.`);
    }

    if (!dryRun) {
      mkdirSync(drawingsDir, { recursive: true });
      writeFileSync(outputPath, serialized, 'utf8');
    }

    drawingsState.items.push({ index, filename, outputPath, elementCount });
    warnings.push(
      `Extracted Excalidraw drawing #${index} to ${outputPath} — replace TODO placeholder with Mermaid or exported image.`,
    );
    result += `{/* TODO(memo-drawing #${index}): Convert Excalidraw scene (${filename}) to Mermaid diagram or exported image */}`;
    lastIndex = block.end;
  }

  result += text.slice(lastIndex);
  return result;
}

export function extractMemoTasteCharts(text, { tasteState, warnings }) {
  const blocks = findBalancedDivs(text, (attrs) => 'data-memo-taste-chart' in attrs);
  if (blocks.length === 0)
    return text;

  let result = '';
  let lastIndex = 0;

  for (const block of blocks) {
    result += text.slice(lastIndex, block.start);
    tasteState.counter += 1;
    const index = tasteState.counter;
    const rawJson = block.attrs['data-memo-taste-chart'] ?? '';

    try {
      const parsed = JSON.parse(rawJson);
      const { fields, scoresTable } = mapTasteChartToFrontmatter(parsed, warnings);
      Object.assign(tasteState.mergedFields, fields);
      tasteState.items.push({ index, mappedFields: fields });
      if (scoresTable)
        result += scoresTable;
      else
        result += `{/* Imported taste chart #${index} into frontmatter */}`;
    }
    catch (error) {
      warnings.push(`Taste chart #${index} contained invalid JSON (${error.message}); removed raw block.`);
      result += `{/* TODO(memo-taste-chart #${index}): Invalid taste chart JSON could not be parsed */}`;
    }

    lastIndex = block.end;
  }

  result += text.slice(lastIndex);
  return result;
}

export function normalizeVoidTags(text) {
  let count = 0;
  let result = '';
  let cursor = 0;
  const voidNames = new Set(['br', 'hr', 'img']);

  while (cursor < text.length) {
    const lt = text.indexOf('<', cursor);
    if (lt === -1) {
      result += text.slice(cursor);
      break;
    }
    const tag = scanHtmlTag(text, lt);
    if (!tag || tag.isClosing || !voidNames.has(tag.tagName.toLowerCase())) {
      result += text.slice(cursor, lt + 1);
      cursor = lt + 1;
      continue;
    }

    const lowerName = tag.tagName.toLowerCase();
    const needsFix = !tag.isSelfClosing || tag.tagName !== lowerName;
    if (!needsFix) {
      result += text.slice(cursor, tag.end);
      cursor = tag.end;
      continue;
    }

    result += text.slice(cursor, tag.start);
    const trimmedAttrs = tag.rawAttrs.trim();
    result += trimmedAttrs ? `<${lowerName} ${trimmedAttrs} />` : `<${lowerName} />`;
    count += 1;
    cursor = tag.end;
  }

  return { text: result, count };
}

const INTERNAL_MEMO_URL_RE = /^(?:https?:\/\/[^/\s]+)?\/m\/[\w-]+(?:[?#].*)?$/;
const ATTACHMENT_URL_RE = /^(?:https?:\/\/[^/\s]+)?\/api\/attachments\/[\w-]+(?:[?#].*)?$/;

function rewriteHtmlAnchors(text, { internalLinks, attachments, warnings }) {
  let result = '';
  let cursor = 0;

  while (cursor < text.length) {
    const lt = text.indexOf('<', cursor);
    if (lt === -1) {
      result += text.slice(cursor);
      break;
    }
    const tag = scanHtmlTag(text, lt);
    if (!tag || tag.isClosing || tag.tagName.toLowerCase() !== 'a') {
      result += text.slice(cursor, lt + 1);
      cursor = lt + 1;
      continue;
    }

    const attrs = parseHtmlAttributes(tag.rawAttrs);
    const href = (attrs.href ?? '').trim();
    const isInternal = INTERNAL_MEMO_URL_RE.test(href);
    const isAttachment = ATTACHMENT_URL_RE.test(href);
    if (!isInternal && !isAttachment) {
      result += text.slice(cursor, tag.end);
      cursor = tag.end;
      continue;
    }

    // Locate closing </a>
    let closeTag = null;
    let scan = tag.end;
    while (scan < text.length) {
      const nextLt = text.indexOf('<', scan);
      if (nextLt === -1)
        break;
      const candidate = scanHtmlTag(text, nextLt);
      if (candidate && candidate.isClosing && candidate.tagName.toLowerCase() === 'a') {
        closeTag = candidate;
        break;
      }
      scan = nextLt + 1;
    }

    if (!closeTag) {
      result += text.slice(cursor, tag.end);
      cursor = tag.end;
      continue;
    }

    const innerHtml = text.slice(tag.end, closeTag.start);
    const label = innerHtml.replace(/<[^>]+>/g, '').trim();
    result += text.slice(cursor, tag.start);

    if (isInternal) {
      internalLinks.push({ label, url: href });
      warnings.push(`Stripped internal memo link "${href}" to plain text "${label}"`);
      result += label;
    }
    else {
      attachments.push({ label, url: href });
      warnings.push(`Stripped auth-gated attachment link "${href}" (label: "${label}")`);
    }
    cursor = closeTag.end;
  }

  return result;
}

export function stripInternalLinksAndAttachments(text, { internalLinks, attachments, warnings }) {
  let out = text;

  // 1. Markdown internal memo links: [label](/m/<ulid>) or [label](https://.../m/<ulid>)
  out = out.replace(
    /(?<!!)\[([^\]]+)\]\(\s*((?:https?:\/\/[^/\s)]+)?\/m\/[\w-]+(?:[?#][^)\s]*)?)\s*\)/g,
    (_, label, url) => {
      internalLinks.push({ label, url });
      warnings.push(`Stripped internal memo link "${url}" to plain text "${label}"`);
      return label;
    },
  );

  // 2. Markdown attachment links: [label](/api/attachments/<ulid>) (or image form)
  out = out.replace(
    /!?\[([^\]]*)\]\(\s*((?:https?:\/\/[^/\s)]+)?\/api\/attachments\/[\w-]+(?:[?#][^)\s]*)?)\s*\)/g,
    (_, label, url) => {
      attachments.push({ label, url });
      warnings.push(`Stripped auth-gated attachment link "${url}" (label: "${label}")`);
      return '';
    },
  );

  // 3. HTML <a> internal memo and attachment links (using quote-aware tag scanner)
  out = rewriteHtmlAnchors(out, { internalLinks, attachments, warnings });

  // 4. Bare /api/attachments/<ulid> references
  out = out.replace(
    /(?:https?:\/\/[^/\s<>"']+)?\/api\/attachments\/[\w-]+(?:[?#][^\s<>"')]*)?/g,
    (url) => {
      attachments.push({ label: '', url });
      warnings.push(`Stripped bare auth-gated attachment reference "${url}"`);
      return '';
    },
  );

  // 5. Bare /m/<ulid> references (warn if any remain)
  out = out.replace(
    /(^|[\s(])((?:https?:\/\/[^/\s<>"']+)?\/m\/[\w-]+(?:[?#][^\s<>"')]*)?)/g,
    (_match, prefix, url) => {
      internalLinks.push({ label: '', url });
      warnings.push(`Removed bare internal memo link "${url}"`);
      return prefix;
    },
  );

  return out;
}

function isLocalAssetRef(src) {
  if (!src)
    return false;
  const cleaned = src.trim();
  return /^(?:\.\/)?assets\/.+/.test(cleaned);
}

function normalizeAssetRelPath(src) {
  return src.trim().replace(/^\.\//, '');
}

function isSafeRelativePath(rel) {
  const parts = rel.replace(/\\/g, '/').split('/');
  return parts.every((p) => p && p !== '.' && p !== '..');
}

export function resolveLocalAssetPath(rawRef, { assetsDir, inputDir }) {
  const rel = normalizeAssetRelPath(rawRef);
  if (!isSafeRelativePath(rel))
    return null;

  const stripped = rel.replace(/^assets\//, '');
  const candidates = [];
  if (assetsDir) {
    candidates.push(join(assetsDir, stripped));
    candidates.push(join(assetsDir, rel));
    candidates.push(join(assetsDir, basename(stripped)));
  }
  if (inputDir) {
    candidates.push(join(inputDir, rel));
    candidates.push(join(inputDir, stripped));
  }

  for (const candidate of candidates) {
    if (existsSync(candidate))
      return resolve(candidate);
  }
  return null;
}

export function resolveThumbnailPath(thumbnailOption, { assetsDir, inputDir }) {
  if (!thumbnailOption)
    return null;
  if (existsSync(thumbnailOption))
    return resolve(thumbnailOption);

  const rel = thumbnailOption.trim().replace(/^\.\//, '');
  if (!isSafeRelativePath(rel))
    return null;

  const stripped = rel.replace(/^assets\//, '');
  const candidates = [];
  if (assetsDir) {
    candidates.push(join(assetsDir, stripped));
    candidates.push(join(assetsDir, rel));
    candidates.push(join(assetsDir, 'assets', stripped));
    candidates.push(join(assetsDir, basename(stripped)));
  }
  if (inputDir) {
    candidates.push(join(inputDir, rel));
    candidates.push(join(inputDir, 'assets', stripped));
  }

  for (const candidate of candidates) {
    if (existsSync(candidate))
      return resolve(candidate);
  }
  return null;
}

function formatImageLoaderTag({ src, alt, width, height }) {
  const safeAlt = alt ?? '';
  const altAttr = /["\r\n{}]/.test(safeAlt)
    ? `alt={${JSON.stringify(safeAlt)}}`
    : `alt="${safeAlt}"`;
  return `<ImageLoader src="${src}" ${altAttr} width={${width}} height={${height}} />`;
}

function findNextImageOccurrence(text, fromIndex) {
  // Find earliest Markdown image ![alt](...) or HTML <img ...> starting at or after fromIndex
  const mdRegex = /!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
  mdRegex.lastIndex = fromIndex;
  const mdMatch = mdRegex.exec(text);

  let htmlMatch = null;
  let scan = fromIndex;
  while (scan < text.length) {
    const lt = text.indexOf('<', scan);
    if (lt === -1)
      break;
    if (mdMatch && lt > mdMatch.index)
      break;
    const tag = scanHtmlTag(text, lt);
    if (tag && !tag.isClosing && tag.tagName.toLowerCase() === 'img') {
      htmlMatch = tag;
      break;
    }
    scan = lt + 1;
  }

  if (mdMatch && (!htmlMatch || mdMatch.index < htmlMatch.start)) {
    return {
      kind: 'markdown',
      start: mdMatch.index,
      end: mdMatch.index + mdMatch[0].length,
      alt: mdMatch[1],
      src: mdMatch[2] ?? mdMatch[3],
      raw: mdMatch[0],
    };
  }
  if (htmlMatch) {
    const attrs = parseHtmlAttributes(htmlMatch.rawAttrs);
    return {
      kind: 'html',
      start: htmlMatch.start,
      end: htmlMatch.end,
      alt: attrs.alt ?? '',
      src: attrs.src ?? '',
      raw: text.slice(htmlMatch.start, htmlMatch.end),
    };
  }
  return null;
}

async function convertImageToWebp(sourcePath) {
  const { data, info } = await sharp(sourcePath)
    .rotate()
    .resize({ width: MAX_IMAGE_WIDTH, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, bytes: data.length };
}

async function convertThumbnailToWebp(sourcePath) {
  const { data, info } = await sharp(sourcePath)
    .rotate()
    .resize(THUMB_SIZE, THUMB_SIZE, { fit: 'cover', position: 'centre' })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, bytes: data.length };
}

async function rewriteLocalImages(text, ctx) {
  let result = '';
  let cursor = 0;

  while (cursor < text.length) {
    const occ = findNextImageOccurrence(text, cursor);
    if (!occ) {
      result += text.slice(cursor);
      break;
    }

    if (!isLocalAssetRef(occ.src)) {
      result += text.slice(cursor, occ.end);
      cursor = occ.end;
      continue;
    }

    result += text.slice(cursor, occ.start);
    const sourcePath = resolveLocalAssetPath(occ.src, {
      assetsDir: ctx.assetsDir,
      inputDir: ctx.inputDir,
    });

    if (!sourcePath) {
      ctx.missingAssets.push(occ.src);
      ctx.warnings.push(`Referenced local image not found: ${occ.src}`);
      result += occ.raw;
      cursor = occ.end;
      continue;
    }

    let entry = ctx.imageBySourcePath.get(sourcePath);
    if (!entry) {
      ctx.imageCounter += 1;
      const filename = `${String(ctx.imageCounter).padStart(2, '0')}.webp`;
      const outputPath = join(ctx.publicImagesDir, filename);
      const publicUrl = `/images/blog/${ctx.slug}/${filename}`;
      const converted = await convertImageToWebp(sourcePath);

      if (!ctx.dryRun) {
        mkdirSync(ctx.publicImagesDir, { recursive: true });
        writeFileSync(outputPath, converted.data);
      }

      entry = {
        sourceRef: normalizeAssetRelPath(occ.src),
        sourcePath,
        publicUrl,
        outputPath,
        width: converted.width,
        height: converted.height,
        bytes: converted.bytes,
      };
      ctx.imageBySourcePath.set(sourcePath, entry);
      ctx.images.push(entry);
    }

    ctx.imageLoaderUsed = true;
    result += formatImageLoaderTag({
      src: entry.publicUrl,
      alt: occ.alt,
      width: entry.width,
      height: entry.height,
    });
    cursor = occ.end;
  }

  return result;
}

function extractLeadingH1(body) {
  const match = body.match(/^\s*#[ \t]+(\S[^\n]*)(?:\n+|$)/);
  if (!match)
    return { heading: undefined, rest: body };
  return {
    heading: match[1].trim(),
    rest: body.slice(match[0].length),
  };
}

function parseTagsOption(rawTags, frontmatterTags) {
  let list = [];
  if (typeof rawTags === 'string') {
    list = rawTags.split(',').map((t) => t.trim()).filter(Boolean);
  }
  else if (Array.isArray(rawTags)) {
    list = rawTags.map((t) => String(t).trim()).filter(Boolean);
  }
  else if (Array.isArray(frontmatterTags)) {
    list = frontmatterTags.map((t) => String(t).trim()).filter(Boolean);
  }
  else if (typeof frontmatterTags === 'string' && frontmatterTags.trim()) {
    list = frontmatterTags.split(',').map((t) => t.trim()).filter(Boolean);
  }
  return [...new Set(list)];
}

function copyValidOptionalMemoFields(sourceData, target, warnings) {
  // Music fields
  for (const key of ['artist', 'album']) {
    if (typeof sourceData[key] === 'string' && sourceData[key].trim())
      target[key] = sourceData[key].trim();
  }
  if (typeof sourceData.releaseYear === 'number' && Number.isFinite(sourceData.releaseYear))
    target.releaseYear = sourceData.releaseYear;
  for (const urlKey of ['appleMusicUrl', 'youtubeMusicUrl']) {
    if (typeof sourceData[urlKey] === 'string' && /^https?:\/\//.test(sourceData[urlKey].trim()))
      target[urlKey] = sourceData[urlKey].trim();
  }
  if (typeof sourceData.lyricsType === 'string' && LYRICS_TYPES.has(sourceData.lyricsType))
    target.lyricsType = sourceData.lyricsType;

  // Tasting fields that might already exist in memo frontmatter
  const { fields } = mapTasteChartToFrontmatter(sourceData, warnings);
  Object.assign(target, fields);
}

export function buildFrontmatter(options) {
  const {
    memoFrontmatter,
    cliTitle,
    leadingH1,
    slug,
    category,
    cliCreated,
    cliTags,
    cliDescription,
    thumbnailUrl,
    tasteFields,
    warnings,
    now,
  } = options;

  const frontmatter = {};

  // Title: CLI > memo frontmatter > leading H1 > slug basename
  const title = (typeof cliTitle === 'string' && cliTitle.trim())
    || (typeof memoFrontmatter.title === 'string' && memoFrontmatter.title.trim())
    || leadingH1
    || basename(slug);
  frontmatter.title = title;

  frontmatter.category = category;

  // Created: CLI > memo date > memo created > today KST
  const created = normalizeDateString(cliCreated)
    ?? normalizeDateString(memoFrontmatter.date)
    ?? normalizeDateString(memoFrontmatter.created)
    ?? formatKstDate(now);
  if (cliCreated && !normalizeDateString(cliCreated))
    throw new Error(`Invalid --created date "${cliCreated}". Expected YYYY-MM-DD.`);
  frontmatter.created = created;

  const tags = parseTagsOption(cliTags, memoFrontmatter.tags);
  if (tags.length > 0)
    frontmatter.tags = tags;

  const description = (typeof cliDescription === 'string' && cliDescription.trim())
    || (typeof memoFrontmatter.description === 'string' && memoFrontmatter.description.trim())
    || undefined;
  if (description)
    frontmatter.description = description;

  if (thumbnailUrl) {
    frontmatter.thumbnail = thumbnailUrl;
  }
  else if (
    typeof memoFrontmatter.thumbnail === 'string'
    && /^(?:\/images\/|\/files\/|https?:\/\/)/.test(memoFrontmatter.thumbnail.trim())
  ) {
    frontmatter.thumbnail = memoFrontmatter.thumbnail.trim();
  }

  copyValidOptionalMemoFields(memoFrontmatter, frontmatter, warnings);
  Object.assign(frontmatter, tasteFields);

  return frontmatter;
}

export async function importMemo(options) {
  const slug = normalizeSlug(options.slug);
  const inputPath = resolve(options.input);
  if (!existsSync(inputPath))
    throw new Error(`Input file not found: ${inputPath}`);

  const rawSource = readFileSync(inputPath, 'utf8');
  const { data: memoFrontmatter, body: initialBody } = parseFrontmatter(rawSource);

  const category = normalizeCategory(options.category ?? memoFrontmatter.category);
  if (!category)
    throw new Error(`Missing required option: --category (${ALLOWED_CATEGORIES.join('|')})`);

  const blogRoot = resolve(options.blogRoot ?? DEFAULT_BLOG_ROOT);
  const inputDir = dirname(inputPath);
  const assetsDir = options.assetsDir ? resolve(options.assetsDir) : undefined;
  const drawingsDir = resolve(options.drawingsDir ?? join(inputDir, 'drawings'));
  const dryRun = Boolean(options.dryRun);
  const imageBudgetBytes = options.imageBudgetBytes ?? DEFAULT_IMAGE_BUDGET_BYTES;

  const publicImagesDir = join(blogRoot, 'public', 'images', 'blog', ...slug.split('/'));
  const outputPath = join(blogRoot, 'src', 'content', 'blog', `${slug}.mdx`);

  const warnings = [];
  const drawingsState = { counter: 0, items: [] };
  const tasteState = { counter: 0, items: [], mergedFields: {} };
  const internalLinks = [];
  const attachments = [];
  const missingAssets = [];
  let columnsUnwrapped = 0;
  let voidTagsNormalized = 0;

  const imageCtx = {
    slug,
    assetsDir,
    inputDir,
    publicImagesDir,
    dryRun,
    imageCounter: 0,
    imageBySourcePath: new Map(),
    images: [],
    missingAssets,
    warnings,
    imageLoaderUsed: false,
  };

  // Detect leading H1 only if title isn't explicitly supplied and memo frontmatter lacks title
  const { heading: leadingH1, rest: bodyWithoutH1 } = extractLeadingH1(initialBody);
  const usedH1AsTitle = !options.title && !memoFrontmatter.title && Boolean(leadingH1);
  const workingBody = usedH1AsTitle ? bodyWithoutH1 : initialBody;

  // Unwrap data-memo-columns before splitting code fences so columns containing code blocks unwrap intact
  const colResult = unwrapMemoColumns(workingBody);
  columnsUnwrapped += colResult.count;

  const segments = splitByCodeFences(colResult.text);

  for (const seg of segments) {
    if (seg.type !== 'text')
      continue;

    let text = seg.content;

    // 1. Mask inline code spans before inline/HTML transforms
    const { masked, restore } = maskInlineCode(text);
    text = masked;

    // 2. Extract Excalidraw drawings
    text = extractMemoDrawings(text, { drawingsDir, dryRun, drawingsState, warnings });

    // 3. Extract taste charts
    text = extractMemoTasteCharts(text, { tasteState, warnings });

    // 4. Rewrite local images (Markdown & HTML) + convert via sharp
    text = await rewriteLocalImages(text, imageCtx);

    // 5. Strip internal memo links & auth-gated attachments
    text = stripInternalLinksAndAttachments(text, { internalLinks, attachments, warnings });

    // 6. Normalize JSX-unsafe HTML void tags (<br>, <hr>, <img>)
    const voidResult = normalizeVoidTags(text);
    text = voidResult.text;
    voidTagsNormalized += voidResult.count;

    // Restore inline code spans
    seg.content = restore(text);
  }

  let transformedBody = joinSegments(segments).trim();

  // Inject ImageLoader import when used
  const imageLoaderInjected = imageCtx.imageLoaderUsed && !transformedBody.includes(IMAGE_LOADER_IMPORT);
  if (imageLoaderInjected)
    transformedBody = `${IMAGE_LOADER_IMPORT}\n\n${transformedBody}`;

  // Thumbnail generation (--thumbnail or --auto-thumb)
  let thumbnailReport = null;
  let thumbSourcePath = null;
  if (options.thumbnail) {
    thumbSourcePath = resolveThumbnailPath(options.thumbnail, { assetsDir, inputDir });
    if (!thumbSourcePath)
      throw new Error(`Thumbnail file not found: ${options.thumbnail}`);
  }
  else if (options.autoThumb && imageCtx.images.length > 0) {
    thumbSourcePath = imageCtx.images[0].sourcePath;
  }

  if (thumbSourcePath) {
    const thumbOutputPath = join(publicImagesDir, 'thumb.webp');
    const thumbPublicUrl = `/images/blog/${slug}/thumb.webp`;
    const thumbConverted = await convertThumbnailToWebp(thumbSourcePath);
    if (!dryRun) {
      mkdirSync(publicImagesDir, { recursive: true });
      writeFileSync(thumbOutputPath, thumbConverted.data);
    }
    thumbnailReport = {
      sourcePath: thumbSourcePath,
      publicUrl: thumbPublicUrl,
      outputPath: thumbOutputPath,
      width: thumbConverted.width,
      height: thumbConverted.height,
      bytes: thumbConverted.bytes,
    };
  }

  const totalImageBytes = imageCtx.images.reduce((sum, img) => sum + img.bytes, 0)
    + (thumbnailReport ? thumbnailReport.bytes : 0);
  const overImageBudget = totalImageBytes > imageBudgetBytes;
  if (overImageBudget) {
    const totalMb = (totalImageBytes / (1024 * 1024)).toFixed(2);
    const budgetMb = (imageBudgetBytes / (1024 * 1024)).toFixed(2);
    warnings.push(
      `Total generated image size (${totalMb} MB) exceeds the ${budgetMb} MB budget for git-tracked images; consider reducing image count or hosting bulk photos under /files/.`,
    );
  }

  if (tasteState.items.length > 0 && category !== 'Tasting') {
    warnings.push(
      `Taste chart detected and Tasting frontmatter fields populated, but category is "${category}" instead of "Tasting".`,
    );
  }

  const frontmatter = buildFrontmatter({
    memoFrontmatter,
    cliTitle: options.title,
    leadingH1,
    slug,
    category,
    cliCreated: options.created,
    cliTags: options.tags,
    cliDescription: options.description,
    thumbnailUrl: thumbnailReport?.publicUrl,
    tasteFields: tasteState.mergedFields,
    warnings,
    now: options.now,
  });

  const yamlText = dump(frontmatter, {
    lineWidth: -1,
    noRefs: true,
    quotingType: '\'',
  }).trimEnd();
  const mdxContent = `---\n${yamlText}\n---\n\n${transformedBody}\n`;

  if (!dryRun) {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, mdxContent, 'utf8');
  }

  return {
    dryRun,
    slug,
    outputPath,
    frontmatter,
    mdxContent,
    images: imageCtx.images,
    thumbnail: thumbnailReport,
    missingAssets,
    totalImageBytes,
    imageBudgetBytes,
    overImageBudget,
    constructs: {
      drawings: drawingsState.items,
      tasteCharts: tasteState.items,
      columnsUnwrapped,
      internalLinks,
      attachments,
      voidTagsNormalized,
      imageLoaderInjected,
    },
    warnings,
  };
}

function printHelp() {
  const usage = `Usage: node blog/scripts/import-memo.mjs [options]

Options:
  --slug <dir/slug>        Target blog slug (required, e.g. web/my-post)
  --category <Category>    Blog category: ${ALLOWED_CATEGORIES.join('|')}
  --input <path>           Path to raw memo Markdown file (required)
  --assets-dir <dir>       Directory containing downloaded memo image files
  --title <str>            Post title (fallback: frontmatter title / H1 / slug)
  --created <YYYY-MM-DD>   Created date (fallback: frontmatter date/created / today KST)
  --tags <a,b,c>           Comma-separated tags (fallback: frontmatter tags)
  --description <str>      SEO description (fallback: frontmatter description)
  --thumbnail <file>       Thumbnail image filename or path (512x512 cover WebP)
  --auto-thumb             Generate thumb.webp from the first referenced image
  --drawings-dir <dir>     Output directory for extracted Excalidraw JSON files
  --blog-root <dir>        Override blog root directory (default: blog/)
  --dry-run                Preview conversion and report JSON without writing files
  -h, --help               Show this help message
`;
  process.stderr.write(usage);
}

export function parseCliArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    options: {
      'slug': { type: 'string' },
      'category': { type: 'string' },
      'input': { type: 'string' },
      'assets-dir': { type: 'string' },
      'title': { type: 'string' },
      'created': { type: 'string' },
      'tags': { type: 'string' },
      'description': { type: 'string' },
      'thumbnail': { type: 'string' },
      'auto-thumb': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      'drawings-dir': { type: 'string' },
      'blog-root': { type: 'string' },
      'image-budget-bytes': { type: 'string' },
      'help': { type: 'boolean', short: 'h', default: false },
    },
  });

  return {
    slug: values.slug,
    category: values.category,
    input: values.input,
    assetsDir: values['assets-dir'],
    title: values.title,
    created: values.created,
    tags: values.tags,
    description: values.description,
    thumbnail: values.thumbnail,
    autoThumb: values['auto-thumb'],
    dryRun: values['dry-run'],
    drawingsDir: values['drawings-dir'],
    blogRoot: values['blog-root'],
    imageBudgetBytes: values['image-budget-bytes'] ? Number(values['image-budget-bytes']) : undefined,
    help: values.help,
  };
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }
  if (!args.input)
    throw new Error('Missing required option: --input');
  if (!args.slug)
    throw new Error('Missing required option: --slug');

  const result = await importMemo(args);

  for (const warning of result.warnings)
    process.stderr.write(`[warn] ${warning}\n`);

  // Omit full mdxContent from stdout summary report to keep output concise and machine-readable
  const { mdxContent: _mdxContent, ...report } = result;
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

const isDirectExecution = process.argv[1]
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main().catch((error) => {
    process.stderr.write(`[error] ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
