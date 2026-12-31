/** TokyoVending.tsx가 그린 요소를 data-part 이름으로 찾는다 */
export function collectParts(stage: HTMLElement) {
  function part<T extends HTMLElement>(name: string, type: new () => T): T {
    const element = stage.querySelector(`[data-part="${name}"]`);
    if (!(element instanceof type))
      throw new TypeError(`Missing part: ${name}`);
    return element;
  }
  return {
    scene: part('scene', HTMLCanvasElement),
    machine: part('machine', HTMLElement),
    tower: part('tower', HTMLButtonElement),
    cat: part('cat', HTMLButtonElement),
    door: part('door', HTMLButtonElement),
    note: part('note', HTMLButtonElement),
    canButtons: Array.from(stage.querySelectorAll<HTMLButtonElement>('[data-can]')),
    led: part('led', HTMLElement),
    coin: part('coin', HTMLButtonElement),
    coinCanvas: part('coin-canvas', HTMLCanvasElement),
    book: part('book', HTMLButtonElement),
    bookCanvas: part('book-canvas', HTMLCanvasElement),
    count: part('count', HTMLElement),
    sound: part('sound', HTMLButtonElement),
    soundCanvas: part('sound-canvas', HTMLCanvasElement),
    viewer: part('viewer', HTMLDialogElement),
    viewerCanvas: part('viewer-canvas', HTMLCanvasElement),
    viewerTag: part('viewer-tag', HTMLElement),
    viewerName: part('viewer-name', HTMLElement),
    viewerReading: part('viewer-reading', HTMLElement),
    viewerDescription: part('viewer-description', HTMLElement),
    viewerBack: part('viewer-back', HTMLElement),
    viewerTaste: part('viewer-taste', HTMLElement),
    openCan: part('open-can', HTMLButtonElement),
    keepCan: part('keep-can', HTMLButtonElement),
    catalog: part('catalog', HTMLDialogElement),
    catalogClose: part('catalog-close', HTMLButtonElement),
    shelf: part('shelf', HTMLElement),
  };
}
export type MachineParts = ReturnType<typeof collectParts>;
