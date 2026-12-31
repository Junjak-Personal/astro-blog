import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';

/**
 * Cloudflare Rocket Loader rewrites every `<script type>` it finds in the HTML
 * and runs the scripts itself. It only does that for the page the browser
 * opened, so scripts in a page fetched by ClientRouter never run. Marking the
 * tags with `data-cfasync="false"` makes Rocket Loader leave them alone.
 * https://developers.cloudflare.com/speed/optimization/content/rocket-loader/ignore-javascripts/
 */
const ATTRIBUTE = 'data-cfasync';
const OPEN_TAG = '<script';

function collectScripts(node, scripts = []) {
  if (node.nodeName === 'script')
    scripts.push(node);
  if (node.content)
    collectScripts(node.content, scripts);
  for (const child of node.childNodes ?? [])
    collectScripts(child, scripts);
  return scripts;
}

function findRewritable(html) {
  return collectScripts(parse(html, { sourceCodeLocationInfo: true }))
    .filter((script) => !script.attrs.some(({ name, value }) => name === ATTRIBUTE && value === 'false'));
}

/** The attribute goes first because Cloudflare requires it before `src`. */
export function optOutOfRocketLoader(html) {
  const offsets = findRewritable(html)
    .map((script) => script.sourceCodeLocation.startTag.startOffset + OPEN_TAG.length)
    .sort((a, b) => a - b);

  let result = '';
  let last = 0;
  for (const offset of offsets) {
    result += `${html.slice(last, offset)} ${ATTRIBUTE}="false"`;
    last = offset;
  }
  return result + html.slice(last);
}

export default function rocketLoaderOptOut() {
  return {
    name: 'rocket-loader-opt-out',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const files = (await readdir(root, { recursive: true })).filter((file) => file.endsWith('.html'));
        for (const file of files) {
          const filePath = path.join(root, file);
          const html = optOutOfRocketLoader(await readFile(filePath, 'utf8'));
          if (findRewritable(html).length > 0)
            throw new Error(`${file} still has a script without ${ATTRIBUTE}="false"`);
          await writeFile(filePath, html);
        }
        logger.info(`Marked the scripts in ${files.length} HTML files`);
      },
    },
  };
}
