/**
 * What runs inside the editor's page: a contentEditable box, the commands the
 * native toolbar sends it (`duncitEditor.*`), and the messages it posts back.
 *
 * `state` says which toolbar buttons are on; `change` carries the new HTML;
 * `height` lets the field grow with the text. Pasted content comes in as plain
 * text, so nothing another app put on the clipboard reaches the saved HTML.
 */
export const EDITOR_SCRIPT = String.raw`
(function () {
  var box = document.getElementById('editor');
  var saved = null;
  var post = function (message) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  };
  var exec = function (name, value) { document.execCommand(name, false, value); };
  var around = function (tag) {
    var node = saved && saved.startContainer;
    var el = node && (node.nodeType === 1 ? node : node.parentElement);
    var hit = el && el.closest(tag);
    return hit && box.contains(hit) && hit !== box ? hit : null;
  };
  var remember = function () {
    var selection = window.getSelection();
    if (!selection.rangeCount) return;
    var range = selection.getRangeAt(0);
    if (box.contains(range.commonAncestorContainer)) saved = range.cloneRange();
  };
  var select = function (range) {
    var selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    saved = range.cloneRange();
  };
  var focus = function () {
    var range = saved;
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(box);
      range.collapse(false);
    }
    box.focus();
    select(range);
  };
  var selectLink = function () {
    var link = around('a');
    if (!link) return false;
    var range = document.createRange();
    range.selectNodeContents(link);
    select(range);
    return true;
  };
  var html = function () {
    var filled = box.textContent.trim() || box.querySelector('img,table,hr');
    if (!filled) return '';
    var copy = box.cloneNode(true);
    // The browser starts a list inside the paragraph it was typed in, which is not valid HTML.
    copy.querySelectorAll('p > ul, p > ol').forEach(function (inner) {
      var paragraph = inner.parentNode;
      paragraph.replaceWith.apply(paragraph, paragraph.childNodes);
    });
    return copy.innerHTML;
  };
  var textBefore = function (root) {
    var range = document.createRange();
    range.setStart(root, 0);
    range.setEnd(saved.startContainer, saved.startOffset);
    return range.toString().length;
  };
  var caretAt = function (count) {
    var walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    var left = count;
    while (walker.nextNode()) {
      var node = walker.currentNode;
      if (left <= node.length) {
        var range = document.createRange();
        range.setStart(node, left);
        select(range);
        return;
      }
      left -= node.length;
    }
  };
  // Turning a list on or off sends the browser's caret to the start of the line: it goes back where it was.
  var list = function (name) {
    var count = saved.collapsed && textBefore(around('p,li,h1,h2,h3,h4,h5,h6,blockquote') || box) ? textBefore(box) : 0;
    exec(name);
    if (count) caretAt(count);
  };
  var reportState = function () {
    var link = around('a');
    post({
      type: 'state',
      active: {
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strike: document.queryCommandState('strikeThrough'),
        heading: Boolean(around('h1,h2,h3,h4,h5,h6')),
        bulletList: document.queryCommandState('insertUnorderedList'),
        numberedList: document.queryCommandState('insertOrderedList'),
        quote: Boolean(around('blockquote'))
      },
      link: link ? link.getAttribute('href') : '',
      canUndo: document.queryCommandEnabled('undo'),
      canRedo: document.queryCommandEnabled('redo')
    });
  };
  var reportHeight = function () { post({ type: 'height', height: box.scrollHeight }); };
  var showHint = function () { box.setAttribute('data-empty', html() ? 'false' : 'true'); };
  var changed = function () {
    showHint();
    post({ type: 'change', html: html() });
    reportHeight();
    reportState();
  };
  var commands = {
    bold: function () { exec('bold'); },
    italic: function () { exec('italic'); },
    underline: function () { exec('underline'); },
    strike: function () { exec('strikeThrough'); },
    heading: function () { exec('formatBlock', around('h1,h2,h3,h4,h5,h6') ? '<p>' : '<h2>'); },
    bulletList: function () { list('insertUnorderedList'); },
    numberedList: function () { list('insertOrderedList'); },
    quote: function () {
      if (around('blockquote')) exec('outdent');
      else exec('formatBlock', '<blockquote>');
    },
    removeLink: function () { if (selectLink()) exec('unlink'); },
    clearFormatting: function () { exec('removeFormat'); exec('unlink'); exec('formatBlock', '<p>'); },
    undo: function () { exec('undo'); },
    redo: function () { exec('redo'); }
  };
  var edit = function (action) { focus(); action(); remember(); changed(); };
  window.duncitEditor = {
    run: function (name) { edit(commands[name]); },
    link: function (url) {
      edit(function () {
        if (selectLink() || !saved.collapsed) { exec('createLink', url); return; }
        var link = document.createElement('a');
        link.href = url;
        link.textContent = url;
        exec('insertHTML', link.outerHTML);
      });
    },
    image: function (url) {
      edit(function () {
        var image = document.createElement('img');
        image.src = url;
        image.alt = '';
        exec('insertHTML', image.outerHTML);
      });
    },
    setHtml: function (value) { saved = null; box.innerHTML = value; showHint(); reportHeight(); }
  };
  document.execCommand('defaultParagraphSeparator', false, 'p');
  document.execCommand('styleWithCSS', false, false);
  box.innerHTML = JSON.parse(document.getElementById('initial').textContent);
  showHint();
  box.addEventListener('input', function () { remember(); changed(); });
  box.addEventListener('paste', function (event) {
    event.preventDefault();
    exec('insertText', event.clipboardData.getData('text/plain'));
  });
  box.addEventListener('drop', function (event) { event.preventDefault(); });
  document.addEventListener('selectionchange', function () { remember(); reportState(); });
  box.addEventListener('load', reportHeight, true);
  window.addEventListener('resize', reportHeight);
  reportHeight();
})();
`;
