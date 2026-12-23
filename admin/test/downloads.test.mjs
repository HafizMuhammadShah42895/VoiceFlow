import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const sandbox = { window: {}, URL };
vm.runInNewContext(readFileSync(new URL('../../docs/downloads.js', import.meta.url), 'utf8'), sandbox);
const { selection, formURL, validSubmission } = sandbox.window.VoiceFlowDownloads;
const base = 'https://github.com/HafizMuhammadShah42895/VoiceFlow/releases/latest/download/';

test('download routing only accepts the four exact official release assets', () => {
  for (const [file, platform] of Object.entries({ 'VoiceFlow_Setup.exe': 'Windows', VoiceFlow_Linux: 'Linux', 'VoiceFlow_Linux_amd64.deb': 'Linux', 'VoiceFlow_Mac.zip': 'macOS' })) assert.equal(selection(base + file).platform, platform);
  for (const input of ['https://attacker.invalid/VoiceFlow_Setup.exe', base + '../other', base + 'VoiceFlow_Setup.exe?redirect=bad', base + 'unknown']) assert.equal(selection(input), null);
});

test('form prefill passes only the selected platform, never a redirect URL or key', () => {
  const url = new URL(formURL('sampleForm', 'macOS'));
  assert.equal(url.origin, 'https://tally.so'); assert.equal(url.searchParams.get('download_platform'), 'macOS');
  assert.throws(() => formURL('../bad', 'Windows'));
});

test('submission events require Tally origin, matching iframe, correct form and submission ID', () => {
  const frame = { contentWindow: {} };
  const good = { origin: 'https://tally.so', source: frame.contentWindow, data: JSON.stringify({ event: 'Tally.FormSubmitted', payload: { id: 'sample-submission', formId: 'sampleForm' } }) };
  assert.equal(validSubmission(good, frame, 'sampleForm'), true);
  for (const patch of [{ origin: 'https://attacker.invalid' }, { source: {} }, { data: '{invalid' }, { data: JSON.stringify({ event: 'Tally.FormSubmitted', payload: { id: 'x', formId: 'other' } }) }, { data: JSON.stringify({ event: 'Tally.FormLoaded', payload: { formId: 'sampleForm' } }) }]) assert.equal(validSubmission({ ...good, ...patch }, frame, 'sampleForm'), false);
});
