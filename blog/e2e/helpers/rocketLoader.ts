import type { Page } from '@playwright/test';

const FAKE_ID = 'abc123';
const SCRIPT_PATH = '/cdn-cgi/scripts/7d0fa10a/cloudflare-static/rocket-loader.min.js';

/** 운영 사이트가 받는 실제 Rocket Loader 스크립트. 받을 수 없으면 null 을 돌려준다. */
export async function fetchRocketLoader() {
  const response = await fetch(`https://www.jun-devlog.win${SCRIPT_PATH}`).catch(() => null);
  return response?.ok ? response.text() : null;
}

/**
 * Cloudflare Rocket Loader 가 HTML 을 바꾸는 방식을 흉내 낸다.
 * data-cfasync="false" 가 없는 자바스크립트의 type 을 바꾸고, 처음 연 페이지에서만 직접 실행한다.
 * ClientRouter 가 가져온 페이지의 스크립트는 아무도 실행해 주지 않는다.
 * realScript 를 주면 Cloudflare 처럼 인라인 이벤트 속성이 있는 태그 바로 앞마다 그 스크립트를 넣는다.
 */
export async function emulateRocketLoader(page: Page, realScript?: string) {
  if (realScript)
    await page.route(`**${SCRIPT_PATH}`, (route) => route.fulfill({ contentType: 'text/javascript', body: realScript }));

  await page.route('**/*', async (route) => {
    const request = route.request();
    const isPage = request.resourceType() === 'document'
      || (request.resourceType() === 'fetch' && !/\.\w+$/.test(new URL(request.url()).pathname));
    if (!isPage || new URL(request.url()).hostname !== 'localhost')
      return route.fallback();

    const response = await route.fetch();
    if (!response.headers()['content-type']?.includes('text/html'))
      return route.fulfill({ response });
    let html = (await response.text()).replace(/<script\b([^>]*)>/g, (tag, attributes: string) => {
      if (attributes.includes('data-cfasync="false"'))
        return tag;
      const type = attributes.match(/\btype="([^"]*)"/)?.[1] ?? 'text/javascript';
      if (type !== 'module' && type !== 'text/javascript')
        return tag;
      return `<script${attributes.replace(/\s*\btype="[^"]*"/, '')} type="${FAKE_ID}-${type}">`;
    });
    if (realScript) {
      html = html.replace(/<(?!script\b)[a-z]+\b[^>]*\son[a-z]+="[^>]*>/g, (tag) =>
        `<script src="${SCRIPT_PATH}" data-cf-settings="${FAKE_ID}-|49"></script>${tag}`);
    }
    await route.fulfill({ response, body: html });
  });

  await page.addInitScript((id) => {
    document.addEventListener('DOMContentLoaded', async () => {
      for (const blocked of document.querySelectorAll<HTMLScriptElement>(`script[type^="${id}-"]`)) {
        const script = document.createElement('script');
        for (const { name, value } of blocked.attributes)
          script.setAttribute(name, name === 'type' ? value.slice(id.length + 1) : value);
        script.textContent = blocked.textContent;
        const done = script.src ? new Promise((resolve) => script.addEventListener('load', resolve)) : null;
        script.addEventListener('error', () => script.dispatchEvent(new Event('load')));
        blocked.replaceWith(script);
        await done;
      }
    });
  }, FAKE_ID);
}
