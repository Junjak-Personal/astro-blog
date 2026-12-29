let lastAnnouncement = '';

/**
 * Ensures repeated identical status messages remain announced by VoiceOver
 * by toggling a trailing non-breaking space.
 */
export function makeDistinctAnnouncement(message: string): string {
  const next = message === lastAnnouncement ? `${message}\u00A0` : message;
  lastAnnouncement = next;
  return next;
}

function legacyCopyText(text: string): boolean {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  }
  finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text)
    return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return legacyCopyText(text);
  }
  catch {
    try {
      return legacyCopyText(text);
    }
    catch {
      return false;
    }
  }
}
