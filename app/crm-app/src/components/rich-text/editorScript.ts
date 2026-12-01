import { EDITOR_TABLE_SCRIPT } from './editorTableScript';

/**
 * What runs inside the editor's page: a contenteditable document with the
 * portal editor's commands, its own undo history and the @mention search. Kept
 * as text because the app's compiled code cannot be turned back into source;
 * the specs run it in a real DOM. It talks to the app only through messages,
 * and loads nothing (the page's policy forbids it).
 */
const EDITOR_CORE_SCRIPT = String.raw`
  var editor = document.getElementById('editor');
  var HISTORY_MAX = 100;
  var TYPING_PAUSE_MS = 700;
  var TEXT_BLOCKS = 'p,h1,h2,h3,h4,h5,h6';
  var BLOCK_NAMES = ['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'BLOCKQUOTE', 'PRE', 'TABLE', 'IMG', 'HR'];
  var MENTION = /(?:^|\s)@([^\s@]{0,40})$/;
  var PASTED_ATTRS = ['href', 'src', 'alt', 'colspan', 'rowspan', 'data-type', 'data-id', 'data-label'];
  var PASTED_OUT = 'script,style,iframe,object,embed,link,meta,title,svg,form,input,button,textarea,select';
  var saved = null;
  var steps = [];
  var position = -1;
  var typedAt = 0;
  var lastState = '';
  var lastMention = null;
  var renamed = [];

  function each(list, work) {
    Array.prototype.slice.call(list).forEach(work);
  }

  function post(message) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }

  /* ── Selection ── */

  function inEditor(node) {
    return Boolean(node) && editor.contains(node);
  }

  function sizeOf(node) {
    return node.nodeType === 3 ? node.data.length : node.childNodes.length;
  }

  function currentRange() {
    var selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return null;
    var range = selection.getRangeAt(0);
    return inEditor(range.commonAncestorContainer) ? range : null;
  }

  function activeRange() {
    return currentRange() || saved;
  }

  function select(range) {
    var selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    saved = range.cloneRange();
  }

  function place(node, offset) {
    var range = document.createRange();
    range.setStart(node, Math.min(offset, sizeOf(node)));
    range.collapse(true);
    select(range);
  }

  function caretIn(node) {
    var target = node;
    while (target.firstChild && target.firstChild.nodeName !== 'BR') target = target.firstChild;
    place(target, 0);
  }

  function caretAtEnd() {
    var range = document.createRange();
    range.selectNodeContents(editor.lastElementChild || editor);
    range.collapse(false);
    select(range);
  }

  /* Selecting again would drop a mark just switched on for the next letters, so it is done only when needed. */
  function focusEditor() {
    if (document.activeElement === editor && currentRange()) return;
    var keep = saved;
    editor.focus();
    if (keep && inEditor(keep.startContainer)) select(keep);
    else if (!currentRange()) caretAtEnd();
  }

  function anchorNode() {
    var range = activeRange();
    return range ? range.startContainer : null;
  }

  function closest(node, names) {
    var at = node;
    while (at && at !== editor) {
      if (names.indexOf(at.nodeName) >= 0) return at;
      at = at.parentNode;
    }
    return null;
  }

  /* Moving nodes about drops the selection inside them: put it back after. */
  function keepSelection(work) {
    var range = activeRange();
    var start = range ? range.startContainer : null;
    var startAt = range ? range.startOffset : 0;
    var end = range ? range.endContainer : null;
    var endAt = range ? range.endOffset : 0;
    renamed = [];
    work();
    renamed.forEach(function (pair) {
      if (pair[0] === start) start = pair[1];
      if (pair[0] === end) end = pair[1];
    });
    if (!inEditor(start) || !inEditor(end)) return;
    var next = document.createRange();
    next.setStart(start, Math.min(startAt, sizeOf(start)));
    next.setEnd(end, Math.min(endAt, sizeOf(end)));
    select(next);
  }

  /* ── Document ── */

  function blankParagraph() {
    var paragraph = document.createElement('p');
    paragraph.appendChild(document.createElement('br'));
    return paragraph;
  }

  function isBlank(node) {
    return node.nodeName === 'P' && !node.textContent.trim() && !node.querySelector('img');
  }

  function remove(node) {
    if (node.parentNode) node.parentNode.removeChild(node);
  }

  function unwrap(node) {
    while (node.firstChild) node.parentNode.insertBefore(node.firstChild, node);
    remove(node);
  }

  function rename(node, tag) {
    var next = document.createElement(tag);
    each(node.attributes, function (attribute) {
      next.setAttribute(attribute.name, attribute.value);
    });
    while (node.firstChild) next.appendChild(node.firstChild);
    node.parentNode.replaceChild(next, node);
    renamed.push([node, next]);
    return next;
  }

  function isStray(node) {
    if (node.nodeType === 3) return Boolean(node.data.trim());
    return node.nodeType === 1 && BLOCK_NAMES.indexOf(node.nodeName) < 0;
  }

  /* Text straight under the document gets a paragraph, and a list or a heading never stays inside one. */
  function tidy() {
    if (editor.childNodes.length === 0 || (editor.childNodes.length === 1 && editor.firstChild.nodeName === 'BR')) {
      editor.textContent = '';
      place(editor.appendChild(blankParagraph()), 0);
      return;
    }
    var nested = editor.querySelectorAll('p ul,p ol,p table,p blockquote,p h2,p p,p div');
    var stray = Array.prototype.some.call(editor.childNodes, isStray);
    if (!stray && nested.length === 0) return;
    keepSelection(function () {
      each(nested, function (block) {
        var paragraph = closest(block.parentNode, ['P']);
        if (!paragraph) return;
        paragraph.parentNode.insertBefore(block, paragraph.nextSibling);
        if (isBlank(paragraph)) remove(paragraph);
      });
      var line = null;
      each(editor.childNodes, function (node) {
        if (!isStray(node)) {
          line = null;
          return;
        }
        if (!line) line = editor.insertBefore(document.createElement('p'), node);
        line.appendChild(node);
      });
    });
  }

  function lockMentions() {
    each(editor.querySelectorAll('span[data-type="mention"]'), function (mention) {
      mention.setAttribute('contenteditable', 'false');
    });
  }

  function isEmpty() {
    return !editor.textContent.trim() && !editor.querySelector('img,table,hr,ul,ol');
  }

  function markEmpty() {
    if (isEmpty()) editor.setAttribute('data-empty', 'true');
    else editor.removeAttribute('data-empty');
  }

  function html() {
    if (isEmpty()) return '';
    var copy = editor.cloneNode(true);
    each(copy.querySelectorAll('[contenteditable]'), function (node) {
      node.removeAttribute('contenteditable');
    });
    return copy.innerHTML;
  }

  /* ── Undo ── */

  function pathOf(node) {
    var path = [];
    var at = node;
    while (at !== editor) {
      path.unshift(Array.prototype.indexOf.call(at.parentNode.childNodes, at));
      at = at.parentNode;
    }
    return path;
  }

  function nodeAt(path) {
    return path.reduce(function (node, index) {
      return node ? node.childNodes[index] : null;
    }, editor);
  }

  function snapshot() {
    var range = activeRange();
    var inside = range && inEditor(range.startContainer);
    return {
      html: editor.innerHTML,
      path: inside ? pathOf(range.startContainer) : null,
      offset: inside ? range.startOffset : 0,
    };
  }

  function record(typing) {
    var now = Date.now();
    var next = snapshot();
    if (steps[position] && steps[position].html === next.html) return;
    var run = typing && position > 0 && now - typedAt < TYPING_PAUSE_MS;
    steps = steps.slice(0, run ? position : position + 1);
    steps.push(next);
    if (steps.length > HISTORY_MAX) steps.shift();
    position = steps.length - 1;
    typedAt = typing ? now : 0;
  }

  function travel(by) {
    var step = steps[position + by];
    if (!step) return;
    position += by;
    typedAt = 0;
    editor.innerHTML = step.html;
    var node = step.path ? nodeAt(step.path) : null;
    if (node) place(node, step.offset);
    else caretAtEnd();
  }

  /* ── Telling the app ── */

  function queryState(command) {
    try {
      return Boolean(document.queryCommandState(command));
    } catch (error) {
      return false;
    }
  }

  function state() {
    var at = anchorNode();
    var link = closest(at, ['A']);
    var list = closest(at, ['UL', 'OL']);
    return {
      bold: queryState('bold'),
      italic: queryState('italic'),
      underline: queryState('underline'),
      strike: queryState('strikeThrough'),
      heading: Boolean(closest(at, ['H2'])),
      bulletList: Boolean(list) && list.nodeName === 'UL',
      numberedList: Boolean(list) && list.nodeName === 'OL',
      quote: Boolean(closest(at, ['BLOCKQUOTE'])),
      link: link ? link.getAttribute('href') || '' : '',
      table: Boolean(closest(at, ['TABLE'])),
      undo: position > 0,
      redo: position < steps.length - 1,
    };
  }

  function mentionQuery() {
    var range = currentRange();
    if (!range || !range.collapsed || range.startContainer.nodeType !== 3) return null;
    var match = MENTION.exec(range.startContainer.data.slice(0, range.startOffset));
    return match ? match[1] : null;
  }

  function report() {
    var next = state();
    var key = JSON.stringify(next);
    if (key !== lastState) {
      lastState = key;
      post({ type: 'state', state: next });
    }
    var query = mentionQuery();
    if (query === lastMention) return;
    lastMention = query;
    post({ type: 'mention', query: query });
  }

  function changed(typing) {
    tidy();
    record(typing);
    markEmpty();
    post({ type: 'change', html: html() });
    report();
  }

  function load(content) {
    editor.innerHTML = content;
    saved = null;
    tidy();
    lockMentions();
    markEmpty();
    record(false);
  }

  /* ── Commands ── */

  function exec(command, value) {
    document.execCommand(command, false, value === undefined ? null : value);
  }

  function touched(selector) {
    var range = activeRange();
    if (!range) return [];
    return Array.prototype.filter.call(editor.querySelectorAll(selector), function (node) {
      return range.intersectsNode(node);
    });
  }

  function topBlocks() {
    return touched('*').filter(function (node) {
      return node.parentNode === editor;
    });
  }

  function toggleHeading() {
    var on = Boolean(closest(anchorNode(), ['H2']));
    keepSelection(function () {
      touched(TEXT_BLOCKS).forEach(function (block) {
        rename(block, on ? 'p' : 'h2');
      });
    });
  }

  function toggleQuote() {
    var quote = closest(anchorNode(), ['BLOCKQUOTE']);
    keepSelection(function () {
      if (quote) {
        unwrap(quote);
        return;
      }
      var blocks = topBlocks();
      if (blocks.length === 0) return;
      var wrapper = editor.insertBefore(document.createElement('blockquote'), blocks[0]);
      blocks.forEach(function (block) {
        wrapper.appendChild(block);
      });
    });
  }

  /* Each list item as paragraphs before the list, in reading order. */
  function flattenList(list) {
    each(list.querySelectorAll('li'), function (item) {
      var line = null;
      each(item.childNodes, function (child) {
        if (child.nodeName === 'UL' || child.nodeName === 'OL') return;
        if (child.nodeName === 'P') {
          line = null;
          list.parentNode.insertBefore(child, list);
          return;
        }
        if (!line) line = list.parentNode.insertBefore(document.createElement('p'), list);
        line.appendChild(child);
      });
    });
    remove(list);
  }

  function clearFormatting() {
    exec('removeFormat');
    keepSelection(function () {
      touched('blockquote').forEach(unwrap);
      touched('ul,ol').filter(function (list) {
        return !closest(list.parentNode, ['UL', 'OL']);
      }).forEach(flattenList);
      touched('h1,h2,h3,h4,h5,h6').forEach(function (block) {
        rename(block, 'p');
      });
    });
  }

  function insertInline(node) {
    var range = activeRange();
    if (!range) {
      caretAtEnd();
      range = activeRange();
    }
    range.deleteContents();
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    select(range);
  }

  /* After the caret's own block in that host (in place of it when it is blank), a line to go on writing under it. */
  function insertBlock(node, host) {
    var block = anchorNode();
    while (block && block.parentNode !== host) block = block.parentNode;
    host.insertBefore(node, block ? block.nextSibling : null);
    if (block && isBlank(block)) remove(block);
    return node.nextElementSibling || host.appendChild(blankParagraph());
  }

  function applyLink(url) {
    var link = closest(anchorNode(), ['A']);
    var range = activeRange();
    if (link) {
      link.setAttribute('href', url);
    } else if (!range || range.collapsed) {
      var made = document.createElement('a');
      made.setAttribute('href', url);
      made.textContent = url;
      insertInline(made);
    } else {
      exec('createLink', url);
    }
    each(editor.querySelectorAll('a[href]'), function (anchor) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noreferrer');
    });
  }

  function removeLink() {
    var link = closest(anchorNode(), ['A']);
    keepSelection(function () {
      if (link) unwrap(link);
    });
  }

  function insertImage(src, alt) {
    var image = document.createElement('img');
    image.setAttribute('src', src);
    if (alt) image.setAttribute('alt', alt);
    caretIn(insertBlock(image, closest(anchorNode(), ['TD', 'TH', 'BLOCKQUOTE']) || editor));
  }

  function insertMention(id, label) {
    var query = mentionQuery();
    var range = activeRange();
    if (range && query !== null) {
      range.setStart(range.startContainer, range.startOffset - query.length - 1);
      select(range);
    }
    var mention = document.createElement('span');
    mention.setAttribute('data-type', 'mention');
    mention.setAttribute('class', 'rich-text-mention');
    mention.setAttribute('data-id', id);
    mention.setAttribute('data-label', label);
    mention.textContent = '@' + label;
    insertInline(mention);
    insertInline(document.createTextNode(String.fromCharCode(160)));
    lockMentions();
  }

  var COMMANDS = {
    bold: function () { exec('bold'); },
    italic: function () { exec('italic'); },
    underline: function () { exec('underline'); },
    strike: function () { exec('strikeThrough'); },
    heading: toggleHeading,
    bulletList: function () { exec('insertUnorderedList'); },
    numberedList: function () { exec('insertOrderedList'); },
    quote: toggleQuote,
    unlink: removeLink,
    clear: clearFormatting,
    link: function (command) { applyLink(command.url); },
    image: function (command) { insertImage(command.src, command.alt); },
    mention: function (command) { insertMention(command.id, command.label); },
    table: function (command) { runTable(command.action); },
  };

  function run(command) {
    if (command.type === 'setHtml') {
      load(command.html);
      report();
      return;
    }
    focusEditor();
    if (command.type === 'undo' || command.type === 'redo') {
      travel(command.type === 'undo' ? -1 : 1);
      markEmpty();
      post({ type: 'change', html: html() });
      report();
      return;
    }
    if (COMMANDS[command.type]) {
      COMMANDS[command.type](command);
      changed(false);
    } else {
      report();
    }
  }

  function cleanPaste(content) {
    var pasted = new DOMParser().parseFromString(content, 'text/html');
    each(pasted.querySelectorAll(PASTED_OUT), remove);
    each(pasted.body.querySelectorAll('*'), function (node) {
      each(node.attributes, function (attribute) {
        if (PASTED_ATTRS.indexOf(attribute.name) < 0) node.removeAttribute(attribute.name);
      });
    });
    return pasted.body.innerHTML;
  }

  editor.addEventListener('paste', function (event) {
    if (!event.clipboardData) return;
    event.preventDefault();
    var content = event.clipboardData.getData('text/html');
    if (content) exec('insertHTML', cleanPaste(content));
    else exec('insertText', event.clipboardData.getData('text/plain'));
    lockMentions();
    changed(false);
  });

  editor.addEventListener('input', function () { changed(true); });

  document.addEventListener('selectionchange', function () {
    var range = currentRange();
    if (!range) return;
    saved = range.cloneRange();
    report();
  });

  /* Enter makes paragraphs, and bold is a tag rather than a style, as the portal's editor writes them. */
  if (document.execCommand) {
    document.execCommand('defaultParagraphSeparator', false, 'p');
    document.execCommand('styleWithCSS', false, false);
  }
`;

/** The page's whole script; `start` is the JSON of the body it opens with. */
export const editorScript = (start: string): string =>
  `(function () {
  ${EDITOR_CORE_SCRIPT}
  ${EDITOR_TABLE_SCRIPT}
  window.duncitEditor = { run: run };
  load(${start});
  report();
  post({ type: 'ready' });
})();`;
