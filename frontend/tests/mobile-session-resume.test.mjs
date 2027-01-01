import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  clearSessionState,
  createSessionRevalidator,
  readSessionUser,
  readWorkspaceState,
  saveSessionUser,
  saveWorkspaceState,
} from '../src/services/sessionState.js';

const source = async (path) => readFile(new URL(`../src/${path}`, import.meta.url), 'utf8');

class MemoryStorage {
  constructor() {
    this.values = new Map();
  }

  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    this.values.set(key, String(value));
  }

  removeItem(key) {
    this.values.delete(key);
  }
}

test('session revalidation deduplicates concurrent checks and releases the request slot', async () => {
  let calls = 0;
  let resolveRequest;
  const revalidate = createSessionRevalidator(() => {
    calls += 1;
    return new Promise((resolve) => {
      resolveRequest = resolve;
    });
  }, 100);

  const first = revalidate();
  const second = revalidate();
  assert.strictEqual(first, second);
  await Promise.resolve();
  assert.equal(calls, 1);

  resolveRequest({ username: 'inspector' });
  assert.deepEqual(await first, { username: 'inspector' });

  const third = revalidate();
  await Promise.resolve();
  assert.equal(calls, 2);
  resolveRequest({ username: 'inspector' });
  await third;
});

test('session revalidation timeout settles and permits a later check', async () => {
  let calls = 0;
  const revalidate = createSessionRevalidator(() => {
    calls += 1;
    return new Promise(() => {});
  }, 5);

  await assert.rejects(revalidate(), /timed out/i);
  await assert.rejects(revalidate(), /timed out/i);
  assert.equal(calls, 2);
});

test('session-scoped user and active inspection survive a page reload and can be cleared', () => {
  const storage = new MemoryStorage();
  const user = { username: 'inspector', role: 'INSPECTOR' };
  const workspace = { activeView: 'multi-view', selectedInspectionId: 'inspection-123' };

  saveSessionUser(user, storage);
  saveWorkspaceState(workspace, storage);
  assert.deepEqual(readSessionUser(storage), user);
  assert.deepEqual(readWorkspaceState(storage), workspace);

  clearSessionState(storage);
  assert.equal(readSessionUser(storage), null);
  assert.deepEqual(readWorkspaceState(storage), {
    activeView: 'dashboard',
    selectedInspectionId: null,
  });
});

test('app bootstrap is bounded, silent for cached users, and clears auth only on 401 or 403', async () => {
  const app = await source('App.jsx');
  assert.match(app, /createSessionRevalidator\(getCurrentUser/);
  assert.match(app, /initialAuth\.cachedUser/);
  assert.match(app, /isExplicitAuthRejection/);
  assert.match(app, /\.finally\(\(\) => \{/);
  assert.match(app, /setAuthLoading\(false\)/);
  assert.doesNotMatch(app, /visibilitychange|addEventListener\(['"]focus/);
});

test('active inspection and file selection are preserved across mobile picker resume', async () => {
  const [app, inspection, viewer] = await Promise.all([
    source('App.jsx'),
    source('pages/MultiViewInspection.jsx'),
    source('components/ocr/EvidenceImageViewer.jsx'),
  ]);

  assert.match(app, /readWorkspaceState/);
  assert.match(app, /saveWorkspaceState/);
  assert.match(inspection, /onInspectionStarted\?\.\(result\.inspection_id\)/);
  assert.match(inspection, /event\.target\.value = ''/);
  assert.match(viewer, /event\.target\.value = ''/);
  const checklist = await source('components/inspection/CaptureChecklist.jsx');
  assert.match(inspection, /<CaptureChecklist[\s\S]*?handleFileSelection=\{handleFileSelection\}/);
  assert.match(checklist, /type="button"\s+onClick=\{\(\) => openView\(nextMissing\.view_id\)\}/);
  assert.match(checklist, /capture="environment"[\s\S]*?handleFileSelection\(view\.view_id, event\)/);
});

test('tab session requires expiry and an individual session ID', async () => {
  const { tokenSession } = await import('../src/services/sessionState.js');
  const token = (claims) => 'header.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.signature';
  assert.equal(tokenSession('malformed'), null);
  assert.equal(tokenSession(token({ sub: 'alpha', exp: 100 })), null);
  assert.deepEqual(tokenSession(token({ sub: 'alpha', exp: 100, jti: 'one' })),
    { userId: 'alpha', expires: 100000 });
});

test('production rejects plaintext and embedded credentials', async () => {
  const { approvedDestination } = await import('../src/services/sessionState.js');
  assert.equal(approvedDestination('http://localhost:8000/api'), '');
  assert.equal(approvedDestination('https://user@example.org'), '');
  assert.equal(approvedDestination('javascript:alert(1)'), '');
  assert.equal(approvedDestination('https://example.org/api'), 'https://example.org/api');
  assert.equal(approvedDestination('http://localhost:8000/api', true), 'http://localhost:8000/api');
});


test('a previous session check cannot resolve or clear a new sign-in check', async () => {
  const pending = [];
  const validate = createSessionRevalidator(() => new Promise(resolve => pending.push(resolve)));
  const old = validate('previous');
  const next = validate('new');
  assert.notEqual(old, next);
  await Promise.resolve();
  pending[0]('first');
  assert.equal(await old, 'first');
  assert.equal(validate('new'), next);
  pending[1]('second');
  assert.equal(await next, 'second');
});

test('page return checks the current identity without renewing a token', async () => {
  const app = await source('App.jsx');
  assert.match(app, /addEventListener\('pageshow', reconnect\)/);
  assert.match(app, /revalidateCurrentUser\(token\)/);
  assert.match(app, /user.user_id !== tokenSession\(token\)/);
});
