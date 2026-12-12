/**
 * The shared markdown renderer is the contract between the desk, the console
 * and this widget, so its output is pinned here: `node --test smoke/`.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

globalThis.window = {};
createRequire(import.meta.url)("../public/markdown.js");
const { toHTML } = globalThis.window.AgniMarkdown;

test("emphasis follows CommonMark, not a chat-only dialect", () => {
  assert.equal(toHTML("*miring*"), "<em>miring</em>");
  assert.equal(toHTML("_miring_"), "<em>miring</em>");
  assert.equal(toHTML("**tebal**"), "<strong>tebal</strong>");
  assert.equal(toHTML("__tebal__"), "<strong>tebal</strong>");
  assert.equal(toHTML("***dua***"), "<strong><em>dua</em></strong>");
  assert.equal(toHTML("___dua___"), "<strong><em>dua</em></strong>");
  assert.equal(toHTML("~~coret~~"), "<s>coret</s>");
});

test("no invented underline syntax", () => {
  assert.equal(toHTML("_garis_"), "<em>garis</em>");
  assert.equal(toHTML("++garis++"), "++garis++");
  assert.equal(toHTML("++garis++").includes("<u>"), false);
});

test("emphasis does not split words or eat prose", () => {
  assert.equal(toHTML("nama_file_saya"), "nama_file_saya");
  assert.equal(toHTML("5 * 2 * 3"), "5 * 2 * 3");
  assert.equal(toHTML("a__b__c"), "a__b__c");
});

test("emphasis nests with alternating delimiters", () => {
  assert.equal(
    toHTML("**tebal _miring_**"),
    "<strong>tebal <em>miring</em></strong>",
  );
  assert.equal(
    toHTML("_miring **tebal**_"),
    "<em>miring <strong>tebal</strong></em>",
  );
});

test("inline code and fences are monospace blocks", () => {
  assert.equal(
    toHTML("pakai `npm i`"),
    'pakai <code class="msg-inline-code">npm i</code>',
  );
  assert.equal(
    toHTML("```js\nlet a = 1;\n```"),
    '<pre class="msg-code"><code>let a = 1;</code></pre>',
  );
  assert.equal(
    toHTML("~~~\nlet a = 1;\n~~~"),
    '<pre class="msg-code"><code>let a = 1;</code></pre>',
  );
  assert.equal(
    toHTML("```\n<b>&</b>\n```"),
    '<pre class="msg-code"><code>&lt;b&gt;&amp;&lt;/b&gt;</code></pre>',
  );
});

test("headings, lists, quotes and rules are blocks", () => {
  assert.equal(toHTML("## Judul"), '<div class="msg-h msg-h2">Judul</div>');
  assert.equal(toHTML("#Judul"), "#Judul");
  assert.equal(
    toHTML("- satu\n- dua"),
    '<ul class="msg-list"><li>satu</li><li>dua</li></ul>',
  );
  assert.equal(
    toHTML("1. satu\n2. dua"),
    '<ol class="msg-list"><li>satu</li><li>dua</li></ol>',
  );
  assert.equal(
    toHTML("3. tiga"),
    '<ol class="msg-list" start="3"><li>tiga</li></ol>',
  );
  assert.equal(toHTML("> kutip"), '<blockquote class="msg-quote">kutip</blockquote>');
  assert.equal(toHTML("---"), '<hr class="msg-hr">');
  assert.equal(toHTML("***"), '<hr class="msg-hr">');
});

test("links, autolinks and images", () => {
  assert.equal(
    toHTML("[dok](https://example.com)"),
    '<a class="msg-link" href="https://example.com" target="_blank" rel="noopener noreferrer nofollow">dok</a>',
  );
  assert.equal(
    toHTML("buka https://example.com."),
    'buka <a class="msg-link" href="https://example.com" target="_blank" rel="noopener noreferrer nofollow">https://example.com</a>.',
  );
  assert.equal(
    toHTML("![alt](https://example.com/a.png)"),
    '<a class="msg-image-link" href="https://example.com/a.png" target="_blank" rel="noopener noreferrer nofollow"><img class="msg-image" src="https://example.com/a.png" alt="alt" decoding="async" referrerpolicy="no-referrer"></a>',
  );
  assert.equal(toHTML("![x](javascript:alert(1))"), "![x](javascript:alert(1))");
  assert.equal(toHTML("[x](data:text/html,hi)"), "[x](data:text/html,hi)");
});

test("escapes are punctuation-only and stay literal", () => {
  assert.equal(toHTML("\\*bukan*"), "*bukan*");
  assert.equal(toHTML("\\_bukan_"), "_bukan_");
  assert.equal(toHTML("C:\\Users\\riski"), "C:\\Users\\riski");
  assert.equal(toHTML("\\`kode\\`"), "`kode`");
});

test("raw HTML never reaches the DOM", () => {
  assert.equal(
    toHTML("<script>alert(1)</script>"),
    "&lt;script&gt;alert(1)&lt;/script&gt;",
  );
  assert.equal(
    toHTML('**<img src=x onerror="alert(1)">**'),
    '<strong>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</strong>',
  );
});

test("chat line breaks survive; blocks do not swallow the text around them", () => {
  assert.equal(toHTML("baris satu\nbaris dua"), "baris satu\nbaris dua");
  assert.equal(toHTML("baris satu\n\nbaris dua"), "baris satu\n\nbaris dua");
  // A block is a block: the browser breaks the line, so no "\n" is needed
  // before it. Text after the list continues on a fresh line the same way.
  assert.equal(
    toHTML("Daftar:\n- satu\n- dua\nselesai"),
    'Daftar:<ul class="msg-list"><li>satu</li><li>dua</li></ul>selesai',
  );
});

test("long input with no markers is escaped and returned whole", () => {
  const text = "a<b & c>d ".repeat(500);
  const html = toHTML(text);
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  assert.equal(html, escaped);
});
