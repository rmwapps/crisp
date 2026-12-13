/*!
 * Agni markdown — a CommonMark/GFM subset, for plain-HTML clients.
 *
 * Team chat, the support console and the website widget all render one language:
 *
 *   blocks:  fenced code (``` or ~~~, optional info string), ATX headings,
 *            unordered/ordered lists, blockquotes, thematic breaks
 *   inline:  `code`, ***bold italic***, **bold**, __bold__, *italic*, _italic_,
 *            ~~strike~~, [label](https://…), ![alt](https://…), bare links and
 *            backslash escapes
 *
 * Deliberate deviations, all because the target is a chat bubble:
 *   - raw HTML is never interpreted: the text is escaped first, so a message
 *     can never inject markup into a host page;
 *   - only http(s) reaches an href or an img src;
 *   - a single newline stays a line break, as in a GFM comment box, instead of
 *     collapsing into the surrounding paragraph.
 *
 *   AgniMarkdown.toHTML('*hi*')      -> '<em>hi</em>'
 *   AgniMarkdown.toFragment('*hi*')  -> DocumentFragment
 */
(function (global) {
	'use strict';

	var ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

	/** How many times bold/italic may nest before the markers stay literal. */
	var MAX_DEPTH = 3;

	function escapeHTML(value) {
		return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
			return ESCAPES[char];
		});
	}

	// Only http(s) — `javascript:` and `data:` never reach an href or an img src.
	function isURL(value) {
		return /^https?:\/\//i.test(String(value || ''));
	}

	/*
	 * One pass over a line's inline markers. Order is precedence:
	 *   escape, code, image, link, bold-italic, bold, strike, italic, autolink.
	 * `(?!\s)` / `(?<!\s)` are CommonMark's rule that a delimiter may not open
	 * or close against whitespace, which is what stops "5 * 2 * 3" from
	 * bolding " 2 ". Underscore forms also never split a word (`snake_case`).
	 */
	var INLINE = new RegExp(
		[
			// A backslash escapes ASCII punctuation only, so `C:\Users` keeps its
			// slash while `\*` is a literal asterisk.
			'(\\\\[!-/:-@[-`{-~])',
			'(`[^`\\n]+`)',
			'(!\\[[^\\]\\n]*\\]\\(https?:\\/\\/[^\\s)]+\\))',
			'(\\[[^\\]\\n]+\\]\\(https?:\\/\\/[^\\s)]+\\))',
			'(\\*\\*\\*(?!\\s)[^*\\n]+?(?<!\\s)\\*\\*\\*)',
			'((?<![\\w_])___(?!\\s)[^_\\n]+?(?<!\\s)___(?![\\w_]))',
			'(\\*\\*(?!\\s)[^*\\n]+?(?<!\\s)\\*\\*)',
			'((?<![\\w_])__(?!\\s)[^_\\n]+?(?<!\\s)__(?![\\w_]))',
			'(~~(?!\\s)[^~\\n]+?(?<!\\s)~~)',
			'(\\*(?!\\s)[^*\\n]+?(?<!\\s)\\*)',
			'((?<![\\w_])_(?!\\s)[^_\\n]+?(?<!\\s)_(?![\\w_]))',
			'(https?:\\/\\/[^\\s<>()"]+)',
		].join('|'),
		'g',
	);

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
			if (token.charAt(0) === '\\') {
				out += escapeHTML(token.slice(1));
			} else if (token.charAt(0) === '`') {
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
				// GFM autolink: a sentence-final "." or "," belongs to the prose.
				var tail = /[.,!?;:]+$/.exec(token);
				var url = tail ? token.slice(0, -tail[0].length) : token;
				out +=
					'<a class="msg-link" href="' +
					escapeHTML(url) +
					'" target="_blank" rel="noopener noreferrer nofollow">' +
					escapeHTML(url) +
					'</a>' +
					(tail ? escapeHTML(tail[0]) : '');
			} else if (depth >= MAX_DEPTH) {
				out += escapeHTML(token);
			} else if (token.indexOf('***') === 0 || token.indexOf('___') === 0) {
				out +=
					'<strong><em>' + inlineHTML(token.slice(3, -3), depth + 1) + '</em></strong>';
			} else if (token.indexOf('**') === 0 || token.indexOf('__') === 0) {
				out += '<strong>' + inlineHTML(token.slice(2, -2), depth + 1) + '</strong>';
			} else if (token.indexOf('~~') === 0) {
				out += '<s>' + inlineHTML(token.slice(2, -2), depth + 1) + '</s>';
			} else {
				out += '<em>' + inlineHTML(token.slice(1, -1), depth + 1) + '</em>';
			}
			cursor = start + token.length;
		}
		if (cursor < text.length) out += escapeHTML(text.slice(cursor));
		return out;
	}

	var FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
	var FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})\s*$/;
	var HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|[ \t]*)$/;
	var THEMATIC_BREAK = /^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/;
	var QUOTE = /^ {0,3}>\s?(.*)$/;
	var LIST_ITEM = /^ {0,3}([-*+]|\d{1,9}[.)])([ \t]+)(.*)$/;

	/**
	 * Line blocks first, then inline markers inside each block. A block is only
	 * recognised at the start of a line, so ordinary prose is untouched; text
	 * between blocks keeps its newlines, which the bubble's `pre-wrap` shows.
	 */
	function toHTML(text) {
		if (text == null || text === '') return '';
		var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
		var out = '';
		var buffer = [];

		function flush() {
			if (buffer.length === 0) return;
			out += inlineHTML(buffer.join('\n'), 0);
			buffer = [];
		}

		function fenceClose(line, open) {
			var close = FENCE_CLOSE.exec(line);
			return (
				close !== null &&
				close[1].charAt(0) === open.charAt(0) &&
				close[1].length >= open.length
			);
		}

		for (var i = 0; i < lines.length; i++) {
			var line = lines[i];

			var fence = FENCE.exec(line);
			// A backtick info string may not contain a backtick (CommonMark).
			if (fence && !(fence[1].charAt(0) === '`' && fence[2].indexOf('`') !== -1)) {
				flush();
				var opening = fence[1];
				var body = [];
				i++;
				while (i < lines.length && !fenceClose(lines[i], opening)) {
					body.push(lines[i]);
					i++;
				}
				out +=
					'<pre class="msg-code"><code>' +
					escapeHTML(body.join('\n').replace(/\n$/, '')) +
					'</code></pre>';
				continue;
			}

			var heading = HEADING.exec(line);
			if (heading) {
				flush();
				var level = heading[1].length;
				out +=
					'<div class="msg-h msg-h' +
					level +
					'">' +
					inlineHTML(heading[2] || '', 0) +
					'</div>';
				continue;
			}

			if (THEMATIC_BREAK.test(line)) {
				flush();
				out += '<hr class="msg-hr">';
				continue;
			}

			if (QUOTE.test(line)) {
				flush();
				var quoted = [];
				while (i < lines.length) {
					var inner = QUOTE.exec(lines[i]);
					if (!inner) break;
					quoted.push(inner[1]);
					i++;
				}
				i--;
				out +=
					'<blockquote class="msg-quote">' +
					inlineHTML(quoted.join('\n'), 0) +
					'</blockquote>';
				continue;
			}

			var item = LIST_ITEM.exec(line);
			if (item) {
				flush();
				var ordered = /\d/.test(item[1]);
				var tag = ordered ? 'ol' : 'ul';
				var start = ordered ? parseInt(item[1], 10) : 1;
				var attrs = ordered && start !== 1 ? ' start="' + start + '"' : '';
				var items = [];
				while (i < lines.length) {
					var next = LIST_ITEM.exec(lines[i]);
					if (!next || /\d/.test(next[1]) !== ordered) break;
					items.push('<li>' + inlineHTML(next[3], 0) + '</li>');
					i++;
				}
				i--;
				out +=
					'<' + tag + ' class="msg-list"' + attrs + '>' + items.join('') + '</' + tag + '>';
				continue;
			}

			buffer.push(line);
		}

		flush();
		return out;
	}

	function toFragment(text) {
		var template = document.createElement('template');
		template.innerHTML = toHTML(text);
		return template.content;
	}

	global.AgniMarkdown = { toHTML: toHTML, toFragment: toFragment, escape: escapeHTML };
})(window);
