/*!
 * Copy button for code blocks, from the Clarity template, adapted for the Urey project page.
 * Source: Clarity: A Minimalist Website Template for AI Research, by Shikun Liu
 *   https://shikun.io/projects/clarity  (repository lorenmt/clarity-template, commit 8dc732f)
 * Licensed CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Modified:
 *   - only the copy-button part is kept (slides, video controls and slideshow are unused)
 *   - Font Awesome icon font replaced by inline SVG icons (Font Awesome Free, CC BY 4.0)
 *   - falls back to selecting the text where the Clipboard API is unavailable
 */
(function () {
  var COPY_ICON = '<svg class="ic" viewBox="0 0 448 512" aria-hidden="true" focusable="false"><path fill="currentColor" d="M384 336l-192 0c-8.8 0-16-7.2-16-16l0-256c0-8.8 7.2-16 16-16l133.5 0c4.2 0 8.3 1.7 11.3 4.7l58.5 58.5c3 3 4.7 7.1 4.7 11.3L400 320c0 8.8-7.2 16-16 16zM192 384l192 0c35.3 0 64-28.7 64-64l0-197.5c0-17-6.7-33.3-18.7-45.3L370.7 18.7C358.7 6.7 342.5 0 325.5 0L192 0c-35.3 0-64 28.7-64 64l0 256c0 35.3 28.7 64 64 64zM64 128c-35.3 0-64 28.7-64 64L0 448c0 35.3 28.7 64 64 64l192 0c35.3 0 64-28.7 64-64l0-16-48 0 0 16c0 8.8-7.2 16-16 16L64 464c-8.8 0-16-7.2-16-16l0-256c0-8.8 7.2-16 16-16l16 0 0-48-16 0z"/></svg>';
  var CHECK_ICON = '<svg class="ic" viewBox="0 0 448 512" aria-hidden="true" focusable="false"><path fill="currentColor" d="M434.8 70.1c14.3 10.4 17.5 30.4 7.1 44.7l-256 352c-5.5 7.6-14 12.3-23.4 13.1s-18.5-2.7-25.1-9.3l-128-128c-12.5-12.5-12.5-32.8 0-45.3s32.8-12.5 45.3 0l101.5 101.5 234-321.7c10.4-14.3 30.4-17.5 44.7-7.1z"/></svg>';

  function selectText(node) {
    var range = document.createRange();
    range.selectNodeContents(node);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  document.querySelectorAll('pre').forEach(function (pre) {
    var code = pre.querySelector('code');
    if (!code) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-copy-btn';
    button.setAttribute('aria-label', 'Copy to clipboard');
    button.innerHTML = '<i>' + COPY_ICON + '</i><span class="copy-text"></span>';
    pre.appendChild(button);

    button.addEventListener('click', function (e) {
      e.preventDefault();
      var icon = button.querySelector('i');
      var label = button.querySelector('.copy-text');
      var done = function () {
        button.classList.add('copied');
        icon.innerHTML = CHECK_ICON;
        label.textContent = 'Copied';
        setTimeout(function () {
          icon.innerHTML = COPY_ICON;
          label.textContent = '';
          button.classList.remove('copied');
        }, 2000);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(code.textContent).then(done, function () { selectText(code); });
      } else {
        selectText(code);
      }
    });
  });
})();
