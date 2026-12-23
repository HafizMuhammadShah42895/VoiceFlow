/* Optional download email form. No private API keys or email persistence here. */
(function (root) {
  'use strict';
  var base = 'https://github.com/HafizMuhammadShah42895/VoiceFlow/releases/latest/download/';
  var files = {
    'VoiceFlow_Setup.exe': 'Windows',
    'VoiceFlow_Linux': 'Linux',
    'VoiceFlow_Linux_amd64.deb': 'Linux',
    'VoiceFlow_Mac.zip': 'macOS'
  };

  function selection(href) {
    if (typeof href !== 'string' || href.indexOf(base) !== 0) return null;
    var file = href.slice(base.length);
    return Object.prototype.hasOwnProperty.call(files, file) ? { platform: files[file], href: base + file } : null;
  }

  function formURL(id, platform) {
    if (!/^[A-Za-z0-9]+$/.test(id)) throw new Error('Invalid form ID');
    var url = new URL('https://tally.so/embed/' + id);
    url.searchParams.set('alignLeft', '1');
    url.searchParams.set('hideTitle', '1');
    url.searchParams.set('download_platform', platform);
    return url.href;
  }

  function validSubmission(event, frame, id) {
    if (event.origin !== 'https://tally.so' || event.source !== frame.contentWindow) return false;
    var message = event.data;
    try { if (typeof message === 'string') message = JSON.parse(message); } catch (_) { return false; }
    return Boolean(message && message.event === 'Tally.FormSubmitted' && message.payload
      && message.payload.formId === id && typeof message.payload.id === 'string' && message.payload.id);
  }

  root.VoiceFlowDownloads = { selection: selection, formURL: formURL, validSubmission: validSubmission };
  if (!root.document) return;

  function init() {
    var config = (root.VOICEFLOW_SITE || {}).downloadEmailGate;
    if (!config || config.enabled !== true || !/^[A-Za-z0-9]+$/.test(config.formId || '')) return;
    if (!root.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
    var dialog = document.createElement('dialog');
    dialog.className = 'download-dialog';
    dialog.setAttribute('aria-labelledby', 'download-dialog-title');
    // Constant markup only. Provider/user values are never inserted as HTML.
    dialog.innerHTML = '<button type="button" class="download-dialog-close" aria-label="Close download form">×</button><p class="eyebrow">GET VOICEFLOW DESK</p><h2 id="download-dialog-title">Your download is one step away.</h2><p class="download-form-intro"></p><div class="download-form-stage"><iframe title="VoiceFlow Desk download email form" referrerpolicy="no-referrer"></iframe><p class="download-form-note">Your email and selected platform are stored with Tally. This does not subscribe you to marketing. <a href="privacy.html#download-requests" target="_blank" rel="noopener noreferrer">Privacy details ↗</a></p><details class="download-form-note"><summary>Form not loading?</summary><p>Check whether your browser blocks Tally, or <a href="mailto:hafiz.muhammad.dev1@gmail.com">contact us for help</a>. The application is also available from our <a href="https://github.com/HafizMuhammadShah42895/VoiceFlow/releases" target="_blank" rel="noopener noreferrer">public GitHub releases</a>.</p></details></div><div class="download-ready-stage" hidden><p>Thank you. Your download is ready.</p><a class="btn-cta download-continue">Download VoiceFlow Desk ↓</a><p class="download-form-note">After downloading, follow the <a class="download-setup">installation guide</a>.</p></div>';
    document.body.appendChild(dialog);
    var frame = dialog.querySelector('iframe');
    var selected = null;
    var opener = null;
    dialog.querySelector('.download-dialog-close').addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (event) { if (event.target === dialog) { var box = dialog.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close(); } });
    dialog.addEventListener('close', function () { selected = null; frame.src = 'about:blank'; if (opener) opener.focus(); });
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      var link = event.target.closest && event.target.closest('a[href]');
      if (!link || dialog.contains(link)) return;
      var next = selection(link.href);
      if (!next) return;
      event.preventDefault(); selected = next; opener = link;
      dialog.querySelector('.download-form-stage').hidden = false;
      dialog.querySelector('.download-ready-stage').hidden = true;
      dialog.querySelector('.download-form-intro').textContent = 'Enter your email to continue with the ' + next.platform + ' download. VoiceFlow Desk is free and needs no account.';
      frame.src = formURL(config.formId, next.platform);
      dialog.showModal();
    });
    root.addEventListener('message', function (event) {
      if (!selected || !dialog.open || !validSubmission(event, frame, config.formId)) return;
      var link = dialog.querySelector('.download-continue');
      link.href = selected.href;
      link.textContent = 'Download for ' + selected.platform + ' ↓';
      dialog.querySelector('.download-setup').href = 'help.html#' + ({ Windows: 'windows', Linux: 'linux', macOS: 'macos' }[selected.platform]);
      dialog.querySelector('.download-form-stage').hidden = true;
      dialog.querySelector('.download-ready-stage').hidden = false;
      // Do not read, log, store or forward any answers included in this event.
      link.focus();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
