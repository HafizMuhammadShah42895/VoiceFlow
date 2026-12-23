export function daysInRange(range) {
  const days = [];
  for (let date = new Date(`${range.start.slice(0, 10)}T00:00:00Z`); +date <= +new Date(range.end); date = new Date(+date + 86400000)) days.push(date.toISOString().slice(0, 10));
  return days;
}

export function summarizeSubmissions(rows, range) {
  const platforms = { Windows: 0, Linux: 0, macOS: 0, Unknown: 0 };
  const counts = new Map(daysInRange(range).map(date => [date, 0]));
  const emails = new Set();
  for (const row of rows) {
    platforms[Object.hasOwn(platforms, row.platform) ? row.platform : 'Unknown']++;
    const date = row.submittedAt.slice(0, 10);
    if (counts.has(date)) counts.set(date, counts.get(date) + 1);
    if (row.email) emails.add(row.email.toLowerCase());
  }
  return { requests: rows.length, uniqueEmails: emails.size, platforms, daily: [...counts].map(([date, requests]) => ({ date, requests })) };
}

export function csv(rows) {
  const field = value => {
    let text = String(value ?? '');
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return '\uFEFF' + [['Email', 'Platform', 'Submitted at (UTC)', 'Submission ID'], ...rows.map(row => [row.email, row.platform, row.submittedAt, row.id])].map(row => row.map(field).join(',')).join('\r\n') + '\r\n';
}
