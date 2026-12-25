/*
 * VoiceFlow Desk website helpers. No frameworks.
 * Reads window.VOICEFLOW_SITE (from site-config.js) for optional support,
 * guide video and analytics settings. Also adds the mobile menu button.
 */
(function () {
  'use strict';

  var config = (window.VOICEFLOW_SITE && typeof window.VOICEFLOW_SITE === 'object') ? window.VOICEFLOW_SITE : {};

  function text(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function forEach(selector, callback) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      try {
        callback(nodes[i]);
      } catch (err) {
        if (window.console && console.warn) console.warn('VoiceFlow Desk site:', err);
      }
    }
  }

  var loadedScripts = {};

  function loadScriptOnce(src, attributes, onLoad) {
    if (loadedScripts[src] || document.querySelector('script[src="' + src + '"]')) return;
    loadedScripts[src] = true;
    var script = document.createElement('script');
    script.src = src;
    script.defer = true;
    if (attributes) {
      for (var name in attributes) {
        if (Object.prototype.hasOwnProperty.call(attributes, name)) {
          script.setAttribute(name, attributes[name]);
        }
      }
    }
    if (onLoad) script.addEventListener('load', onLoad);
    (document.head || document.body).appendChild(script);
  }

  /* ---------- Support email ---------- */
  function setupSupportEmail() {
    var email = text(config.supportEmail);
    var valid = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email);

    forEach('[data-support-email]', function (el) {
      if (valid) {
        el.classList.remove('todo');
        if (el.tagName === 'A') {
          el.setAttribute('href', 'mailto:' + email);
          el.textContent = email;
        } else {
          el.textContent = '';
          var link = document.createElement('a');
          link.setAttribute('href', 'mailto:' + email);
          link.textContent = email;
          el.appendChild(link);
        }
      } else {
        el.textContent = 'GitHub support';
        el.classList.remove('todo');
        if (el.tagName === 'A') el.setAttribute('href', 'https://github.com/HafizMuhammadShah42895/VoiceFlow/issues');
      }
    });
  }

  /* ---------- Guide video ---------- */
  function youtubeId(value) {
    var id = text(value);
    // Accept a full YouTube link too, and take the ID out of it.
    var match = id.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{6,20})/);
    if (match) id = match[1];
    return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : '';
  }

  function setupVideo() {
    var id = youtubeId(config.youtubeVideoId);

    forEach('[data-video]', function (section) {
      if (!id) {
        section.hidden = true;
        return;
      }
      var holder = section.querySelector('[data-video-frame]') || section;
      if (!holder.querySelector('iframe')) {
        var iframe = document.createElement('iframe');
        iframe.setAttribute('src', 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id));
        iframe.setAttribute('title', section.getAttribute('data-video-title') || 'VoiceFlow Desk video guide');
        iframe.setAttribute('loading', 'lazy');
        iframe.setAttribute('allow', 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
        iframe.setAttribute('allowfullscreen', '');
        iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        holder.appendChild(iframe);
      }
      if (!section.querySelector('[data-watch-video]')) {
        var watch = document.createElement('a');
        watch.setAttribute('href', 'https://www.youtube.com/watch?v=' + encodeURIComponent(id));
        watch.setAttribute('data-watch-video', '');
        watch.className = 'setup-link';
        watch.textContent = 'Watch on YouTube';
        section.appendChild(watch);
      }
      section.hidden = false;
    });
  }

  /* Keep the Linux label in sync with release metadata. The published .deb is
   * also linked in HTML, so GitHub API availability is not required to get it. */
  function setupLinuxDownload() {
    if (!document.querySelector('[data-linux-download]') || !window.fetch) return;
    var controller = window.AbortController ? new AbortController() : null;
    var timeout = controller ? setTimeout(function () { controller.abort(); }, 4000) : null;
    fetch('https://api.github.com/repos/HafizMuhammadShah42895/VoiceFlow/releases/latest', {
      credentials: 'omit',
      signal: controller ? controller.signal : undefined
    }).then(function (response) {
      if (!response.ok) throw new Error('Release metadata unavailable');
      return response.json();
    }).then(function (release) {
      if (!release || release.draft || release.prerelease || !Array.isArray(release.assets)) return;
      var available = release.assets.some(function (asset) {
        return asset.name === 'VoiceFlow_Linux_amd64.deb' && asset.size > 0;
      });
      if (!available) return;
      forEach('[data-linux-download]', function (link) {
        link.href = 'https://github.com/HafizMuhammadShah42895/VoiceFlow/releases/latest/download/VoiceFlow_Linux_amd64.deb';
      });
      forEach('[data-linux-format]', function (label) {
        label.textContent = 'Ubuntu / Debian installer · x86-64 (.deb)';
      });
      forEach('[data-deb-ready]', function (instructions) { instructions.hidden = false; });
    }).catch(function () {
      // Keep the existing published-installer link if metadata is unavailable.
    }).then(function () { if (timeout) clearTimeout(timeout); });
  }

  function setupCommandCopy() {
    forEach('[data-copy-command]', function (button) {
      button.addEventListener('click', function () {
        var code = button.parentNode.querySelector('code');
        if (!code) return;
        var original = button.textContent;
        function selectedFallback() {
          var range = document.createRange();
          range.selectNodeContents(code);
          var selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          button.textContent = 'Text selected: copy it';
        }
        button.setAttribute('aria-live', 'polite');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code.textContent.trim()).then(function () {
            button.textContent = 'Copied';
          }).catch(selectedFallback);
        } else selectedFallback();
        setTimeout(function () { button.textContent = original; }, 3000);
      });
    });
  }

  function setupHelpAnchors() {
    function reveal() {
      var id;
      try { id = decodeURIComponent(window.location.hash.slice(1)); } catch (error) { return; }
      var target = id ? document.getElementById(id) : null;
      if (target && target.tagName === 'DETAILS') target.open = true;
    }
    window.addEventListener('hashchange', reveal);
    reveal();
  }

  /* ---------- Cloudflare Web Analytics (optional, no cookies) ---------- */
  function setupAnalytics() {
    var token = text(config.cloudflareAnalyticsToken);
    if (!token || !/^[A-Za-z0-9_-]+$/.test(token)) return;
    loadScriptOnce('https://static.cloudflareinsights.com/beacon.min.js', {
      'data-cf-beacon': JSON.stringify({ token: token })
    });
  }

  /* ---------- Mobile menu ---------- */
  function setupMobileMenu() {
    var header = document.querySelector('header');
    var nav = header ? header.querySelector('nav') : null;
    if (!nav || header.querySelector('.nav-toggle')) return;

    if (!nav.id) nav.id = 'site-nav';

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'nav-toggle';
    button.setAttribute('aria-controls', nav.id);
    button.setAttribute('aria-expanded', 'false');
    var icon = document.createElement('span');
    icon.className = 'nav-toggle-icon';
    icon.setAttribute('aria-hidden', 'true');
    var label = document.createElement('span');
    label.textContent = 'Menu';
    button.appendChild(icon);
    button.appendChild(label);

    header.insertBefore(button, nav);
    header.classList.add('has-nav-toggle');

    function setOpen(open) {
      header.classList.toggle('nav-open', open);
      button.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    button.addEventListener('click', function () {
      setOpen(!header.classList.contains('nav-open'));
    });

    nav.addEventListener('click', function (event) {
      if (event.target && event.target.closest && event.target.closest('a')) setOpen(false);
    });

    document.addEventListener('keydown', function (event) {
      if ((event.key === 'Escape' || event.key === 'Esc') && header.classList.contains('nav-open')) {
        setOpen(false);
        button.focus();
      }
    });

    document.addEventListener('click', function (event) {
      if (header.classList.contains('nav-open') && !header.contains(event.target)) setOpen(false);
    });

    if (window.matchMedia) {
      var wide = window.matchMedia('(min-width: 769px)');
      var onChange = function () {
        if (wide.matches) setOpen(false);
      };
      if (wide.addEventListener) wide.addEventListener('change', onChange);
      else if (wide.addListener) wide.addListener(onChange);
    }
  }

  /* ---------- Product preview and purposeful, finite motion ---------- */
  function setupDesignMotion() {
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var studio = document.querySelector('.hero-studio');
    var modes = document.querySelector('.demo-modes');
    if (modes) modes.hidden = false;
    var replay = document.getElementById('demo-replay');
    var timer;
    function stop() {
      if (studio) studio.classList.remove('demo-playing');
      window.clearTimeout(timer);
    }
    function play() {
      stop();
      if (!studio || reduced.matches || document.hidden) return;
      // Restart this short animation only on explicit interaction.
      void studio.offsetWidth;
      studio.classList.add('demo-playing');
      timer = window.setTimeout(stop, 2800);
    }
    var examples = {
      dictate: {
        source: '“Capture the idea now. We can work through the details tomorrow.”',
        result: 'Capture the idea now. We can work through the details tomorrow.',
        label: 'YOUR WORDS, WRITTEN', detail: 'Speak naturally. Keep your focus.'
      },
      polish: {
        source: '“So, um, let’s move the meeting to Friday and, uh, share the designs before then.”',
        result: 'Let’s move the meeting to Friday and share the designs beforehand.',
        label: 'POLISHED & READY', detail: 'Your words, a little clearer.'
      },
      reply: {
        source: '“Tell them Friday works and I’ll bring the updated designs.”',
        result: 'Friday works for me. I’ll bring the updated designs. Looking forward to it!',
        label: 'YOUR REPLY, READY', detail: 'A thought becomes a complete reply.'
      }
    };
    forEach('[data-demo-mode]', function (button) {
      button.addEventListener('click', function () {
        var item = examples[button.getAttribute('data-demo-mode')];
        if (!item) return;
        forEach('[data-demo-mode]', function (other) {
          other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
        });
        document.getElementById('demo-source').textContent = item.source;
        document.getElementById('demo-result').textContent = item.result;
        document.getElementById('demo-result-label').textContent = item.label;
        document.getElementById('demo-detail').textContent = item.detail;
        play();
      });
    });
    if (replay) {
      replay.hidden = false;
      replay.addEventListener('click', play);
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); });
    if (reduced.addEventListener) reduced.addEventListener('change', stop);
    if ('IntersectionObserver' in window && !reduced.matches) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('reveal-enter');
          observer.unobserve(entry.target);
          window.setTimeout(function () { entry.target.classList.remove('reveal-enter'); }, 750);
        });
      }, { threshold: 0.12 });
      forEach('[data-reveal]', function (element) { observer.observe(element); });
    }
  }

  function init() {
    var steps = [setupMobileMenu, setupSupportEmail, setupVideo, setupLinuxDownload, setupCommandCopy, setupHelpAnchors, setupDesignMotion, setupAnalytics];
    for (var i = 0; i < steps.length; i++) {
      try {
        steps[i]();
      } catch (err) {
        if (window.console && console.warn) console.warn('VoiceFlow Desk site:', err);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
