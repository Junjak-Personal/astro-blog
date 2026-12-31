import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { optOutOfRocketLoader } from './rocketLoaderOptOut.mjs';

test('marks inline, module and external scripts before src', () => {
  assert.equal(
    optOutOfRocketLoader('<head><script>a()</script><script type="module" src="/a.js"></script></head>'),
    '<head><script data-cfasync="false">a()</script><script data-cfasync="false" type="module" src="/a.js"></script></head>',
  );
});

test('marks scripts inside templates', () => {
  assert.equal(
    optOutOfRocketLoader('<template><script>a()</script></template>'),
    '<template><script data-cfasync="false">a()</script></template>',
  );
});

test('leaves code samples, strings, attributes and comments unchanged', () => {
  const html = '<pre>&lt;script src="a.js"&gt;</pre><p title="<script>">x</p><!-- <script></script> --><textarea><script></textarea>';
  assert.equal(optOutOfRocketLoader(html), html);
  assert.equal(
    optOutOfRocketLoader('<script>const s = "<script src=a>";</script>'),
    '<script data-cfasync="false">const s = "<script src=a>";</script>',
  );
});

test('does not mark a script twice', () => {
  const once = optOutOfRocketLoader('<script>a()</script>');
  assert.equal(optOutOfRocketLoader(once), once);
});
