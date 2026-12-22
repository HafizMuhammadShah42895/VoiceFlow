/*
 * VoiceFlow website helpers. No frameworks.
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
        if (window.console && console.warn) console.warn('VoiceFlow site:', err);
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
        iframe.setAttribute('title', section.getAttribute('data-video-title') || 'VoiceFlow video guide');
        iframe.setAttribute('loading', 'lazy');
        iframe.setAttribute('allow', 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
        iframe.setAttribute('allowfullscreen', '');
        iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        holder.appendChild(iframe);
      }
      section.hidden = false;
    });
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

  function init() {
    var steps = [setupMobileMenu, setupSupportEmail, setupVideo, setupAnalytics];
    for (var i = 0; i < steps.length; i++) {
      try {
        steps[i]();
      } catch (err) {
        if (window.console && console.warn) console.warn('VoiceFlow site:', err);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
