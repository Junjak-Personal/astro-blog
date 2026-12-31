import { expect, it } from 'vitest';
import { moveClickHandlersToData, parsePlayerAction } from './playerActions';

it('reads every kind of statement the player writes', () => {
  expect(parsePlayerAction('document.querySelector(\'#p #menu\').style.display = \'none\'; document.querySelector(\'#p video\').playbackRate = \'0.5\'')).toEqual([
    { kind: 'display', selector: '#p #menu', value: 'none' },
    { kind: 'rate', selector: '#p video', value: 0.5 },
  ]);
  expect(parsePlayerAction('document.querySelector("#p video").requestPictureInPicture()')).toEqual([
    { kind: 'pip', selector: '#p video' },
  ]);
});

it('rejects a statement it does not know', () => {
  expect(() => parsePlayerAction('alert(1)')).toThrow('Unknown video player action');
});

it('changes only the onclick attributes', () => {
  const html = '<div><button id="a" onclick="document.querySelector(&quot;#p video&quot;).requestPictureInPicture()">x</button><script>const s = \'<b onclick="x">\';</script></div>';
  const result = moveClickHandlersToData(html);
  expect(result).toContain('<button id="a" data-player-action="[{&quot;kind&quot;:&quot;pip&quot;,&quot;selector&quot;:&quot;#p video&quot;}]">x</button>');
  expect(result).toContain('<script>const s = \'<b onclick="x">\';</script>');
});
