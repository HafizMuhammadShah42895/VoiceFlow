(function() {
    'use strict';

    const hotkey1 = document.getElementById('hotkey-1');
    const hotkey2 = document.getElementById('hotkey-2');
    const contextHotkey1 = document.getElementById('context-hotkey-1');
    const contextHotkey2 = document.getElementById('context-hotkey-2');
    const contextPrompt = document.getElementById('context-prompt');
    const resetContextPromptBtn = document.getElementById('reset-context-prompt-btn');
    const mainDictationAiToggle = document.getElementById('main-dictation-ai-toggle');
    const apiKey = document.getElementById('api-key');
    const saveApiKey = document.getElementById('save-api-key');
    const clearApiKey = document.getElementById('clear-api-key');

    const startupToggle = document.getElementById('startup-toggle');
    const recordingSoundsToggle = document.getElementById('recording-sounds-toggle');
    const languageSelect = document.getElementById('language-select');
    const transcriptionEngineSelect = document.getElementById('transcription-engine-select');
    const customVocabulary = document.getElementById('custom-vocabulary');
    const writingStyleSelect = document.getElementById('writing-style-select');
    const textReplacements = document.getElementById('text-replacements');
    const voiceSnippets = document.getElementById('voice-snippets');
    const outputModeSelect = document.getElementById('output-mode-select');
    const appAwareToggle = document.getElementById('app-aware-toggle');
    const triggerModeSelect = document.getElementById('trigger-mode-select');
    const silenceAutoStopToggle = document.getElementById('silence-auto-stop-toggle');
    const silenceTimeoutSelect = document.getElementById('silence-timeout-select');
    const historyRetentionSelect = document.getElementById('history-retention-select');
    const localLlmToggle = document.getElementById('local-llm-toggle');
    const localAiBlock = document.getElementById('local-ai-block');
    const localAiProvider = document.getElementById('local-ai-provider');
    const localAiUrl = document.getElementById('local-ai-url');
    const localAiModel = document.getElementById('local-ai-model');
    const localAiModels = document.getElementById('local-ai-models');
    const localAiKey = document.getElementById('local-ai-key');
    const localAiFind = document.getElementById('local-ai-find');
    const localAiTest = document.getElementById('local-ai-test');
    const localAiStatus = document.getElementById('local-ai-status');
    const LOCAL_AI_DEFAULT_URLS = { ollama: 'http://localhost:11434', openai_compatible: 'http://localhost:1234/v1' };
    const hotkeySave = document.getElementById('hotkey-save');
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    const toast = document.getElementById('toast');
    const statWords = document.getElementById('stat-words');
    const statTime = document.getElementById('stat-time');
    const presetsContainer = document.getElementById('presets-container');
    const addPresetBtn = document.getElementById('add-preset-btn');
    const historyList = document.getElementById('history-list');
    const historyEmpty = document.getElementById('history-empty');
    const historySearch = document.getElementById('history-search');
    const historyRefresh = document.getElementById('history-refresh');
    const historyClear = document.getElementById('history-clear');
    const copyLastTranscript = document.getElementById('copy-last-transcript');
    const onboardingModal = document.getElementById('onboarding-modal');
    const onboardingFinish = document.getElementById('onboarding-finish');
    const profilesContainer = document.getElementById('profiles-container');
    const profilesEmpty = document.getElementById('profiles-empty');
    const addProfileBtn = document.getElementById('add-profile-btn');
    const platformIssues = document.getElementById('platform-issues');
    const contentArea = document.getElementById('content');
    const pageTitle = document.getElementById('page-title');
    const pageSubtitle = document.getElementById('page-subtitle');
    const applyBar = document.getElementById('apply-bar');
    const applyBarText = document.getElementById('apply-bar-text');

    const homeGreeting = document.getElementById('home-greeting');
    const homeAiToggle = document.getElementById('home-ai-toggle');
    const homeEngineSelect = document.getElementById('home-engine-select');
    const homeTriggerSelect = document.getElementById('home-trigger-select');
    const homeAiHint = document.getElementById('home-ai-hint');

    const websiteMeta = document.querySelector('meta[name="voiceflow-website"]');
    const WEBSITE_URL = websiteMeta ? websiteMeta.content : '';
    const PAGES = {};
    document.querySelectorAll('.page').forEach(page => { PAGES[page.id.replace(/^page-/, '')] = page; });

    const PROFILE_STYLE_OPTIONS = [
        ['default', 'Use my main writing style'],
        ['natural', 'Natural — preserve my voice'],
        ['concise', 'Concise — remove repetition'],
        ['professional', 'Professional — polished and clear'],
        ['casual', 'Casual — warm and conversational']
    ];
    const PROFILE_POLISH_OPTIONS = [
        ['default', 'Follow the main AI Polish setting'],
        ['on', 'Always polish in these apps'],
        ['off', 'Off — type exactly what I say']
    ];
    const IS_WINDOWS = /Windows/i.test(navigator.userAgent);

    const tokenMeta = document.querySelector('meta[name="voiceflow-token"]');
    const API_TOKEN = tokenMeta ? tokenMeta.content : '';

    // Every /api call must carry the per-launch token; the server rejects others.
    function apiFetch(url, options = {}) {
        const headers = new Headers(options.headers || {});
        headers.set('X-VoiceFlow-Token', API_TOKEN);
        return fetch(url, { ...options, headers });
    }

    let pollInterval = null;
    let lastStatus = null;
    let mainHotkeyKeys = ['alt', 'shift'];
    let presetsData = [];
    let historyData = [];
    let historySearchTimer = null;
    let apiKeyConfigured = false;

    let profilesData = [];
    let openApps = [];
    let editingHistoryId = null;
    let editingDraft = '';
    const historySuggestions = {};
    let lastConfig = null;
    let lastInsights = null;
    let currentPage = 'home';
    const dirtyPages = new Set();
    let tipIndex = 0;

    function init() {
        bindNavigation();
        showPage(pageFromHash(), { quiet: true });
        loadHotkeyConfig();

        loadAnalytics();
        loadHistory();
        loadOpenApps();
        bindEvents();
        bindHome();
        startStatusPolling();
        checkAppUpdates();
    }

    // ------------------------------------------------------------- navigation

    function pageFromHash() {
        const name = decodeURIComponent((window.location.hash || '').replace(/^#/, ''));
        return PAGES[name] ? name : 'home';
    }

    function showPage(name, options = {}) {
        if (!PAGES[name]) name = 'home';
        const page = PAGES[name];
        Object.values(PAGES).forEach(other => other.classList.toggle('active', other === page));
        document.querySelectorAll('.nav-item[data-page]').forEach(link => {
            const active = link.dataset.page === name;
            link.classList.toggle('active', active);
            if (active) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
        if (pageTitle) pageTitle.textContent = page.dataset.title || 'VoiceFlow Desk';
        if (pageSubtitle) pageSubtitle.textContent = page.dataset.subtitle || '';
        document.title = name === 'home' ? 'VoiceFlow Desk' : `${page.dataset.title} · VoiceFlow Desk`;
        const isSettings = page.dataset.settings === 'true';
        if (applyBar) applyBar.hidden = !isSettings;
        document.body.classList.toggle('has-apply-bar', isSettings);
        if (contentArea) contentArea.scrollTop = 0;
        currentPage = name;
        if (window.location.hash !== `#${name}`) {
            try { window.history.replaceState(null, '', `#${name}`); } catch (_) {}
        }
        if (!options.quiet) {
            if (name === 'history') loadHistory();
            if (name === 'home') loadAnalytics();
        }
        if (options.scroll) {
            const target = document.getElementById(options.scroll);
            if (target) setTimeout(() => target.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
        }
    }

    window.showPage = showPage;

    function bindNavigation() {
        document.addEventListener('click', event => {
            const link = event.target.closest('[data-page], [data-go]');
            if (!link) return;
            event.preventDefault();
            showPage(link.dataset.page || link.dataset.go, { scroll: link.dataset.scroll });
        });
        window.addEventListener('hashchange', () => {
            const name = pageFromHash();
            if (name !== currentPage) showPage(name);
        });

        // Unsaved changes on the settings pages
        document.querySelectorAll('.settings-page').forEach(page => {
            const mark = event => {
                if (event.target.closest('[data-not-setting]')) return;
                markDirty(page);
            };
            page.addEventListener('input', mark);
            page.addEventListener('change', mark);
        });
    }

    function markDirty(pageOrName) {
        const name = typeof pageOrName === 'string' ? pageOrName : (pageOrName && pageOrName.id || '').replace(/^page-/, '');
        if (!name) return;
        dirtyPages.add(name);
        renderDirty();
    }

    function clearDirty() {
        dirtyPages.clear();
        renderDirty();
    }

    function renderDirty() {
        const dirty = dirtyPages.size > 0;
        if (applyBar) applyBar.classList.toggle('is-dirty', dirty);
        if (applyBarText) {
            applyBarText.textContent = dirty
                ? 'You have unsaved changes. Press Apply Settings to save them.'
                : 'Settings take effect when you press Apply.';
        }
        document.querySelectorAll('.nav-item[data-page]').forEach(link => {
            let dot = link.querySelector('.nav-dot');
            const show = dirtyPages.has(link.dataset.page);
            if (show && !dot) {
                dot = el('span', { className: 'nav-dot' });
                dot.setAttribute('aria-label', 'Unsaved changes');
                link.append(dot);
            } else if (!show && dot) {
                dot.remove();
            }
        });
    }

    // --------------------------------------------------------------- theme

    function applyLook(theme, accent) {
        const root = document.documentElement;
        if (theme) root.dataset.theme = theme;
        if (accent) root.dataset.accent = accent;
        document.querySelectorAll('[data-theme-choice]').forEach(button => {
            const selected = button.dataset.themeChoice === root.dataset.theme;
            button.classList.toggle('is-selected', selected);
            button.setAttribute('aria-checked', String(selected));
        });
        document.querySelectorAll('[data-accent-choice]').forEach(button => {
            const selected = button.dataset.accentChoice === root.dataset.accent;
            button.classList.toggle('is-selected', selected);
            button.setAttribute('aria-checked', String(selected));
        });
    }

    async function quickSave(payload, successMessage) {
        try {
            const response = await apiFetch('/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await response.json();
            if (!response.ok || !data.ok) throw new Error(data.error || 'Could not save');
            if (lastConfig) Object.assign(lastConfig, payload);
            if (successMessage) showToast(successMessage);
            renderChecklist();
            renderHomeHints();
            return true;
        } catch (error) {
            showToast(error.message || 'Could not save');
            return false;
        }
    }

    function showToast(message) {
        toast.textContent = message;
        toast.classList.add('show');
        clearTimeout(toast._hideTimer);
        toast._hideTimer = setTimeout(() => {
            toast.classList.remove('show');
        }, 2500);
    }

    async function copyText(text) {
        if (!text) return false;

        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (_) {
            // Installed WebViews may deny the browser clipboard API. Fall back
            // to the native Python bridge exposed by the desktop window.
        }

        try {
            if (window.pywebview && window.pywebview.api && window.pywebview.api.copy_text) {
                return Boolean(await window.pywebview.api.copy_text(text));
            }
        } catch (_) {}

        return false;
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#039;');
    }

    function el(tag, props = {}) {
        return Object.assign(document.createElement(tag), props);
    }

    function historyItemText(item) {
        return (item && (item.final_text || item.raw_text) || '').trim();
    }

    function formatHistoryDate(value) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return 'Unknown time';
        return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    }

    function renderHistory() {
        if (!historyList || !historyEmpty) return;
        historyList.replaceChildren();
        historyEmpty.style.display = historyData.length ? 'none' : 'block';

        historyData.forEach(item => {
            const card = el('article', { className: 'history-item' });
            card.dataset.historyId = item.id;
            const editing = editingHistoryId === item.id;

            const header = el('div', { className: 'history-item-header' });
            const duration = item.duration_ms ? ` · ${(item.duration_ms / 1000).toFixed(1)}s` : '';
            const profileName = item.metadata && item.metadata.profile ? ` · ${item.metadata.profile}` : '';
            const meta = el('span', {
                className: 'history-meta',
                textContent: `${formatHistoryDate(item.created_at)} · ${item.mode}${duration}${profileName}`
            });
            const inProgress = !['completed', 'failed', 'cancelled'].includes(item.status);
            const status = el('span', {
                className: `history-status ${item.status === 'failed' ? 'failed' : ''} ${inProgress ? 'processing' : ''}`,
                textContent: item.status
            });
            header.append(meta, status);
            card.append(header);

            if (editing) {
                const editor = el('textarea', {
                    className: 'input-field prompt-area history-edit',
                    value: editingDraft,
                    rows: 4
                });
                editor.setAttribute('aria-label', 'Corrected transcript');
                card.append(editor);
            } else {
                card.append(el('p', {
                    className: 'history-text',
                    textContent: historyItemText(item) || 'No transcript text was captured.'
                }));
            }
            if (item.error_message) {
                card.append(el('p', { className: 'history-error', textContent: item.error_message }));
            }

            const suggestions = historySuggestions[item.id];
            if (suggestions && suggestions.length) {
                const panel = el('div', { className: 'history-suggestions' });
                panel.append(el('p', {
                    className: 'setting-help',
                    textContent: 'Remember these fixes? They will be applied automatically next time:'
                }));
                suggestions.forEach((suggestion, index) => {
                    const row = el('div', { className: 'history-suggestion' });
                    row.append(el('span', { textContent: `“${suggestion.spoken}” → “${suggestion.replacement}”` }));
                    const add = el('button', { className: 'btn-secondary history-suggestion-add', type: 'button', textContent: 'Add' });
                    add.dataset.index = String(index);
                    row.append(add);
                    panel.append(row);
                });
                panel.append(el('button', { className: 'btn-secondary history-suggestions-dismiss', type: 'button', textContent: 'No thanks' }));
                card.append(panel);
            }

            const actions = el('div', { className: 'history-actions' });
            if (editing) {
                actions.append(
                    el('button', { className: 'btn-secondary history-cancel', type: 'button', textContent: 'Cancel' }),
                    el('button', { className: 'btn-primary history-save', type: 'button', textContent: 'Save fix' })
                );
            } else {
                if (item.status === 'failed' && item.audio_path) {
                    actions.append(el('button', { className: 'btn-secondary history-retry', type: 'button', textContent: 'Retry' }));
                }
                const hasText = Boolean(historyItemText(item));
                actions.append(
                    el('button', { className: 'btn-secondary history-fix', type: 'button', textContent: 'Fix', disabled: !hasText }),
                    el('button', { className: 'btn-secondary history-copy', type: 'button', textContent: 'Copy', disabled: !hasText }),
                    el('button', { className: 'btn-secondary history-delete', type: 'button', textContent: 'Delete' })
                );
            }
            card.append(actions);
            historyList.append(card);
        });

        if (editingHistoryId) {
            const editor = historyList.querySelector('.history-edit');
            if (editor && document.activeElement !== editor) editor.focus();
        }
        renderRecent();
    }

    async function loadHistory() {
        if (!historyList) return;
        const query = historySearch ? historySearch.value.trim() : '';
        try {
            const response = await apiFetch(`/api/history?limit=100&q=${encodeURIComponent(query)}`);
            const data = await response.json();
            if (!response.ok || !data.ok) throw new Error(data.error || 'Could not load history');
            historyData = data.items || [];
            renderHistory();
        } catch (error) {
            showToast(error.message || 'Could not load history');
        }
    }

    window.loadHistory = loadHistory;

    function renderPresets() {
        if (!presetsContainer) return;
        presetsContainer.innerHTML = '';
        presetsData.forEach((preset, index) => {
            const card = document.createElement('div');
            card.className = 'preset-card';

            const k1 = preset.hotkeys && preset.hotkeys.length > 0 ? preset.hotkeys[0] : 'ctrl';
            const k2 = preset.hotkeys && preset.hotkeys.length > 1 ? preset.hotkeys[1] : 'space';

            card.innerHTML = `
                <div class="preset-header">
                    <input type="text" class="preset-title-input" value="${escapeHtml(preset.name)}" data-idx="${index}">
                    <button class="remove-preset-btn" data-idx="${index}">Remove</button>
                </div>
                <div class="hotkey-inputs">
                    <select class="input-field p-key-1" data-idx="${index}">
                        <option value="alt" ${k1==='alt'?'selected':''}>Alt</option>
                        <option value="shift" ${k1==='shift'?'selected':''}>Shift</option>
                        <option value="ctrl" ${k1==='ctrl'?'selected':''}>Ctrl</option>
                        <option value="cmd" ${k1==='cmd'?'selected':''}>Win</option>
                    </select>
                    <span class="plus">+</span>
                    <select class="input-field p-key-2" data-idx="${index}">
                        <option value="alt" ${k2==='alt'?'selected':''}>Alt</option>
                        <option value="shift" ${k2==='shift'?'selected':''}>Shift</option>
                        <option value="ctrl" ${k2==='ctrl'?'selected':''}>Ctrl</option>
                        <option value="space" ${k2==='space'?'selected':''}>Space</option>
                    </select>
                </div>
                <textarea class="input-field prompt-area preset-prompt-input" rows="3" data-idx="${index}">${escapeHtml(preset.prompt)}</textarea>
            `;
            presetsContainer.appendChild(card);
        });
    }

    function normalizeAppName(name) {
        let app = String(name || '').trim().replace(/^"|"$/g, '').split(/[\\/]/).pop().toLowerCase();
        if (app && IS_WINDOWS && !app.endsWith('.exe')) app += '.exe';
        return app;
    }

    function profileSelect(labelText, field, options, value) {
        const wrapper = el('div', { className: 'setting-item' });
        const select = el('select', { className: 'input-field' });
        select.dataset.field = field;
        options.forEach(([optionValue, text]) => select.append(el('option', { value: optionValue, textContent: text })));
        select.value = value || 'default';
        wrapper.append(el('label', { textContent: labelText }), select);
        return wrapper;
    }

    function renderProfiles() {
        if (!profilesContainer) return;
        profilesContainer.replaceChildren();
        if (profilesEmpty) profilesEmpty.style.display = profilesData.length ? 'none' : 'block';

        profilesData.forEach((profile, index) => {
            const card = el('div', { className: 'preset-card profile-card' });
            card.dataset.idx = String(index);

            const header = el('div', { className: 'preset-header' });
            const name = el('input', {
                className: 'preset-title-input',
                type: 'text',
                value: profile.name || '',
                placeholder: 'Profile name'
            });
            name.dataset.field = 'name';
            name.setAttribute('aria-label', 'Profile name');
            header.append(name, el('button', { className: 'remove-preset-btn profile-remove', type: 'button', textContent: 'Remove' }));

            const options = el('div', { className: 'profile-row' });
            options.append(
                profileSelect('Writing style', 'writing_style', PROFILE_STYLE_OPTIONS, profile.writing_style),
                profileSelect('AI Polish', 'ai_polish', PROFILE_POLISH_OPTIONS, profile.ai_polish)
            );

            const instructions = el('textarea', {
                className: 'input-field prompt-area',
                rows: 2,
                value: profile.instructions || '',
                placeholder: 'Extra instructions (optional), e.g. "Start with Hi, and keep it under three sentences."'
            });
            instructions.dataset.field = 'instructions';
            instructions.setAttribute('aria-label', 'Extra instructions');

            const apps = el('div', { className: 'profile-apps' });
            if (!profile.apps.length) {
                apps.append(el('span', { className: 'setting-help', textContent: 'No apps yet. Add the apps this profile should apply to.' }));
            }
            profile.apps.forEach(app => {
                const chip = el('span', { className: 'app-chip', textContent: app });
                const remove = el('button', { className: 'app-chip-remove', type: 'button', textContent: '×', title: `Remove ${app}` });
                remove.dataset.app = app;
                remove.setAttribute('aria-label', `Remove ${app}`);
                chip.append(remove);
                apps.append(chip);
            });

            const addRow = el('div', { className: 'profile-add-app' });
            const picker = el('select', { className: 'input-field profile-app-select' });
            picker.dataset.notSetting = '';
            picker.setAttribute('aria-label', 'Choose an open app');
            picker.append(el('option', {
                value: '',
                textContent: openApps.length ? 'Choose an open app…' : 'Open the app, or type its name →'
            }));
            openApps.forEach(app => {
                const label = app.window_title ? `${app.process_name} — ${app.window_title}` : app.process_name;
                picker.append(el('option', { value: app.process_name, textContent: label.slice(0, 70) }));
            });
            const typed = el('input', { className: 'input-field profile-app-input', type: 'text', placeholder: 'e.g. slack.exe' });
            typed.dataset.notSetting = '';
            typed.setAttribute('aria-label', 'App name');
            addRow.append(picker, typed, el('button', { className: 'btn-secondary profile-app-add', type: 'button', textContent: 'Add app' }));

            card.append(header, options, instructions, el('label', { textContent: 'Used in these apps' }), apps, addRow);
            profilesContainer.append(card);
        });
    }

    function renderPlatformIssues(issues) {
        if (!platformIssues) return;
        platformIssues.replaceChildren();
        (issues || []).forEach(issue => {
            const card = el('section', { className: `card platform-issue ${issue.level === 'warning' ? 'warning' : 'info'}` });
            card.append(
                el('h3', { textContent: issue.title }),
                el('p', { className: 'setting-help', textContent: issue.detail })
            );
            if (issue.commands && issue.commands.length) {
                const commands = issue.commands.join('\n');
                card.append(el('pre', { className: 'platform-commands', textContent: commands }));
                const copy = el('button', { className: 'btn-secondary', type: 'button', textContent: 'Copy commands' });
                copy.addEventListener('click', async () => {
                    showToast(await copyText(commands) ? 'Commands copied — paste them into a terminal' : 'Could not copy');
                });
                card.append(copy);
            }
            platformIssues.append(card);
        });
    }

    function loadOpenApps() {
        apiFetch('/api/apps')
            .then(r => r.json())
            .then(data => {
                if (!data.ok) return;
                openApps = data.apps || [];
                // Do not rebuild the cards while the user is typing in one.
                if (!profilesContainer || !profilesContainer.contains(document.activeElement)) renderProfiles();
            })
            .catch(() => {});
    }

    // ------------------------------------------------------------------ home

    const TIPS = [
        'Hold your shortcut, speak, then let go. Your words appear where the cursor is, in any app.',
        'Select text, hold your dictation shortcut and say "make this shorter" or "translate to Spanish". VoiceFlow Desk rewrites it.',
        'Select any text and press Ctrl + Space to fix its grammar instantly, without saying anything.',
        'Copy a message, then hold your Smart Reply shortcut and say what you want to answer. VoiceFlow Desk writes the reply.',
        'Say a voice snippet like "my email" on its own to type your full email address. Add snippets in Settings → Words & Snippets.',
        'A word keeps coming out wrong? Click Fix on it in History, and VoiceFlow Desk offers to remember the correction.',
        'Give Slack a casual style and Outlook a professional one with Writing profiles in Settings → AI & Writing.',
        'Press Esc while recording to cancel. Nothing is typed.',
        'Prefer not to hold keys? Switch to Toggle mode: press once to start and once to stop.',
        'Add names and special words to Custom vocabulary so Whisper spells them right.',
        'Mini Mode shows a tiny floating window, so you always see when VoiceFlow Desk is listening.',
        'Long recordings or meetings? Drop the file into Transcribe a File and get the text in minutes.',
        'Every dictation is saved in History, even if pasting fails. You never lose what you said.',
        'Use Local Whisper and Local AI together and nothing ever leaves your computer.'
    ];

    const MILESTONES = [
        { id: 'first', icon: '🎙️', name: 'First words', metric: 'sessions', target: 1 },
        { id: 'w100', icon: '✍️', name: '100 words', metric: 'words', target: 100 },
        { id: 'w1k', icon: '📝', name: '1,000 words', metric: 'words', target: 1000 },
        { id: 'w10k', icon: '📚', name: '10,000 words', metric: 'words', target: 10000 },
        { id: 'w50k', icon: '🏆', name: '50,000 words', metric: 'words', target: 50000 },
        { id: 's3', icon: '🔥', name: '3-day streak', metric: 'streak', target: 3 },
        { id: 's7', icon: '⚡', name: '7-day streak', metric: 'streak', target: 7 },
        { id: 's30', icon: '👑', name: '30-day streak', metric: 'streak', target: 30 }
    ];

    function compactNumber(value) {
        const number = Number(value || 0);
        if (number >= 10000) return `${Math.round(number / 1000)}k`;
        if (number >= 1000) return `${(number / 1000).toFixed(1).replace(/\.0$/, '')}k`;
        return String(number);
    }

    function formatMinutes(minutes) {
        if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
        return `${minutes}m`;
    }

    function plural(count, word) {
        return `${Number(count || 0).toLocaleString()} ${word}${Number(count) === 1 ? '' : 's'}`;
    }

    function prettyAppName(name) {
        const base = String(name || '').replace(/\.exe$/i, '').replace(/[-_]+/g, ' ').trim();
        return base ? base.charAt(0).toUpperCase() + base.slice(1) : 'Unknown app';
    }

    function greeting() {
        const hour = new Date().getHours();
        if (hour < 5) return 'Hello, night owl';
        if (hour < 12) return 'Good morning';
        if (hour < 18) return 'Good afternoon';
        return 'Good evening';
    }

    function loadAnalytics() {
        apiFetch('/api/insights')
            .then(r => r.json())
            .then(data => {
                if (!data || data.total_words === undefined) return;
                lastInsights = data;
                renderStats(data);
                renderWeek(data);
                renderMilestones(data);
                renderChecklist();
            })
            .catch(() => {});
    }

    function renderStats(data) {
        if (statWords) statWords.textContent = Number(data.total_words || 0).toLocaleString();
        if (statTime) statTime.textContent = formatMinutes(Math.round((data.total_words || 0) / 40));
        const set = (id, text) => { const node = document.getElementById(id); if (node) node.textContent = text; };
        set('stat-words-sub', `${Number(data.today_words || 0).toLocaleString()} today`);
        set('stat-sessions', Number(data.sessions || 0).toLocaleString());
        set('stat-sessions-sub', data.active_days ? `on ${plural(data.active_days, 'day')}` : 'all time');
        set('stat-streak', `${data.streak || 0}`);
        set('stat-streak-sub', data.streak ? `Best: ${plural(Math.max(data.best_streak || 0, data.streak), 'day')}` : 'Dictate today to start one');
    }

    function renderWeek(data) {
        const chart = document.getElementById('week-chart');
        const summary = document.getElementById('week-summary');
        const apps = document.getElementById('top-apps');
        if (!chart) return;
        const days = data.days || [];
        const max = Math.max(1, ...days.map(day => day.words || 0));
        chart.replaceChildren();
        days.forEach((day, index) => {
            const [year, month, date] = String(day.date).split('-').map(Number);
            const label = new Date(year, (month || 1) - 1, date || 1).toLocaleDateString(undefined, { weekday: 'short' });
            const bar = el('div', { className: 'week-bar' });
            bar.classList.toggle('has-words', day.words > 0);
            bar.classList.toggle('is-today', index === days.length - 1);
            const fill = el('div', { className: 'week-bar-fill' });
            fill.style.height = `${Math.max(4, Math.round((day.words / max) * 92))}px`;
            fill.title = `${label}: ${plural(day.words, 'word')}, ${plural(day.dictations, 'dictation')}`;
            bar.append(
                el('span', { className: 'week-bar-value', textContent: day.words ? compactNumber(day.words) : '' }),
                fill,
                el('span', { className: 'week-bar-day', textContent: index === days.length - 1 ? 'Today' : label })
            );
            chart.append(bar);
        });
        if (summary) {
            summary.replaceChildren();
            const week = el('span');
            week.append(el('strong', { textContent: Number(data.period_words || 0).toLocaleString() }), document.createTextNode(' words this week'));
            const today = el('span');
            today.append(el('strong', { textContent: Number(data.today_words || 0).toLocaleString() }), document.createTextNode(' today'));
            summary.append(week, today);
        }
        if (apps) {
            apps.replaceChildren();
            (data.top_apps || []).forEach(app => {
                apps.append(el('span', { className: 'app-pill', textContent: `${prettyAppName(app.name)} · ${app.dictations}` }));
            });
            if ((data.top_apps || []).length) apps.prepend(el('span', { className: 'setting-help', textContent: 'Most used in:' }));
        }
    }

    function milestoneValue(milestone, data) {
        if (milestone.metric === 'sessions') return Number(data.sessions || 0);
        if (milestone.metric === 'words') return Number(data.total_words || 0);
        return Math.max(Number(data.best_streak || 0), Number(data.streak || 0));
    }

    function renderMilestones(data) {
        const box = document.getElementById('milestones');
        if (!box) return;
        box.replaceChildren();
        let unlocked = 0;
        let next = null;
        MILESTONES.forEach(milestone => {
            const value = milestoneValue(milestone, data);
            const done = value >= milestone.target;
            if (done) unlocked += 1;
            else {
                const progress = value / milestone.target;
                if (!next || progress > next.progress) next = { milestone, value, progress };
            }
            const badge = el('div', { className: `badge${done ? '' : ' locked'}`, title: done ? `Unlocked: ${milestone.name}` : `Locked: ${milestone.name}` });
            badge.append(el('span', { className: 'badge-icon', textContent: milestone.icon }), el('span', { className: 'badge-name', textContent: milestone.name }));
            box.append(badge);
        });
        const count = document.getElementById('milestone-count');
        if (count) count.textContent = `${unlocked} of ${MILESTONES.length} unlocked`;
        const nextBox = document.getElementById('next-milestone');
        if (!nextBox) return;
        nextBox.hidden = !next;
        if (next) {
            document.getElementById('next-milestone-label').textContent = `Next: ${next.milestone.name}`;
            document.getElementById('next-milestone-value').textContent = `${Number(next.value).toLocaleString()} / ${Number(next.milestone.target).toLocaleString()}`;
            document.getElementById('next-milestone-fill').style.width = `${Math.min(100, Math.round(next.progress * 100))}%`;
        }
    }

    function renderChecklist() {
        const list = document.getElementById('setup-checklist');
        if (!list || !lastConfig) return;
        const config = lastConfig;
        const insights = lastInsights || {};
        const ownWords = [config.custom_vocabulary, config.text_replacements, config.voice_snippets].some(value => String(value || '').trim());
        const items = [
            { done: Number(insights.sessions || 0) > 0, text: 'Try your first dictation', page: 'guide', action: 'Show me' },
            { done: Boolean(config.use_local_llm) || Boolean(config.api_key_configured), text: 'Set up AI: your Groq key or Local AI', page: 'settings-ai', action: 'Set up' },
            { done: Boolean(config.main_dictation_ai), text: 'Turn on AI Polish', page: 'settings-ai', action: 'Turn on' },
            { done: ownWords, text: 'Add your own words or snippets', page: 'settings-words', action: 'Add' },
            { done: Array.isArray(config.writing_profiles) && config.writing_profiles.length > 0, text: 'Create a writing profile for an app', page: 'settings-ai', action: 'Create' },
            { done: Boolean(config.run_at_startup), text: IS_WINDOWS ? 'Start VoiceFlow Desk with Windows' : 'Start VoiceFlow Desk when you sign in', page: 'settings-app', action: 'Turn on' }
        ];
        list.replaceChildren();
        items.forEach(item => {
            const row = el('li', { className: item.done ? 'done' : '' });
            const circle = el('span', { className: 'check-circle' });
            circle.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>';
            row.append(circle, el('span', { className: 'check-text', textContent: item.text }));
            if (!item.done) {
                const go = el('button', { className: 'btn-ghost', type: 'button', textContent: `${item.action} →` });
                go.dataset.go = item.page;
                row.append(go);
            }
            list.append(row);
        });
        const done = items.filter(item => item.done).length;
        const text = document.getElementById('setup-progress-text');
        if (text) text.textContent = done === items.length ? 'All done. You are ready to go! 🎉' : `${done} of ${items.length} done`;
        const fill = document.getElementById('setup-progress-fill');
        if (fill) fill.style.width = `${Math.round((done / items.length) * 100)}%`;
    }

    function renderHomeHints() {
        if (!lastConfig) return;
        if (homeAiToggle) homeAiToggle.checked = Boolean(lastConfig.main_dictation_ai);
        if (homeEngineSelect && lastConfig.transcription_engine) homeEngineSelect.value = lastConfig.transcription_engine;
        if (homeTriggerSelect && lastConfig.dictation_trigger_mode) homeTriggerSelect.value = lastConfig.dictation_trigger_mode;
        if (!homeAiHint) return;
        let hint = '';
        let page = 'settings-dictation';
        if (lastConfig.transcription_engine === 'groq' && !lastConfig.api_key_configured) {
            hint = 'Add your own Groq key to use Cloud Whisper. ';
        } else if (lastConfig.main_dictation_ai && !lastConfig.use_local_llm && !lastConfig.api_key_configured) {
            hint = 'AI Polish needs your own Groq key or Local AI. ';
            page = 'settings-ai';
        }
        homeAiHint.replaceChildren();
        homeAiHint.hidden = !hint;
        if (hint) {
            homeAiHint.append(document.createTextNode(hint));
            const setup = el('button', { className: 'link-btn', type: 'button', textContent: 'Set it up' });
            setup.dataset.go = page;
            homeAiHint.append(setup, document.createTextNode('.'));
        }
    }

    function renderRecent() {
        const list = document.getElementById('recent-list');
        const empty = document.getElementById('recent-empty');
        if (!list) return;
        const items = historyData.filter(item => item.status === 'completed' && historyItemText(item)).slice(0, 3);
        list.replaceChildren();
        if (empty) empty.hidden = items.length > 0;
        items.forEach(item => {
            const row = el('div', { className: 'recent-item' });
            const body = el('div', { className: 'recent-item-body' });
            const app = item.metadata && item.metadata.process_name ? ` · ${prettyAppName(item.metadata.process_name)}` : '';
            body.append(
                el('div', { className: 'recent-item-text', textContent: historyItemText(item) }),
                el('div', { className: 'recent-item-meta', textContent: `${formatHistoryDate(item.created_at)}${app}` })
            );
            const copy = el('button', { className: 'icon-btn', type: 'button', title: 'Copy' });
            copy.setAttribute('aria-label', 'Copy this transcript');
            copy.innerHTML = '<svg><use href="#i-copy"/></svg>';
            copy.addEventListener('click', async () => {
                showToast(await copyText(historyItemText(item)) ? 'Copied' : 'Could not copy');
            });
            row.append(body, copy);
            list.append(row);
        });
    }

    function showTip(index) {
        const text = document.getElementById('tip-text');
        if (!text) return;
        tipIndex = (index + TIPS.length) % TIPS.length;
        text.textContent = TIPS[tipIndex];
    }

    function bindHome() {
        const start = new Date(new Date().getFullYear(), 0, 0);
        showTip(Math.floor((Date.now() - start) / 86400000));
        const next = document.getElementById('tip-next');
        if (next) next.addEventListener('click', () => showTip(tipIndex + 1));

        if (homeAiToggle) {
            homeAiToggle.addEventListener('change', async () => {
                const value = homeAiToggle.checked;
                if (await quickSave({ main_dictation_ai: value }, value ? 'AI Polish is on' : 'AI Polish is off')) {
                    if (mainDictationAiToggle) mainDictationAiToggle.checked = value;
                } else {
                    homeAiToggle.checked = !value;
                }
            });
        }
        if (homeEngineSelect) {
            homeEngineSelect.addEventListener('change', async () => {
                const value = homeEngineSelect.value;
                if (await quickSave({ transcription_engine: value }, value === 'local' ? 'Using Local Whisper' : 'Using Cloud Whisper')) {
                    if (transcriptionEngineSelect) transcriptionEngineSelect.value = value;
                    renderHomeHints();
                } else if (lastConfig) {
                    homeEngineSelect.value = lastConfig.transcription_engine;
                }
            });
        }
        if (homeTriggerSelect) {
            homeTriggerSelect.addEventListener('change', async () => {
                const value = homeTriggerSelect.value;
                if (await quickSave({ dictation_trigger_mode: value }, value === 'hold' ? 'Hold to talk' : 'Press to start, press again to stop')) {
                    if (triggerModeSelect) triggerModeSelect.value = value;
                } else if (lastConfig) {
                    homeTriggerSelect.value = lastConfig.dictation_trigger_mode;
                }
            });
        }

        document.querySelectorAll('[data-theme-choice]').forEach(button => {
            button.addEventListener('click', () => {
                applyLook(button.dataset.themeChoice, null);
                quickSave({ ui_theme: button.dataset.themeChoice });
            });
        });
        document.querySelectorAll('[data-accent-choice]').forEach(button => {
            button.addEventListener('click', () => {
                applyLook(null, button.dataset.accentChoice);
                quickSave({ ui_accent: button.dataset.accentChoice });
            });
        });
        applyLook(null, null);

        document.querySelectorAll('.share-copy').forEach(button => {
            button.addEventListener('click', async () => {
                const message = `I type with my voice in any app using VoiceFlow. It's free and private: ${WEBSITE_URL}`;
                showToast(await copyText(message) ? 'Invite copied. Paste it in a chat or email!' : 'Could not copy');
            });
        });
        ['check-updates-btn', 'about-check-updates'].forEach(id => {
            const button = document.getElementById(id);
            if (button) button.addEventListener('click', () => checkAppUpdates(true));
        });

    }

    function formatHotkey(keys) {
        const isMac = /Mac/i.test(navigator.platform || navigator.userAgent);
        const names = { alt: 'Alt', shift: 'Shift', ctrl: 'Ctrl', cmd: isMac ? 'Cmd' : 'Win', space: 'Space' };
        return keys.map(k => names[k] || String(k).toUpperCase()).join(' + ');
    }

    function updateHotkeyLabels(keys) {
        mainHotkeyKeys = keys.slice(0, 2);
        const label = formatHotkey(mainHotkeyKeys);
        document.querySelectorAll('.main-hotkey-label').forEach(el => { el.textContent = label; });
        const practiceBox = document.getElementById('practice-dictation-box');
        if (practiceBox) practiceBox.placeholder = `Click here, then hold ${label} to dictate your first test sentence...`;
    }

    function updateContextHotkeyLabels(keys) {
        const label = formatHotkey(keys.slice(0, 2));
        document.querySelectorAll('.context-hotkey-label').forEach(el => { el.textContent = label; });
    }

    function loadHotkeyConfig() {
        apiFetch('/api/status')
            .then(r => r.json())
            .then(data => {
                if (data.hotkey && data.hotkey.length >= 2) {
                    hotkey1.value = data.hotkey[0];
                    hotkey2.value = data.hotkey[1];
                    updateHotkeyLabels(data.hotkey);
                }
                if (data.context_hotkey && data.context_hotkey.length >= 2 && contextHotkey1) {
                    contextHotkey1.value = data.context_hotkey[0];
                    contextHotkey2.value = data.context_hotkey[1];
                    updateContextHotkeyLabels(data.context_hotkey);
                }
                if (data.api_key !== undefined) {
                    apiKey.value = data.api_key;
                }
                apiKeyConfigured = Boolean(data.api_key_configured);
                if (apiKey) apiKey.placeholder = apiKeyConfigured ? 'Key saved — enter a new key to replace it' : 'gsk_...';
                if (clearApiKey) clearApiKey.hidden = !apiKeyConfigured;

                if (data.run_at_startup !== undefined && startupToggle) {
                    startupToggle.checked = data.run_at_startup;
                }
                if (data.use_local_llm !== undefined && localLlmToggle) {
                    localLlmToggle.checked = data.use_local_llm;
                }
                if (localAiProvider && data.local_ai_provider) {
                    localAiProvider.value = data.local_ai_provider;
                    localAiUrl.value = data.local_ai_url || '';
                    localAiModel.value = data.local_ai_model || '';
                    localAiKey.value = '';
                    localAiKey.placeholder = data.local_ai_api_key_configured
                        ? 'Saved (enter a new key to replace it)'
                        : 'Leave empty for Ollama and LM Studio';
                    updateLocalAiUi();
                }
                if (data.transcription_engine !== undefined && transcriptionEngineSelect) {
                    transcriptionEngineSelect.value = data.transcription_engine;
                }
                if (data.custom_vocabulary !== undefined && customVocabulary) {
                    customVocabulary.value = data.custom_vocabulary;
                }
                if (data.writing_style !== undefined && writingStyleSelect) {
                    writingStyleSelect.value = data.writing_style;
                }
                if (data.text_replacements !== undefined && textReplacements) {
                    textReplacements.value = data.text_replacements;
                }
                if (data.voice_snippets !== undefined && voiceSnippets) {
                    voiceSnippets.value = data.voice_snippets;
                }
                if (data.output_mode !== undefined && outputModeSelect) {
                    outputModeSelect.value = data.output_mode;
                }
                if (data.app_aware_formatting !== undefined && appAwareToggle) {
                    appAwareToggle.checked = data.app_aware_formatting;
                }
                if (data.dictation_trigger_mode !== undefined && triggerModeSelect) {
                    triggerModeSelect.value = data.dictation_trigger_mode;
                }
                if (data.silence_auto_stop !== undefined && silenceAutoStopToggle) {
                    silenceAutoStopToggle.checked = data.silence_auto_stop;
                }
                if (recordingSoundsToggle) recordingSoundsToggle.checked = data.recording_sounds !== false;
                updateRecordingHelp(data.last_notice);
                if (data.silence_timeout_seconds !== undefined && silenceTimeoutSelect) {
                    silenceTimeoutSelect.value = String(data.silence_timeout_seconds);
                }
                if (data.history_retention_days !== undefined && historyRetentionSelect) {
                    historyRetentionSelect.value = String(data.history_retention_days);
                }
                if (data.main_dictation_ai !== undefined && mainDictationAiToggle) {
                    mainDictationAiToggle.checked = data.main_dictation_ai;
                }
                if (data.dictation_language !== undefined && languageSelect) {
                    languageSelect.value = data.dictation_language;
                }
                if (data.context_prompt !== undefined && contextPrompt) {
                    contextPrompt.value = data.context_prompt;

                    if (resetContextPromptBtn) {
                        resetContextPromptBtn.onclick = function(e) {
                            e.preventDefault();
                            contextPrompt.value = data.default_context_prompt;
                        };
                    }
                }
                if (data.ai_presets !== undefined) {
                    presetsData = data.ai_presets;
                    renderPresets();
                }
                renderPlatformIssues(data.platform_issues);
                if (Array.isArray(data.writing_profiles)) {
                    profilesData = data.writing_profiles;
                    renderProfiles();
                }
                if (onboardingModal && data.onboarding_complete === false) {
                    onboardingModal.hidden = false;
                }
                // A copy: the profile editor changes profilesData before it is saved.
                lastConfig = Object.assign({}, data, { writing_profiles: (data.writing_profiles || []).slice() });
                applyLook(data.ui_theme, data.ui_accent);
                renderHomeHints();
                renderChecklist();
            })
            .catch(() => {});
    }

    function saveHotkeyConfig() {
        const k1 = hotkey1.value || 'alt';
        const k2 = hotkey2.value || 'shift';
        if (k1 === k2) {
            showToast('Keys must be different');
            return;
        }
        const ck1 = contextHotkey1 ? contextHotkey1.value : 'ctrl';
        const ck2 = contextHotkey2 ? contextHotkey2.value : 'shift';
        const key = apiKey.value.trim();
        const runAtStartup = startupToggle ? startupToggle.checked : true;
        const useLocalLlm = localLlmToggle ? localLlmToggle.checked : false;
        const transcriptionEngine = transcriptionEngineSelect ? transcriptionEngineSelect.value : "local";
        const customVocab = customVocabulary ? customVocabulary.value : "";
        const writingStyle = writingStyleSelect ? writingStyleSelect.value : "natural";
        const replacements = textReplacements ? textReplacements.value : "";
        const snippets = voiceSnippets ? voiceSnippets.value : "";
        const outputMode = outputModeSelect ? outputModeSelect.value : "type";
        const appAwareFormatting = appAwareToggle ? appAwareToggle.checked : true;
        const triggerMode = triggerModeSelect ? triggerModeSelect.value : "hold";
        const silenceAutoStop = silenceAutoStopToggle ? silenceAutoStopToggle.checked : true;
        const silenceTimeoutSeconds = silenceTimeoutSelect ? Number(silenceTimeoutSelect.value) : 3;
        const historyRetentionDays = historyRetentionSelect ? Number(historyRetentionSelect.value) : 30;
        const mainDictationAi = mainDictationAiToggle ? mainDictationAiToggle.checked : false;
        const lang = languageSelect ? languageSelect.value : "auto";
        const cp = contextPrompt ? contextPrompt.value : "";

        const shortcutId = (keys) => keys.map(k => String(k).toLowerCase()).sort().join('+');
        if (shortcutId([k1, k2]) === shortcutId([ck1, ck2])) {
            showToast('Dictation and context shortcuts must be different');
            return;
        }
        const reservedShortcuts = new Set([
            shortcutId([k1, k2]),
            shortcutId([ck1, ck2])
        ]);
        const usedPresetShortcuts = new Set();

        for (const preset of presetsData) {
            const keys = preset.hotkeys || [];
            if (keys.length < 2 || keys[0] === keys[1]) {
                showToast(`Choose two different keys for "${preset.name}"`);
                return;
            }
            if (/Windows/i.test(navigator.userAgent) && keys.includes('cmd')) {
                showToast(`Use Ctrl, Alt, Shift, or Space for "${preset.name}" on Windows`);
                return;
            }
            const id = shortcutId(keys);
            if (reservedShortcuts.has(id)) {
                showToast(`"${preset.name}" conflicts with a dictation shortcut`);
                return;
            }
            if (usedPresetShortcuts.has(id)) {
                showToast(`Two AI presets use the same shortcut`);
                return;
            }
            usedPresetShortcuts.add(id);
        }

        const appOwners = {};
        for (const profile of profilesData) {
            if (!String(profile.name || '').trim()) {
                showToast('Give every writing profile a name');
                return;
            }
            for (const app of profile.apps) {
                if (appOwners[app]) {
                    showToast(`${app} is in both "${appOwners[app]}" and "${profile.name}"`);
                    return;
                }
                appOwners[app] = profile.name;
            }
        }

        const configPayload = {
                key1: k1, key2: k2,
                context_key1: ck1,
                context_key2: ck2,
                run_at_startup: runAtStartup,
                use_local_llm: useLocalLlm,
                transcription_engine: transcriptionEngine,
                custom_vocabulary: customVocab,
                writing_style: writingStyle,
                text_replacements: replacements,
                voice_snippets: snippets,
                output_mode: outputMode,
                app_aware_formatting: appAwareFormatting,
                dictation_trigger_mode: triggerMode,
                silence_auto_stop: silenceAutoStop,
                recording_sounds: recordingSoundsToggle ? recordingSoundsToggle.checked : true,
                silence_timeout_seconds: silenceTimeoutSeconds,
                history_retention_days: historyRetentionDays,
                main_dictation_ai: mainDictationAi,
                context_prompt: cp,
                dictation_language: lang,
                ai_presets: presetsData,
                writing_profiles: profilesData
        };
        if (key) configPayload.api_key = key;

        if (localAiProvider) {
            configPayload.local_ai_provider = localAiProvider.value;
            configPayload.local_ai_url = localAiUrl.value.trim();
            configPayload.local_ai_model = localAiModel.value.trim();
            if (localAiKey.value.trim()) configPayload.local_ai_api_key = localAiKey.value.trim();
        }

        apiFetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(configPayload)
        })
        .then(r => r.json())
        .then(data => {
            if (data.ok) {
                if (key) {
                    apiKeyConfigured = true;
                    apiKey.value = '';
                    apiKey.placeholder = 'Key saved — enter a new key to replace it';
                }

                updateHotkeyLabels([k1, k2]);
                updateContextHotkeyLabels([ck1, ck2]);
                // The server normalizes app names; show exactly what was saved.
                loadHotkeyConfig();
                clearDirty();
                showToast('Settings saved');
            } else {
                showToast(data.error || 'Failed to update settings');
            }
        })
        .catch(() => {
            showToast('Failed to update settings');
        });
    }

    function startStatusPolling() {
        pollInterval = setInterval(function() {
            apiFetch('/api/status')
                .then(r => r.json())
                .then(data => {
                    updateStatusUI(data.status);
                    updateRecordingHelp(data.last_notice);
                    // A dictation just finished: refresh the counters and history once.
                    if (lastStatus && lastStatus !== 'idle' && data.status === 'idle') {
                        loadAnalytics();
                        if (!editingHistoryId) loadHistory();
                    }
                    lastStatus = data.status;
                })
                .catch(() => {});
        }, 1000);
    }

    function updateRecordingHelp(notice) {
        const card = document.getElementById('recording-help-card');
        const message = document.getElementById('recording-help-message');
        if (!card || !message) return;
        const text = notice && typeof notice.message === 'string' ? notice.message : '';
        message.textContent = text;
        card.hidden = !text;
    }

    const STATUS_TEXT = {
        listening: ['listening', 'Listening...', 'Listening… let go when you are done'],
        processing: ['processing', 'Processing...', 'Turning your voice into text…'],
        ai_edit: ['ai_edit', 'AI Polish...', 'Polishing with AI…'],
        loading_model: ['loading', 'Loading model...', 'Loading the speech model…']
    };

    function updateStatusUI(status) {
        const [dotClass, label, headline] = STATUS_TEXT[status] || ['', 'Ready', ''];
        statusDot.className = `status-dot${dotClass ? ' ' + dotClass : ''}`;
        statusText.textContent = label;
        document.body.dataset.status = STATUS_TEXT[status] ? status : 'idle';
        if (homeGreeting) homeGreeting.textContent = headline || `${greeting()}! Ready when you are.`;
    }

    function bindEvents() {
        async function saveOwnKey() {
            const key = apiKey ? apiKey.value.trim() : '';
            if (!key) {
                showToast('Paste your Groq API key first');
                if (apiKey) apiKey.focus();
                return;
            }
            if (saveApiKey) saveApiKey.disabled = true;
            try {
                const response = await apiFetch('/api/config', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ api_key: key })
                });
                const data = await response.json();
                if (!response.ok || !data.ok) throw new Error(data.error || 'Could not save key');
                apiKeyConfigured = true;
                apiKey.value = '';
                apiKey.placeholder = 'Key saved — enter a new key to replace it';
                if (clearApiKey) clearApiKey.hidden = false;
                if (lastConfig) lastConfig.api_key_configured = true;
                renderHomeHints();
                renderChecklist();
                showToast('Groq key saved for cloud speech and AI');
            } catch (error) {
                showToast(error.message || 'Could not save key');
            } finally {
                if (saveApiKey) saveApiKey.disabled = false;
            }
        }
        if (saveApiKey) saveApiKey.addEventListener('click', saveOwnKey);
        if (apiKey) apiKey.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                saveOwnKey();
            }
        });
        hotkeySave.addEventListener('click', saveHotkeyConfig);

        if (historyRefresh) historyRefresh.addEventListener('click', loadHistory);
        if (clearApiKey) {
            clearApiKey.addEventListener('click', async () => {
                if (!apiKeyConfigured) {
                    showToast('No API key is saved');
                    return;
                }
                if (!window.confirm('Remove the saved Groq API key from this computer?')) return;
                try {
                    const response = await apiFetch('/api/config', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ clear_api_key: true })
                    });
                    const data = await response.json();
                    if (!response.ok || !data.ok) throw new Error(data.error || 'Could not remove key');
                    apiKeyConfigured = false;
                    apiKey.value = '';
                    apiKey.placeholder = 'gsk_...';
                    clearApiKey.hidden = true;
                    if (lastConfig) lastConfig.api_key_configured = false;
                    renderHomeHints();
                    renderChecklist();
                    showToast('Saved API key removed');
                } catch (error) {
                    showToast(error.message || 'Could not remove key');
                }
            });
        }

        if (localLlmToggle) localLlmToggle.addEventListener('change', updateLocalAiUi);
        if (localAiProvider) localAiProvider.addEventListener('change', updateLocalAiUi);
        if (localAiFind) localAiFind.addEventListener('click', findLocalModels);
        if (localAiTest) localAiTest.addEventListener('click', testLocalAi);

        let micStream = null;
        let micAnimId = null;
        let micAudioContext = null;

        function setWizardStep(stepNumber) {
            document.querySelectorAll('.wizard-step').forEach(s => s.style.display = 'none');
            const target = document.getElementById(`wizard-step-${stepNumber}`);
            if (target) target.style.display = 'block';

            [1, 2, 3].forEach(n => {
                const dot = document.getElementById(`dot-${n}`);
                if (dot) dot.classList.toggle('active', n === stepNumber);
            });

            if (stepNumber === 2) {
                startMicTest();
            } else {
                stopMicTest();
            }
        }

        async function startMicTest() {
            const fill = document.getElementById('mic-meter-fill');
            const icon = document.getElementById('mic-icon-wrapper');
            const label = document.getElementById('mic-status-label');
            if (!fill) return;

            try {
                if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    micAudioContext = new (window.AudioContext || window.webkitAudioContext)();
                    const source = micAudioContext.createMediaStreamSource(micStream);
                    const analyser = micAudioContext.createAnalyser();
                    analyser.fftSize = 256;
                    source.connect(analyser);

                    const dataArray = new Uint8Array(analyser.frequencyBinCount);

                    function pollMic() {
                        analyser.getByteFrequencyData(dataArray);
                        let sum = 0;
                        for (let i = 0; i < dataArray.length; i++) {
                            sum += dataArray[i];
                        }
                        const avg = sum / dataArray.length;
                        const percent = Math.min(100, Math.round((avg / 128) * 100));
                        fill.style.width = `${percent}%`;

                        if (percent > 10) {
                            if (icon) icon.classList.add('active');
                            if (label) label.textContent = 'Voice detected! Microphone is working.';
                        } else {
                            if (icon) icon.classList.remove('active');
                        }
                        micAnimId = requestAnimationFrame(pollMic);
                    }
                    pollMic();
                } else {
                    if (label) label.textContent = 'This window cannot test the microphone. Continue to try dictation, or check your system microphone settings.';
                    fill.style.width = '0%';
                }
            } catch (e) {
                stopMicTest();
                if (label) label.textContent = 'Microphone test unavailable. Check microphone permission and your input device, then try dictation.';
                fill.style.width = '0%';
            }
        }

        function stopMicTest() {
            if (micAnimId) {
                cancelAnimationFrame(micAnimId);
                micAnimId = null;
            }
            if (micStream) {
                micStream.getTracks().forEach(t => t.stop());
                micStream = null;
            }
            if (micAudioContext) {
                micAudioContext.close().catch(() => {});
                micAudioContext = null;
            }
            const fill = document.getElementById('mic-meter-fill');
            if (fill) fill.style.width = '0%';
            const icon = document.getElementById('mic-icon-wrapper');
            if (icon) icon.classList.remove('active');
        }

        const showTourButton = document.getElementById('show-tour-btn');
        if (showTourButton && onboardingModal) {
            showTourButton.addEventListener('click', () => {
                onboardingModal.hidden = false;
                setWizardStep(1);
            });
        }

        const next1 = document.getElementById('wizard-next-1');
        if (next1) next1.addEventListener('click', () => setWizardStep(2));

        const prev2 = document.getElementById('wizard-prev-2');
        if (prev2) prev2.addEventListener('click', () => setWizardStep(1));

        const next2 = document.getElementById('wizard-next-2');
        if (next2) next2.addEventListener('click', () => setWizardStep(3));

        const prev3 = document.getElementById('wizard-prev-3');
        if (prev3) prev3.addEventListener('click', () => setWizardStep(2));

        if (onboardingFinish) {
            onboardingFinish.addEventListener('click', async () => {
                stopMicTest();
                try {
                    const response = await apiFetch('/api/config', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ onboarding_complete: true })
                    });
                    const data = await response.json();
                    if (!response.ok || !data.ok) throw new Error(data.error || 'Setup failed');
                    onboardingModal.hidden = true;
                    showToast(`Welcome to VoiceFlow Desk! Hold ${formatHotkey(mainHotkeyKeys)} to dictate anytime.`);
                } catch (error) {
                    showToast(error.message || 'Could not finish setup');
                }
            });
        }
        if (historyClear) {
            historyClear.addEventListener('click', async () => {
                if (!window.confirm('Permanently delete all local transcript history and recovery audio?')) return;
                try {
                    const response = await apiFetch('/api/history', { method: 'DELETE' });
                    const data = await response.json();
                    if (!response.ok || !data.ok) throw new Error(data.error || 'Clear failed');
                    historyData = [];
                    renderHistory();
                    loadAnalytics();
                    showToast(`Deleted ${data.deleted} history item${data.deleted === 1 ? '' : 's'}`);
                } catch (error) {
                    showToast(error.message || 'Could not clear history');
                }
            });
        }
        if (historySearch) {
            historySearch.addEventListener('input', () => {
                clearTimeout(historySearchTimer);
                historySearchTimer = setTimeout(loadHistory, 250);
            });
        }
        if (copyLastTranscript) {
            copyLastTranscript.addEventListener('click', async () => {
                const latest = historyData.find(item => historyItemText(item));
                if (latest && await copyText(historyItemText(latest))) {
                    showToast('Latest transcript copied');
                } else {
                    showToast('There is no transcript to copy yet');
                }
            });
        }
        if (historyList) {
            historyList.addEventListener('click', async event => {
                const card = event.target.closest('.history-item');
                if (!card) return;
                const item = historyData.find(entry => entry.id === card.dataset.historyId);
                if (!item) return;

                if (event.target.closest('.history-fix')) {
                    editingHistoryId = item.id;
                    editingDraft = historyItemText(item);
                    renderHistory();
                    return;
                }

                if (event.target.closest('.history-cancel')) {
                    editingHistoryId = null;
                    renderHistory();
                    return;
                }

                if (event.target.closest('.history-save')) {
                    const saveButton = event.target.closest('.history-save');
                    saveButton.disabled = true;
                    try {
                        const response = await apiFetch(`/api/history/${encodeURIComponent(item.id)}/correct`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ text: editingDraft })
                        });
                        const data = await response.json();
                        if (!response.ok || !data.ok) throw new Error(data.error || 'Could not save the fix');
                        historyData = historyData.map(entry => entry.id === item.id ? data.item : entry);
                        editingHistoryId = null;
                        if (data.suggestions && data.suggestions.length) historySuggestions[item.id] = data.suggestions;
                        renderHistory();
                        showToast('Transcript fixed');
                    } catch (error) {
                        saveButton.disabled = false;
                        showToast(error.message || 'Could not save the fix');
                    }
                    return;
                }

                if (event.target.closest('.history-suggestions-dismiss')) {
                    delete historySuggestions[item.id];
                    renderHistory();
                    return;
                }

                const addSuggestion = event.target.closest('.history-suggestion-add');
                if (addSuggestion) {
                    const suggestion = (historySuggestions[item.id] || [])[Number(addSuggestion.dataset.index)];
                    if (!suggestion) return;
                    addSuggestion.disabled = true;
                    try {
                        const response = await apiFetch('/api/replacements', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(suggestion)
                        });
                        const data = await response.json();
                        if (!response.ok || !data.ok) throw new Error(data.error || 'Could not add the replacement');
                        if (textReplacements) textReplacements.value = data.text_replacements;
                        historySuggestions[item.id] = historySuggestions[item.id].filter(entry => entry !== suggestion);
                        renderHistory();
                        showToast(data.added
                            ? `Added: ${suggestion.spoken} → ${suggestion.replacement}`
                            : `A replacement for "${suggestion.spoken}" already exists`);
                    } catch (error) {
                        addSuggestion.disabled = false;
                        showToast(error.message || 'Could not add the replacement');
                    }
                    return;
                }

                if (event.target.closest('.history-copy')) {
                    if (await copyText(historyItemText(item))) showToast('Transcript copied');
                    else showToast('Failed to copy transcript');
                }

                if (event.target.closest('.history-retry')) {
                    const retryButton = event.target.closest('.history-retry');
                    retryButton.disabled = true;
                    retryButton.textContent = 'Retrying…';
                    try {
                        const response = await apiFetch(`/api/history/${encodeURIComponent(item.id)}/retry`, { method: 'POST' });
                        const data = await response.json();
                        if (!response.ok || !data.ok) throw new Error(data.error || data.item?.error_message || 'Retry failed');
                        await loadHistory();
                        loadAnalytics();
                        showToast('Transcript recovered');
                    } catch (error) {
                        await loadHistory();
                        showToast(error.message || 'Could not recover transcript');
                    }
                }

                if (event.target.closest('.history-delete')) {
                    if (!window.confirm('Delete this transcript from local history?')) return;
                    try {
                        const response = await apiFetch(`/api/history/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
                        const data = await response.json();
                        if (!response.ok || !data.ok) throw new Error(data.error || 'Delete failed');
                        historyData = historyData.filter(entry => entry.id !== item.id);
                        renderHistory();
                        loadAnalytics();
                        showToast('Transcript deleted');
                    } catch (error) {
                        showToast(error.message || 'Could not delete transcript');
                    }
                }
            });
        }

        if (historyList) {
            historyList.addEventListener('input', event => {
                if (event.target.classList.contains('history-edit')) editingDraft = event.target.value;
            });
        }

        if (addProfileBtn) {
            addProfileBtn.addEventListener('click', () => {
                profilesData.push({
                    id: 'profile_' + Date.now(),
                    name: 'New profile',
                    apps: [],
                    writing_style: 'default',
                    ai_polish: 'default',
                    instructions: ''
                });
                renderProfiles();
                markDirty('settings-ai');
                loadOpenApps();
                const names = profilesContainer.querySelectorAll('.preset-title-input');
                if (names.length) names[names.length - 1].select();
            });
        }

        if (profilesContainer) {
            const updateField = event => {
                const card = event.target.closest('.profile-card');
                const field = event.target.dataset.field;
                if (!card || !field) return;
                profilesData[Number(card.dataset.idx)][field] = event.target.value;
            };
            profilesContainer.addEventListener('input', updateField);
            profilesContainer.addEventListener('change', updateField);

            profilesContainer.addEventListener('click', event => {
                const card = event.target.closest('.profile-card');
                if (!card) return;
                const profile = profilesData[Number(card.dataset.idx)];

                if (event.target.closest('.profile-remove')) {
                    profilesData.splice(Number(card.dataset.idx), 1);
                    renderProfiles();
                    markDirty('settings-ai');
                    return;
                }

                const chipRemove = event.target.closest('.app-chip-remove');
                if (chipRemove) {
                    profile.apps = profile.apps.filter(app => app !== chipRemove.dataset.app);
                    renderProfiles();
                    markDirty('settings-ai');
                    return;
                }

                if (event.target.closest('.profile-app-add')) {
                    const typed = card.querySelector('.profile-app-input').value;
                    const picked = card.querySelector('.profile-app-select').value;
                    const app = normalizeAppName(typed || picked);
                    if (!app) {
                        showToast('Choose an open app or type its name');
                        return;
                    }
                    const owner = profilesData.find(other => other.apps.includes(app));
                    if (owner) {
                        showToast(owner === profile ? `${app} is already in this profile` : `${app} is already in "${owner.name}"`);
                        return;
                    }
                    profile.apps.push(app);
                    renderProfiles();
                    markDirty('settings-ai');
                }
            });
        }

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') loadOpenApps();
        });

        if (addPresetBtn) {
            addPresetBtn.addEventListener('click', (e) => {
                e.preventDefault();
                presetsData.push({
                    id: 'preset_' + Date.now(),
                    name: 'New Polish Preset',
                    hotkeys: ['ctrl', 'space'],
                    prompt: 'Fix grammar and structural errors in the following text.'
                });
                renderPresets();
            });
        }

        if (presetsContainer) {
            presetsContainer.addEventListener('input', (e) => {
                const idx = e.target.getAttribute('data-idx');
                if (idx === null) return;
                if (e.target.classList.contains('preset-title-input')) {
                    presetsData[idx].name = e.target.value;
                } else if (e.target.classList.contains('preset-prompt-input')) {
                    presetsData[idx].prompt = e.target.value;
                } else if (e.target.classList.contains('p-key-1')) {
                    presetsData[idx].hotkeys[0] = e.target.value;
                } else if (e.target.classList.contains('p-key-2')) {
                    presetsData[idx].hotkeys[1] = e.target.value;
                }
            });

            presetsContainer.addEventListener('click', (e) => {
                if (e.target.classList.contains('remove-preset-btn')) {
                    const idx = e.target.getAttribute('data-idx');
                    presetsData.splice(idx, 1);
                    renderPresets();
                }
            });
        }

        window.addEventListener('beforeunload', function() {
            if (pollInterval) clearInterval(pollInterval);
        });

        // File Upload Handlers
        const dropZone = document.getElementById('drop-zone');
        const fileInput = document.getElementById('file-upload');
        const uploadStatus = document.getElementById('upload-status');
        const transcriptContainer = document.getElementById('transcript-container');
        const transcriptResult = document.getElementById('transcript-result');
        const uploadStatusText = document.getElementById('upload-status-text');

        window.copyTranscript = async function() {
            if (transcriptResult && transcriptResult.value) {
                if (await copyText(transcriptResult.value)) {
                    showToast('Transcript copied to clipboard!');
                } else {
                    showToast('Failed to copy');
                }
            }
        };

        if (dropZone) {
            ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
                dropZone.addEventListener(eventName, preventDefaults, false);
            });

            function preventDefaults(e) {
                e.preventDefault();
                e.stopPropagation();
            }

            ['dragenter', 'dragover'].forEach(eventName => {
                dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'), false);
            });

            ['dragleave', 'drop'].forEach(eventName => {
                dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'), false);
            });

            dropZone.addEventListener('drop', handleDrop, false);
            if(fileInput) {
                fileInput.addEventListener('change', function() {
                    if(this.files.length) handleFiles(this.files);
                });
            }

            function handleDrop(e) {
                let dt = e.dataTransfer;
                let files = dt.files;
                handleFiles(files);
            }

            function handleFiles(files) {
                if (!files.length) return;
                uploadFile(files[0]);
            }

            function uploadFile(file) {
                uploadStatus.style.display = 'flex';
                if(uploadStatusText) uploadStatusText.innerText = `Processing ${file.name}... this may take a few minutes for long audio.`;
                transcriptContainer.style.display = 'none';

                let formData = new FormData();
                formData.append('file', file);

                apiFetch('/api/transcribe_file', {
                    method: 'POST',
                    body: formData
                })
                .then(response => response.json())
                .then(data => {
                    if (data.ok) {
                        uploadStatus.style.display = 'none';
                        transcriptContainer.style.display = 'block';
                        transcriptResult.value = data.text;
                        loadHistory();
                        loadAnalytics();
                    } else {
                        if(uploadStatusText) uploadStatusText.innerText = 'Error: ' + data.error;
                    }
                })
                .catch(error => {
                    if(uploadStatusText) uploadStatusText.innerText = 'Error: ' + error.message;
                });
            }
        }
    }

    // ----------------------------------------------------------------- Local AI

    function updateLocalAiUi() {
        if (!localAiBlock) return;
        localAiBlock.hidden = !(localLlmToggle && localLlmToggle.checked);
        localAiUrl.placeholder = LOCAL_AI_DEFAULT_URLS[localAiProvider.value] || '';
        localAiModel.placeholder = localAiProvider.value === 'ollama' ? 'llama3' : 'the model loaded in your AI program';
    }

    function localAiPayload() {
        const payload = { provider: localAiProvider.value, url: localAiUrl.value.trim(), model: localAiModel.value.trim() };
        if (localAiKey.value.trim()) payload.api_key = localAiKey.value.trim();
        return payload;
    }

    function setLocalAiStatus(text, tone) {
        localAiStatus.textContent = text;
        localAiStatus.className = `setting-help ${tone || ''}`;
    }

    async function postLocalAi(path) {
        const response = await apiFetch(path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(localAiPayload())
        });
        return response.json();
    }

    async function findLocalModels() {
        setLocalAiStatus('Looking for models…');
        try {
            const data = await postLocalAi('/api/local_ai/models');
            if (!data.ok) return setLocalAiStatus(data.error || 'Could not reach the local AI program', 'error');
            localAiModels.innerHTML = '';
            data.models.forEach(name => {
                const option = document.createElement('option');
                option.value = name;
                localAiModels.appendChild(option);
            });
            if (!data.models.length) return setLocalAiStatus('Connected, but no models are installed yet. Download one in your AI program.', 'error');
            if (!localAiModel.value.trim() || !data.models.includes(localAiModel.value.trim())) {
                localAiModel.value = data.models[0];
                markDirty('settings-ai');
            }
            setLocalAiStatus(`Found ${data.models.length} model${data.models.length === 1 ? '' : 's'}: ${data.models.slice(0, 6).join(', ')}${data.models.length > 6 ? '…' : ''}. Pick one, then press Apply Settings.`, 'ok');
        } catch (error) {
            setLocalAiStatus('Could not reach the local AI program', 'error');
        }
    }

    async function testLocalAi() {
        setLocalAiStatus('Testing… (the first answer can take a while while the model loads)');
        try {
            const data = await postLocalAi('/api/local_ai/test');
            if (!data.ok) return setLocalAiStatus(data.error || 'The test failed', 'error');
            setLocalAiStatus(`It works! The model answered in ${data.seconds} s. Press Apply Settings to save.`, 'ok');
        } catch (error) {
            setLocalAiStatus('The test failed', 'error');
        }
    }

    // ------------------------------------------------------------- updates

    function showUpdateBanner(version, url) {
        const banner = document.getElementById('update-banner');
        const versionSpan = document.getElementById('update-version');
        const link = document.getElementById('update-link');
        if (banner && versionSpan && link) {
            versionSpan.textContent = version;
            link.href = url || 'https://github.com/HafizMuhammadShah42895/VoiceFlow/releases';
            banner.style.display = 'block';
        }
    }

    function checkAppUpdates(manual = false) {
        if (manual) showToast('Checking for updates…');
        apiFetch('/api/check_update')
            .then(r => r.json())
            .then(data => {
                if (manual && (!data || !data.ok)) {
                    showToast('Could not check for updates');
                } else if (manual && !data.update_available) {
                    showToast(`VoiceFlow Desk ${data.current_version} is up to date`);
                }
                if (data && data.ok && data.update_available) {
                    showUpdateBanner(data.latest_version, data.release_url);
                }
            })
            .catch(() => {
                if (manual) showToast('Could not check for updates');
            });
    }

    window.checkAppUpdates = checkAppUpdates;

    window.switchToMini = function() {
        if (window.pywebview && window.pywebview.api) {
            window.pywebview.api.switch_to_mini();
        } else {
            console.log("PyWebView API not available.");
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
