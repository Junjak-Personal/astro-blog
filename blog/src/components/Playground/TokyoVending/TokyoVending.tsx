import type { LabLocale } from './types';
import type { VendingMachine } from './vendingMachine';
import { useEffect, useId, useRef } from 'react';
import { useLabVisibility } from '../WfcLab/hooks';
import { CANS, DISPLAY_ORDER } from './cans';
import { LAB_COPY } from './i18n';
import { createVendingMachine } from './vendingMachine';
import './tokyo-vending.css';

type Props = {
  locale?: LabLocale;
};

/** 틀만 React가 그린다. 그림과 상태는 vendingMachine.ts가 data-part 요소를 찾아 바꾼다. */
export function TokyoVending({ locale = 'ko' }: Props) {
  const id = useId();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const machineRef = useRef<VendingMachine | null>(null);
  const visible = useLabVisibility(stageRef);

  useEffect(() => {
    if (!stageRef.current)
      return;
    const machine = createVendingMachine(stageRef.current);
    machineRef.current = machine;
    return () => {
      machineRef.current = null;
      machine.destroy();
    };
  }, []);

  useEffect(() => {
    machineRef.current?.setActive(visible);
  }, [visible]);

  return (
    <section aria-label={LAB_COPY[locale].region} data-testid="tokyo-vending">
      <div ref={stageRef} className="tokyo-vending" lang="ja" data-testid="tokyo-vending-stage">
        <canvas data-part="scene" className="tv-scene" aria-hidden="true" data-testid="tokyo-vending-scene" />
        <button type="button" data-part="tower" className="tv-tower" aria-label="遠くに見える東京タワー" data-testid="tokyo-vending-tower" />
        <div data-part="machine" className="tv-machine" role="group" aria-label="東京深夜自販機">
          <button type="button" data-part="cat" className="tv-cat" aria-label="傘の下の猫をなでる" data-testid="tokyo-vending-cat" />
          <div className="tv-window" data-testid="tokyo-vending-window">
            {DISPLAY_ORDER.map((canId, slot) => (
              <button
                key={canId}
                type="button"
                data-can={canId}
                aria-label={`${CANS[canId].name}${CANS[canId].hot ? '、あたたかい' : '、つめたい'}、100円`}
                data-testid={`tokyo-vending-can-${slot}`}
              />
            ))}
          </div>
          <button type="button" data-part="door" className="tv-door" aria-label="取り出し口、空" data-testid="tokyo-vending-door" />
          <button type="button" data-part="note" className="tv-note" aria-label="ステッカー：ノック厳禁" data-testid="tokyo-vending-note" />
        </div>
        <div data-part="led" className="tv-sr" role="status" aria-live="polite" data-testid="tokyo-vending-led" />
        <div className="tv-hud">
          <button type="button" data-part="coin" aria-label="100円を入れる" data-testid="tokyo-vending-coin">
            <canvas data-part="coin-canvas" width={68} height={40} />
          </button>
          <button type="button" data-part="book" data-testid="tokyo-vending-book">
            <span className="tv-sr">
              {'集めた缶 '}
              <span data-part="count" data-testid="tokyo-vending-count">0/15</span>
            </span>
            <canvas data-part="book-canvas" width={56} height={40} />
          </button>
        </div>
        <button type="button" data-part="sound" className="tv-button tv-sound" aria-pressed="true" aria-label="音" data-testid="tokyo-vending-sound">
          <canvas data-part="sound-canvas" width={11} height={8} />
        </button>

        <dialog data-part="viewer" className="tv-viewer" aria-labelledby={`${id}-can`} data-testid="tokyo-vending-viewer">
          <div className="tv-viewer-grid">
            <canvas
              data-part="viewer-canvas"
              className="tv-viewer-canvas"
              width={160}
              height={220}
              role="img"
              aria-label="ドラッグで回せる缶"
              data-testid="tokyo-vending-viewer-canvas"
            />
            <div className="tv-viewer-text">
              <span data-part="viewer-tag" className="tv-tag" />
              <h2 data-part="viewer-name" id={`${id}-can`} data-testid="tokyo-vending-viewer-name" />
              <p data-part="viewer-reading" className="tv-reading" />
              <p data-part="viewer-description" />
              <p data-part="viewer-back" className="tv-back" hidden data-testid="tokyo-vending-viewer-back" />
              <p data-part="viewer-taste" className="tv-taste" hidden data-testid="tokyo-vending-viewer-taste" />
              <div className="tv-actions">
                <button type="button" data-part="open-can" className="tv-button tv-button-primary" data-testid="tokyo-vending-viewer-open">開ける</button>
                <button type="button" data-part="keep-can" className="tv-button" data-testid="tokyo-vending-viewer-keep">図鑑に入れる</button>
              </div>
            </div>
          </div>
        </dialog>

        <dialog data-part="catalog" className="tv-catalog" aria-labelledby={`${id}-catalog`} data-testid="tokyo-vending-catalog">
          <header>
            <h2 id={`${id}-catalog`}>集めた缶</h2>
            <button type="button" data-part="catalog-close" className="tv-button" data-testid="tokyo-vending-catalog-close">閉じる</button>
          </header>
          <div data-part="shelf" className="tv-shelf" />
        </dialog>
      </div>
    </section>
  );
}

export default TokyoVending;
