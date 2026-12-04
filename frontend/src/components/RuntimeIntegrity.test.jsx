import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SystemOverview from './SystemOverview';
import DataFunding from './DataFunding';
import AIWizard from './AIWizard';
import ISLog from './ISLog';
import StakeholderViews from './StakeholderViews';

global.IS_REACT_ACT_ENVIRONMENT = true;
let container;
let root;
let previousFetch;
const response = (data, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(data) });
const button = (label) => [...container.querySelectorAll('button')].find(node => node.textContent.trim() === label);
const click = async (label) => {
  const node = button(label);
  expect(node).toBeDefined();
  await act(async () => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
};
const mount = async (Component) => { await act(async () => { root.render(<Component />); }); };

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  previousFetch = global.fetch;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  global.fetch = previousFetch;
});

test('failed HTTP records remain unavailable, without claiming zero alerts or a successful refresh', async () => {
  global.fetch = jest.fn(() => response({ detail: 'unavailable' }, false));
  await mount(SystemOverview);
  expect(container.textContent).toContain('Unavailable');
  expect(container.textContent).toContain('Stored alerts are unavailable');
  expect(container.textContent).not.toContain('No active alerts');
  expect(container.textContent).not.toContain('Public alerts retrieved');
  expect(container.textContent).toContain('Refresh to retry');
});

test('a verified transport response containing zero stays zero; later failed refresh clears previous values', async () => {
  global.fetch = jest.fn(url => response(url.includes('/capabilities') ? { private_records: 'available' } : url.includes('/alerts/summary') ? { total_active: 0, by_severity: {} } : url.includes('/islog/stats') ? { total_entries: 0, hits: 0, misses: 0, pending: 0, avg_confidence: 0, avg_brier_score: 0 } : []));
  await mount(SystemOverview);
  expect(container.textContent).toContain('Public alerts retrieved');
  expect(container.textContent).toContain('0.000');
  expect(container.textContent).toContain('No active alerts were returned from the stored records');
  global.fetch.mockImplementation(() => response({ detail: 'unavailable' }, false));
  await click('Refresh');
  expect(container.textContent).not.toContain('0.000');
  expect(container.textContent).not.toContain('Public alerts retrieved');
  expect(container.textContent).toContain('Stored alerts are unavailable');
});

test('malformed successful records do not become fabricated zero observations', async () => {
  global.fetch = jest.fn(() => response({}));
  await mount(SystemOverview);
  expect(container.textContent).toContain('Some public alert records could not be loaded');
  expect(container.textContent).not.toContain('Public alerts retrieved');
  expect(container.textContent).not.toContain('No active alerts');
});

test('old backend mock historical numbers are never displayed as retrieved observations', async () => {
  global.fetch = jest.fn(() => response({ event_type: 'Tornado', mock_data: { avg_annual_events: 1200, deadliest_year: 2011, peak_month: 'May' } }));
  await mount(DataFunding);
  await click('NCEI Verification');
  expect(container.querySelector('label[for="storm-event-type"]')).not.toBeNull();
  await click('Check lookup status');
  expect(container.textContent).toContain('No Storm Events observations were retrieved');
  expect(container.textContent).not.toContain('1200');
  expect(container.textContent).not.toContain('2011');
  expect(container.textContent).not.toContain('Historical Summary');
});

test('a failed historical-status request is explicit and remains retryable', async () => {
  global.fetch = jest.fn(() => response({}, false));
  await mount(DataFunding);
  await click('NCEI Verification');
  await click('Check lookup status');
  expect(container.textContent).toContain('Lookup status could not be loaded');
  expect(container.textContent).toContain('Reconnect and retry');
  global.fetch.mockImplementation(() => response({ status: 'unavailable' }));
  await click('Check lookup status');
  expect(container.textContent).toContain('No Storm Events observations were retrieved');
  expect(container.textContent).not.toContain('Lookup status could not be loaded');
});

test('unverified old leaderboard rows are not assigned accuracy ranks', async () => {
  global.fetch = jest.fn(() => response([{ domain: 'meteorology', count: 20, avg_confidence: 0.9, avg_brier_score: 0 }]));
  await mount(DataFunding);
  await click('Accuracy Leaderboard');
  expect(container.textContent).toContain('Accuracy ranking unavailable');
  expect(container.textContent).not.toContain('#1');
  expect(container.textContent).not.toContain('0.000');
});

test('wizard is unavailable in the UI and programmatic form submission sends no model request', async () => {
  global.fetch = jest.fn(() => { throw new Error('No provider-bound request allowed'); });
  await mount(AIWizard);
  expect(button('AI processing unavailable').disabled).toBe(true);
  await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  expect(global.fetch).not.toHaveBeenCalled();
  expect(container.textContent).toContain('An API key alone does not enable processing');
});

test('reading an old recorded score does not enable a verification mutation', async () => {
  const entry = { id: 1, domain: 'meteorology', prediction: 'synthetic prediction', confidence_score: 0.8, timestamp_issued: '2026-01-01T00:00:00Z', hit_miss: 'pending', observed_outcome: 'not confirmed' };
  global.fetch = jest.fn(url => response(url.includes('/capabilities') ? { private_records: 'available', record_changes: 'unavailable' } : url.includes('/stats') ? { total_entries: 1, hits: 0, misses: 0, pending: 1, avg_confidence: 0.8, avg_brier_score: null } : [entry]));
  await mount(ISLog);
  expect(button('Verification unavailable').disabled).toBe(true);
  expect(button('Entry changes unavailable').disabled).toBe(true);
  expect(global.fetch.mock.calls.every(([, options]) => !options?.method)).toBe(true);
});

test('unavailable record capability prevents private queries and cannot look like empty records', async () => {
  global.fetch = jest.fn(() => response({ private_records: 'unavailable', record_changes: 'unavailable' }));
  await mount(ISLog);
  expect(container.textContent).toContain('Private record access is unavailable');
  expect(container.textContent).not.toContain('No entries found');
  expect(container.textContent).not.toContain('NaN');
  expect(global.fetch.mock.calls.every(([url]) => url.endsWith('/capabilities'))).toBe(true);
  expect(button('Entry changes unavailable').disabled).toBe(true);
});

test('a later denied record query is an explicit unavailable state with retry', async () => {
  global.fetch = jest.fn(url => url.includes('/capabilities') ? response({ private_records: 'available' }) : response({ detail: 'denied' }, false));
  await mount(ISLog);
  expect(container.textContent).toContain('Their availability and count are unknown');
  expect(container.textContent).not.toContain('No entries were returned');
  expect(button('Refresh')).toBeDefined();
});

test('public audience descriptions stay available without requesting private records', async () => {
  global.fetch = jest.fn(url => response(url.includes('/stakeholders/types') ? [] : { private_records: 'unavailable' }));
  await mount(StakeholderViews);
  expect(container.textContent).toContain('Audience descriptions remain available');
  expect(container.querySelector('input[aria-label="IS-Log entry identifier"]').disabled).toBe(true);
  expect(global.fetch.mock.calls.some(([url]) => url.includes('/islog/'))).toBe(false);
});

test('public retrieval succeeds independently of intended private unavailability, without requesting private statistics', async () => {
  global.fetch = jest.fn(url => response(url.includes('/capabilities') ? { private_records: 'unavailable' } : url.includes('/alerts/summary') ? { total_active: 7, by_severity: {} } : []));
  await mount(SystemOverview);
  expect([...container.querySelectorAll('.stat-value')].map(node => node.textContent)).toContain('7');
  expect(container.textContent).toContain('Unavailable');
  expect(button('Ingestion unavailable').disabled).toBe(true);
  expect(container.textContent).toContain('Public alerts retrieved');
  expect(container.textContent).toContain('No private record request was made');
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(global.fetch.mock.calls.some(([url]) => url.includes('/islog/'))).toBe(false);
  expect(global.fetch.mock.calls.every(([, options]) => !options?.method)).toBe(true);
});

test('failed or malformed capability never permits a private lookup or erases successful public retrieval', async () => {
  for (const ok of [false, true]) {
    global.fetch = jest.fn(url => url.includes('/capabilities') ? response({}, ok) : response(url.includes('/alerts/summary') ? { total_active: 0, by_severity: {} } : []));
    await mount(SystemOverview);
    await click('Refresh');
    expect(container.textContent).toContain('Private record availability or its response could not be confirmed');
    expect(container.textContent).toContain('Public alerts retrieved');
    expect(global.fetch.mock.calls.some(([url]) => url.includes('/islog/'))).toBe(false);
  }
});
