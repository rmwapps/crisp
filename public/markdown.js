/*!
 * Agni markdown — the same subset the console renders, for plain-HTML clients.
 *
 * Team chat, the support console and the website widget all show one dialect:
 * fenced code, `inline code`, *bold*, _italic_, ~~strike~~, [label](https://…),
 * ![alt](https://…) and bare links. Nothing here interprets raw HTML — the text
 * is escaped first, so a message can never inject markup into a host page.
 *
 * Local to the widget: `++underline++`. It is additive on purpose, because `__x__`
 * already means bold here and turning it into underline would silently restyle
 * every message that already uses it.
 *
 *   AgniMarkdown.toHTML('*hi*')      -> '<strong>hi</strong>'
 *   AgniMarkdown.toFragment('*hi*')  -> DocumentFragment
 */
(function (global) {
	'use strict';

	var ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

	function escapeHTML(value) {
		return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
			return ESCAPES[char];
		});
	}

	// Only http(s) — `javascript:` and `data:` never reach an href or an img src.
	function isURL(value) {
		return /^https?:\/\//i.test(String(value || ''));
	}

	var INLINE =
		/(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(~~[^~\n]+~~)|(\+\+[^+\n]+\+\+)|(!\[[^\]\n]*\]\(https?:\/\/[^\s)]+\))|(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))|(\*[^*\n]+\*)|((?<![A-Za-z0-9])_[^_\n]+_(?![A-Za-z0-9]))|(https?:\/\/[^\s<>()"]+)/g;

	function inlineHTML(text, depth) {
		var out = '';
		var cursor = 0;
		var match;
		// A fresh regex per call: recursing into a styled span must not rewind the
		// lastIndex of the loop we are already inside.
		var inline = new RegExp(INLINE.source, 'g');
		while ((match = inline.exec(text)) !== null) {
			var start = match.index;
			if (start > cursor) out += escapeHTML(text.slice(cursor, start));
			var token = match[0];
			if (token.charAt(0) === '`') {
				out += '<code class="msg-inline-code">' + escapeHTML(token.slice(1, -1)) + '</code>';
			} else if (token.indexOf('![') === 0) {
				var imgSplit = token.indexOf('](');
				var alt = token.slice(2, imgSplit);
				var src = token.slice(imgSplit + 2, -1);
				if (isURL(src)) {
					out +=
						'<a class="msg-image-link" href="' +
						escapeHTML(src) +
						'" target="_blank" rel="noopener noreferrer nofollow"><img class="msg-image" src="' +
						escapeHTML(src) +
						'" alt="' +
						escapeHTML(alt || 'image') +
						'" decoding="async" referrerpolicy="no-referrer"></a>';
				} else {
					out += escapeHTML(token);
				}
			} else if (token.charAt(0) === '[') {
				var linkSplit = token.indexOf('](');
				var label = token.slice(1, linkSplit);
				var href = token.slice(linkSplit + 2, -1);
				out += isURL(href)
					? '<a class="msg-link" href="' +
						escapeHTML(href) +
						'" target="_blank" rel="noopener noreferrer nofollow">' +
						inlineHTML(label, depth + 1) +
						'</a>'
					: escapeHTML(token);
			} else if (token.indexOf('http') === 0) {
				out +=
					'<a class="msg-link" href="' +
					escapeHTML(token) +
					'" target="_blank" rel="noopener noreferrer nofollow">' +
					escapeHTML(token) +
					'</a>';
			} else if (depth > 0) {
				// One level of nesting only, so `*a _b_*` styles but never recurses.
				out += escapeHTML(token);
			} else if (token.indexOf('**') === 0 || token.indexOf('__') === 0) {
				out += '<strong>' + inlineHTML(token.slice(2, -2), depth + 1) + '</strong>';
			} else if (token.indexOf('~~') === 0) {
				out += '<s>' + inlineHTML(token.slice(2, -2), depth + 1) + '</s>';
			} else if (token.indexOf('++') === 0) {
				out += '<u>' + inlineHTML(token.slice(2, -2), depth + 1) + '</u>';
			} else if (token.charAt(0) === '*') {
				out += '<strong>' + inlineHTML(token.slice(1, -1), depth + 1) + '</strong>';
			} else {
				out += '<em>' + inlineHTML(token.slice(1, -1), depth + 1) + '</em>';
			}
			cursor = start + token.length;
		}
		if (cursor < text.length) out += escapeHTML(text.slice(cursor));
		return out;
	}

	function toHTML(text) {
		if (text == null || text === '') return '';
		var source = String(text);
		var out = '';
		var cursor = 0;
		var fence = /```([a-zA-Z0-9+#._-]*)\n?([\s\S]*?)```/g;
		var match;
		while ((match = fence.exec(source)) !== null) {
			if (match.index > cursor) out += inlineHTML(source.slice(cursor, match.index), 0);
			out += '<pre class="msg-code"><code>' + escapeHTML((match[2] || '').replace(/\n$/, '')) + '</code></pre>';
			cursor = match.index + match[0].length;
		}
		if (cursor < source.length) out += inlineHTML(source.slice(cursor), 0);
		return out;
	}

	function toFragment(text) {
		var template = document.createElement('template');
		template.innerHTML = toHTML(text);
		return template.content;
	}

	global.AgniMarkdown = { toHTML: toHTML, toFragment: toFragment, escape: escapeHTML };
})(window);
