export class ProviderError extends Error {
  constructor(service, message, code = 'connection') {
    super(message);
    this.service = service;
    this.code = code;
  }
}

import { daysInRange } from '../public/model.js';
export { daysInRange, summarizeSubmissions, csv } from '../public/model.js';

const DAY = 86400000;

export function dateRange(search, now = new Date()) {
  if (search.has('asOf')) {
    const snapshot = new Date(search.get('asOf'));
    if (!Number.isFinite(+snapshot) || +snapshot > +now + 300000) throw new Error('Invalid date snapshot. Check your computer clock and refresh.');
    if (+snapshot < +now) now = snapshot;
  }
  const period = search.get('period') || '7d';
  let start;
  let end;
  const today = now.toISOString().slice(0, 10);
  if (period === 'custom') {
    const from = search.get('from');
    const to = search.get('to');
    if (![from, to].every(value => /^\d{4}-\d{2}-\d{2}$/.test(value || ''))) {
      throw new Error('Choose a valid start and end date.');
    }
    start = new Date(`${from}T00:00:00Z`);
    end = new Date(`${to}T23:59:59.999Z`);
    if (!Number.isFinite(+start) || !Number.isFinite(+end)
        || start.toISOString().slice(0, 10) !== from || end.toISOString().slice(0, 10) !== to) {
      throw new Error('Choose valid calendar dates.');
    }
    if (+end > +now) end = now;
  } else {
    const days = { today: 1, '7d': 7, '30d': 30 }[period];
    if (!days) throw new Error('Choose Today, 7 days, 30 days or a custom range.');
    start = new Date(+new Date(`${today}T00:00:00Z`) - (days - 1) * DAY);
    end = now;
  }
  if (+start > +end || +end - +start >= 31 * DAY) {
    throw new Error('Choose a range of up to 31 days ending no later than today.');
  }
  return { period, start: start.toISOString(), end: end.toISOString(), timezone: 'UTC' };
}

export async function providerJSON(url, options, service, fetcher = fetch) {
  let response;
  // The live Tally read timed out even though the same saved key remained valid.
  // Retry only an idempotent GET transport failure; never repeat credential,
  // rate-limit or query errors, and never follow provider redirects.
  const attempts = (options?.method || 'GET').toUpperCase() === 'GET' ? 2 : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      response = await fetcher(url, {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
      });
      break;
    } catch {
      if (attempt + 1 === attempts) {
        throw new ProviderError(service, `${service} could not be reached. Try again shortly.`);
      }
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }
  if (!response.ok) {
    const code = [401, 403].includes(response.status) ? 'credentials'
      : response.status === 429 ? 'rate_limit' : 'connection';
    const message = code === 'credentials' ? `${service} rejected its API credentials or permissions.`
      : code === 'rate_limit' ? `${service} is temporarily rate-limiting requests. Wait a minute and refresh.`
        : `${service} returned an error. Check its settings and try again.`;
    throw new ProviderError(service, message, code);
  }
  try { return await response.json(); } catch {
    throw new ProviderError(service, `${service} returned an unreadable response.`);
  }
}

export async function analytics(env, range, fetcher = fetch) {
  const service = 'Cloudflare';
  if (!env.CF_ANALYTICS_API_TOKEN) {
    throw new ProviderError(service, 'Save the CF_ANALYTICS_API_TOKEN Worker secret to connect visitor statistics.', 'setup');
  }
  const account = String(env.CLOUDFLARE_ACCOUNT_ID || '');
  const host = String(env.ANALYTICS_HOSTNAME || '');
  const prefix = String(env.ANALYTICS_PATH_PREFIX || '');
  if (!/^[a-f0-9]{32}$/.test(account) || !/^[a-z0-9.-]+$/.test(host)
      || !/^\/[A-Za-z0-9_/-]+$/.test(prefix) || prefix.endsWith('/')) {
    throw new ProviderError(service, 'Check the analytics account, hostname and path prefix settings.', 'setup');
  }
  const literal = JSON.stringify;
  // Account/host/path are server-owned. Never query all sibling GitHub Pages sites.
  // Site ID is deliberately not inferred from a dashboard URL or beacon token.
  const filter = `{datetime_geq:${literal(range.start)},datetime_leq:${literal(range.end)},
    requestHost:${literal(host)},OR:[{requestPath:${literal(prefix)}},{requestPath_like:${literal(`${prefix}/%`)}}]}`;
  const group = 'rumPageloadEventsAdaptiveGroups';
  const query = `{viewer{accounts(filter:{accountTag:${literal(account)}}){
    totals:${group}(limit:1,filter:${filter}){count sum{visits}}
    daily:${group}(limit:31,filter:${filter},orderBy:[date_ASC]){count sum{visits} dimensions{date}}
    pages:${group}(limit:10,filter:${filter},orderBy:[count_DESC]){count dimensions{requestPath}}
    referrers:${group}(limit:10,filter:${filter},orderBy:[count_DESC]){count dimensions{refererHost}}
  }}}`;
  const body = await providerJSON('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CF_ANALYTICS_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  }, service, fetcher);
  if (body.errors?.length) {
    throw new ProviderError(service,
      'Cloudflare could not run the Web Analytics query. Verify Account Analytics: Read access, dataset availability and the selected date range.', 'query');
  }
  const accountData = body.data?.viewer?.accounts?.[0];
  if (!accountData || !Array.isArray(accountData.totals) || !Array.isArray(accountData.daily)
      || !Array.isArray(accountData.pages) || !Array.isArray(accountData.referrers)) {
    throw new ProviderError(service, 'Cloudflare did not return the expected Web Analytics data.', 'query');
  }
  const number = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
  const totals = accountData.totals[0];
  const byDate = new Map(accountData.daily.map(row => [row.dimensions?.date, row]));
  return {
    visits: number(totals?.sum?.visits),
    pageViews: number(totals?.count),
    daily: daysInRange(range).map(date => ({ date,
      visits: number(byDate.get(date)?.sum?.visits), pageViews: number(byDate.get(date)?.count) })),
    pages: accountData.pages.map(row => ({ label: String(row.dimensions?.requestPath || '/'), count: number(row.count) })),
    referrers: accountData.referrers.map(row => ({ label: String(row.dimensions?.refererHost || 'Direct / unknown'), count: number(row.count) })),
    note: 'Visits are Cloudflare estimates, not exact unique people. Only the VoiceFlow Desk website path is included.',
  };
}

export function normalizeSubmission(submission, questions) {
  const active = questions.filter(question => !question.isDeleted);
  const responses = submission.responses || [];
  function answer(question, hiddenField) {
    const response = responses.find(item => item.questionId === question?.id);
    if (!response) return '';
    const raw = response.answer;
    // Tally groups hidden inputs under an untitled question and keys its answer
    // object by field title. Read only the configured platform, never other data.
    if (hiddenField) {
      return raw && typeof raw === 'object' && !Array.isArray(raw)
        && typeof raw[hiddenField] === 'string' ? raw[hiddenField].slice(0, 320) : '';
    }
    const values = (Array.isArray(raw) ? raw : [raw]).map(value => {
      if (typeof value === 'object' && value !== null) return '';
      const field = (question.fields || []).find(item => item.id === value || item.uuid === value);
      return String(field?.value ?? field?.title ?? field?.text ?? value ?? '');
    });
    return String(response.formattedAnswer || values.join(', ')).slice(0, 320);
  }
  const emailQuestion = active.find(question => question.type === 'INPUT_EMAIL');
  const hiddenPlatformQuestion = active.find(question => question.type === 'HIDDEN_FIELDS'
    && question.fields?.some(field => field.title === 'download_platform'));
  const platformQuestion = hiddenPlatformQuestion
    || active.find(question => /^(download_platform|platform)$/i.test(question.title || ''))
    || active.find(question => /operating system|platform|\bos\b/i.test(question.title || ''));
  const value = answer(platformQuestion, hiddenPlatformQuestion ? 'download_platform' : null).trim();
  const platform = /windows/i.test(value) ? 'Windows' : /linux/i.test(value) ? 'Linux'
    : /mac|apple|osx/i.test(value) ? 'macOS' : 'Unknown';
  const submitted = new Date(submission.submittedAt || '');
  return { id: String(submission.id), email: answer(emailQuestion).trim(), platform,
    submittedAt: Number.isFinite(+submitted) ? submitted.toISOString() : '' };
}

export async function submissionsPage(env, range, page = 1, fetcher = fetch) {
  const service = 'Tally';
  if (!env.TALLY_API_KEY) throw new ProviderError(service, 'Save the TALLY_API_KEY Worker secret to connect email requests.', 'setup');
  if (!/^[A-Za-z0-9]+$/.test(env.TALLY_FORM_ID || '')) throw new ProviderError(service, 'Set the TALLY_FORM_ID Worker variable.', 'setup');
  const url = new URL(`https://api.tally.so/forms/${env.TALLY_FORM_ID}/submissions`);
  const params = { page, limit: 100, filter: 'completed', startDate: range.start, endDate: range.end };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const body = await providerJSON(url, { headers: { Authorization: `Bearer ${env.TALLY_API_KEY}` } }, service, fetcher);
  if (!Array.isArray(body.submissions) || !Array.isArray(body.questions) || typeof body.hasMore !== 'boolean') {
    throw new ProviderError(service, 'Tally did not return the expected submissions data. Check the form and API settings.');
  }
  return { rows: body.submissions.filter(row => row.isCompleted === true)
    .map(row => normalizeSubmission(row, body.questions))
    .filter(row => +new Date(row.submittedAt) >= +new Date(range.start) && +new Date(row.submittedAt) <= +new Date(range.end)),
  hasMore: body.hasMore, nextPage: body.hasMore ? page + 1 : null };
}
