import { csv, summarizeSubmissions } from './model.js';

const $ = id => document.getElementById(id);
const format = value => new Intl.NumberFormat('en').format(value);
const state = { analytics: null, rows: [], range: null, params: null, page: 1, nextPage: null, chart: 'visits', connected: false, controller: null, version: 0 };
const pageSize = 50;
let authMode = 'access';
let preview = false;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function status(id, message, kind = '') {
  $(id).textContent = message;
  $(id).className = kind;
}

async function request(path, signal) {
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', signal });
  if (response.status === 401 && authMode === 'password') { window.location.replace('/login'); throw new Error('Sign in again to continue.'); }
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Your sign-in may have expired. Reload this page to sign in again.');
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'This request could not be completed.');
  return body;
}

function parameters() {
  const params = new URLSearchParams({ period: $('period').value });
  if ($('period').value === 'custom') {
    if (!$('from').value || !$('to').value) throw new Error('Choose both dates, then select Apply.');
    const from = new Date(`${$('from').value}T00:00:00Z`);
    const to = new Date(`${$('to').value}T00:00:00Z`);
    if (+to < +from || +to - +from >= 31 * 86400000) throw new Error('Choose up to 31 days, with the end date after the start date.');
    params.set('from', $('from').value);
    params.set('to', $('to').value);
  }
  return params;
}

function rankings(id, entries, empty) {
  $(id).replaceChildren();
  if (!entries?.length) { $(id).append(node('p', empty, 'empty')); return; }
  for (const entry of entries) {
    const row = node('div', undefined, 'ranking-row');
    row.append(node('span', entry.label), node('strong', format(entry.count)));
    $(id).append(row);
  }
}

function renderChart() {
  const summary = state.range ? summarizeSubmissions(state.rows, state.range) : null;
  const tallyAvailable = state.connected;
  const daily = state.chart === 'visits' ? state.analytics?.daily : tallyAvailable ? summary?.daily : null;
  const key = state.chart === 'visits' ? 'visits' : 'requests';
  $('chart').replaceChildren();
  if (!daily?.length) { $('chart').append(node('p', 'Connect this data source to see daily activity.', 'empty')); }
  else {
    const width = 640, height = 225, left = 38, top = 15, bottom = 37;
    const max = Math.max(1, ...daily.map(row => row[key]));
    const plotWidth = width - left - 8, plotHeight = height - bottom - top;
    const svgNode = (tag, attributes, text) => {
      const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      if (text !== undefined) element.textContent = text;
      return element;
    };
    const svg = svgNode('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `Daily ${key}, UTC. Exact numbers are in the daily numbers table.` });
    for (let i = 0; i <= 3; i++) {
      const y = top + plotHeight * i / 3;
      svg.append(svgNode('line', { x1: left, x2: width, y1: y, y2: y, class: 'gridline' }));
      svg.append(svgNode('text', { x: left - 9, y: y + 4, 'text-anchor': 'end', class: 'axis-label' }, format(Math.ceil(max * (1 - i / 3)))));
    }
    const step = plotWidth / daily.length;
    daily.forEach((row, index) => {
      const barHeight = row[key] / max * plotHeight;
      const bar = svgNode('rect', { x: left + index * step + step * .2, y: top + plotHeight - barHeight, width: Math.max(2, step * .6), height: barHeight, rx: 3, class: 'chart-bar' });
      bar.append(svgNode('title', {}, `${row.date}: ${format(row[key])} ${key}`));
      svg.append(bar);
      if (index === 0 || index === daily.length - 1 || (daily.length > 6 && index === Math.floor(daily.length / 2))) {
        svg.append(svgNode('text', { x: left + index * step + step / 2, y: height - 10, 'text-anchor': 'middle', class: 'axis-label' }, row.date.slice(5)));
      }
    });
    $('chart').append(svg);
    if (daily.every(row => !row[key])) $('chart').append(node('p', 'No activity recorded in this date range.', 'footnote'));
  }
  $('daily-rows').replaceChildren();
  const visits = new Map((state.analytics?.daily || []).map(row => [row.date, row.visits]));
  for (const day of summary?.daily || state.analytics?.daily || []) {
    const row = node('tr');
    const requests = summary?.daily.find(item => item.date === day.date)?.requests;
    row.append(node('td', day.date), node('td', state.analytics ? format(visits.get(day.date) || 0) : '—'), node('td', tallyAvailable ? `${format(requests || 0)}${state.nextPage ? '+' : ''}` : '—'));
    $('daily-rows').append(row);
  }
}

function filteredRows() {
  const query = $('search').value.trim().toLowerCase();
  const platform = $('platform-filter').value;
  return state.rows.filter(row => row.email.toLowerCase().includes(query) && (platform === 'all' || row.platform === platform)).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

function renderRequests() {
  const rows = filteredRows();
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  state.page = Math.max(1, Math.min(state.page, pages));
  $('email-rows').replaceChildren();
  for (const item of rows.slice((state.page - 1) * pageSize, state.page * pageSize)) {
    const row = node('tr');
    const platform = node('td');
    platform.append(node('span', item.platform, 'platform-tag'));
    row.append(node('td', item.email || 'No email recorded'), platform, node('td', item.submittedAt.replace('T', ' ').slice(0, 16)));
    $('email-rows').append(row);
  }
  if (!rows.length) {
    const row = node('tr');
    const cell = node('td', state.connected ? (state.rows.length ? 'No requests match your filters.' : 'No email requests in this date range.') : 'Email requests are not connected.', 'empty');
    cell.colSpan = 3; row.append(cell); $('email-rows').append(row);
  }
  $('request-count').textContent = state.connected ? `${format(rows.length)} matching · ${format(state.rows.length)} loaded${state.nextPage ? ' · more available' : ''}` : 'No data loaded';
  $('page-label').textContent = `Page ${state.page} of ${pages}`;
  $('previous').disabled = state.page === 1;
  $('next').disabled = state.page === pages;
  $('export').disabled = !rows.length;
  $('export').textContent = state.nextPage ? 'Export loaded CSV ↗' : 'Export CSV ↗';
}

function renderTally() {
  if (!state.range) {
    $('platforms').replaceChildren(node('p', 'Email requests are unavailable. Check the connection status above.', 'empty'));
    renderRequests(); renderChart(); return;
  }
  const summary = summarizeSubmissions(state.rows, state.range);
  const suffix = state.nextPage ? '+' : '';
  $('requests').textContent = state.connected ? format(summary.requests) + suffix : '—';
  $('emails').textContent = state.connected ? format(summary.uniqueEmails) + suffix : '—';
  $('platforms').replaceChildren();
  if (!state.connected) $('platforms').append(node('p', 'Connect email requests to see the platform breakdown.', 'empty'));
  else for (const [platform, count] of Object.entries(summary.platforms)) {
    if (platform === 'Unknown' && !count) continue;
    const row = node('div', undefined, 'platform-row'), line = node('div', undefined, 'platform-line');
    line.append(node('span', platform), node('strong', format(count)));
    const track = node('div', undefined, 'track');
    // Inline styles are deliberately avoided; SVG widths work with strict CSP.
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 6'); svg.setAttribute('width', '100%'); svg.setAttribute('height', '6'); svg.setAttribute('preserveAspectRatio', 'none');
    const rect = document.createElementNS(svg.namespaceURI, 'rect');
    rect.setAttribute('width', summary.requests ? count / summary.requests * 100 : 0); rect.setAttribute('height', 6); rect.setAttribute('fill', { Windows: '#95efd3', Linux: '#8ca9e4', macOS: '#b5a4d9', Unknown: '#9cabb5' }[platform]);
    svg.append(rect); track.append(svg); row.append(line, track); $('platforms').append(row);
  }
  $('partial-notice').hidden = !state.nextPage;
  $('partial-notice').textContent = 'More requests are available. These figures cover the loaded requests only. Select “Load more requests” to include the next page.';
  $('load-more').hidden = !state.nextPage;
  renderRequests(); renderChart();
}

async function loadRequests(params, version, page = 1) {
  $('load-more').disabled = true;
  try {
    params = new URLSearchParams(params); params.set('page', page);
    const result = await request(`/api/submissions?${params}`, state.controller.signal);
    if (version !== state.version) return;
    state.range = result.range;
    const byId = new Map(state.rows.map(row => [row.id, row]));
    for (const row of result.rows) byId.set(row.id, row);
    state.rows = [...byId.values()];
    state.connected = true; state.nextPage = result.nextPage;
    status('tally-status', `Email requests: connected${state.nextPage ? ' · more available' : ''}`, 'connected');
    renderTally();
  } catch (error) {
    if (error.name !== 'AbortError' && version === state.version) {
      status('tally-status', `Email requests: ${error.message}`, 'failed');
      if (!state.connected) renderTally();
    }
  } finally { if (version === state.version) $('load-more').disabled = false; }
}

async function refresh() {
  let params;
  try { params = parameters(); $('range-error').hidden = true; } catch (error) { $('range-error').textContent = error.message; $('range-error').hidden = false; return; }
  state.controller?.abort(); state.controller = new AbortController();
  params.set('asOf', new Date().toISOString()); state.params = params;
  const version = ++state.version;
  state.rows = []; state.nextPage = null; state.connected = false; state.analytics = null; state.range = null; state.page = 1;
  for (const id of ['visits', 'pageviews', 'requests', 'emails']) $(id).textContent = '—';
  $('export').disabled = true; $('refresh').disabled = true; $('load-more').hidden = true; $('partial-notice').hidden = true;
  $('email-rows').replaceChildren(); $('email-rows').append(node('tr')); const loadingCell = node('td', 'Loading email requests…', 'empty'); loadingCell.colSpan = 3; $('email-rows').firstChild.append(loadingCell);
  $('platforms').replaceChildren(node('p', 'Loading requests…', 'empty'));
  rankings('top-pages', [], 'Loading pages…'); rankings('referrers', [], 'Loading sources…'); renderChart();
  status('analytics-status', 'Visitor statistics: loading…'); status('tally-status', 'Email requests: loading…');
  const loadAnalytics = async () => {
    try {
      const result = await request(`/api/analytics?${params}`, state.controller.signal);
      if (version !== state.version) return;
      state.range = result.range; state.analytics = result.data;
      $('visits').textContent = format(result.data.visits); $('pageviews').textContent = format(result.data.pageViews);
      status('analytics-status', 'Visitor statistics: connected · estimates', 'connected');
      rankings('top-pages', result.data.pages, 'No page views recorded in this date range.');
      rankings('referrers', result.data.referrers, 'No traffic sources recorded in this date range.'); renderChart();
    } catch (error) {
      if (error.name !== 'AbortError' && version === state.version) {
        status('analytics-status', `Visitor statistics: ${error.message}`, 'failed');
        rankings('top-pages', [], 'Visitor statistics are unavailable.'); rankings('referrers', [], 'Visitor statistics are unavailable.'); renderChart();
      }
    }
  };
  await Promise.allSettled([loadAnalytics(), loadRequests(params, version)]);
  if (version === state.version) { $('refresh').disabled = false; $('updated').textContent = `Last checked ${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`; }
}

$('period').addEventListener('change', () => { $('custom-dates').hidden = $('period').value !== 'custom'; if ($('period').value !== 'custom') refresh(); });
$('range-form').addEventListener('submit', event => { event.preventDefault(); refresh(); });
$('refresh').addEventListener('click', refresh);
for (const id of ['search', 'platform-filter']) $(id).addEventListener(id === 'search' ? 'input' : 'change', () => { state.page = 1; renderRequests(); });
$('previous').addEventListener('click', () => { state.page--; renderRequests(); });
$('next').addEventListener('click', () => { state.page++; renderRequests(); });
$('load-more').addEventListener('click', () => { if (state.nextPage) loadRequests(state.params, state.version, state.nextPage); });
for (const button of document.querySelectorAll('[data-chart]')) button.addEventListener('click', () => { state.chart = button.dataset.chart; for (const other of document.querySelectorAll('[data-chart]')) other.setAttribute('aria-pressed', String(other === button)); renderChart(); });
$('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([csv(filteredRows())], { type: 'text/csv;charset=utf-8' }));
  const link = node('a'); link.href = url; link.download = `voiceflow-requests-${state.range.start.slice(0, 10)}-${state.range.end.slice(0, 10)}.csv`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
const today = new Date().toISOString().slice(0, 10);
for (const id of ['from', 'to']) { $(id).max = today; $(id).value = today; }
$('sign-out').addEventListener('click', async () => {
  if (preview) { window.location.reload(); return; }
  if (authMode !== 'password') { window.location.assign('/cdn-cgi/access/logout'); return; }
  $('sign-out').disabled = true;
  state.controller?.abort();
  try {
    const response = await fetch('/api/logout', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!response.ok) throw new Error('Sign-out could not be completed. Try again.');
    window.location.replace('/login');
  } catch (error) {
    $('session-error').textContent = error.message; $('session-error').hidden = false; $('sign-out').disabled = false;
  }
});
try {
  const session = await request('/api/session');
  authMode = session.authMode || 'access';
  preview = !!session.preview;
  $('owner').textContent = session.email;
  $('preview-notice').hidden = !session.preview;
  if (session.preview) document.querySelector('.badge').textContent = 'Sample preview';
  await refresh();
} catch (error) {
  $('session-error').textContent = error.message; $('session-error').hidden = false;
  $('owner').textContent = 'Sign-in required'; $('refresh').disabled = true;
}
