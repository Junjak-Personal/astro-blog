/**
 * Fallback for server-rendered images, set up with data attributes instead of
 * inline onerror (Cloudflare injects Rocket Loader next to inline handlers).
 *   data-full            tried first, when a downscaled variant is shown
 *   data-image-fallback  tried last
 */
const SELECTOR = 'img[data-image-fallback]';

function isBroken(img: HTMLImageElement) {
  return img.complete && img.naturalWidth === 0;
}

function showFallback(img: HTMLImageElement) {
  // A new source may already be loading.
  if (!isBroken(img))
    return;
  if (img.dataset.full) {
    img.srcset = '';
    img.src = img.dataset.full;
    img.dataset.full = '';
  }
  else if (img.dataset.imageFallback) {
    img.src = img.dataset.imageFallback;
    delete img.dataset.imageFallback;
  }
}

export function initImageFallback() {
  // error does not bubble, so listen in the capture phase. The document stays the
  // same across ClientRouter navigation, so this also covers later pages.
  document.addEventListener('error', (e) => {
    if (e.target instanceof HTMLImageElement && e.target.matches(SELECTOR))
      showFallback(e.target);
  }, true);

  // Images that failed before this script ran. decode() confirms the failure,
  // because an SVG without a size can also report a width of 0.
  document.querySelectorAll<HTMLImageElement>(SELECTOR).forEach((img) => {
    if (isBroken(img))
      img.decode().catch(() => showFallback(img));
  });
}
