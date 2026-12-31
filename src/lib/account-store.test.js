import AccountStore from './account-store.js';

function storage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: i => [...values.keys()][i],
    setItem: (k, v) => values.set(k, v),
    getItem: k => values.get(k) || null,
    removeItem: k => values.delete(k)
  };
}

beforeEach(() => {
  global.localStorage = storage();
  global.sessionStorage = storage();
});

afterEach(() => {
  delete global.localStorage;
  delete global.sessionStorage;
});

const expires = new Date(Date.now() + 3600000);
const open = () => new AccountStore('chat.example', true);

test('each tab reloads its own account and logout leaves the other signed in', () => {
  const first = sessionStorage;
  open().save('usrA', {token: 'a', expires}, 'alice');
  const second = global.sessionStorage = storage();
  expect(open().active).toBeNull();
  expect(open().list()).toEqual([{uid: 'usrA', login: 'alice'}]);
  open().save('usrB', {token: 'b', expires}, 'bob');
  global.sessionStorage = first;
  expect(open().get(open().active).token).toBe('a');
  open().forget('usrA');
  expect(open().active).toBeNull();
  global.sessionStorage = second;
  expect(open().get(open().active).token).toBe('b');
  expect(open().get('usrA')).toBeNull();
});

test('server and transport boundaries prevent sending credentials to another endpoint', () => {
  open().save('usrA', {token: 'a', expires});
  for (const other of [new AccountStore('other.example', true), new AccountStore('chat.example', false)]) {
    expect(other.active).toBeNull();
    expect(other.list()).toEqual([]);
    expect(other.get('usrA')).toBeNull();
  }
});

test('refresh preserves the account label and omits expired tokens', () => {
  open().save('usrA', {token: 'a', expires}, 'alice');
  open().save('usrA', {token: 'new', expires});
  open().save('usrB', {token: 'old', expires: new Date(0)});
  expect(open().list()).toEqual([{uid: 'usrA', login: 'alice'}]);
});

test('one account cannot release another account’s browser notification token', () => {
  expect(open().claimNotifications('usrA')).toBe(true);
  expect(open().claimNotifications('usrB')).toBe(false);
  expect(open().releaseNotifications('usrB')).toBe(false);
  expect(open().ownsNotifications('usrA')).toBe(true);
  expect(open().releaseNotifications('usrA')).toBe(true);
  expect(open().claimNotifications('usrB')).toBe(true);
});

test('invalid saved entries and legacy tokens never select an account', () => {
  localStorage.setItem('auth-token', JSON.stringify({token: 'legacy', expires}));
  open().save('usrA', {token: 'a', expires});
  localStorage.setItem(open().prefix + 'usrB', 'invalid');
  open().deselect();
  expect(open().active).toBeNull();
  expect(open().list()).toEqual([{uid: 'usrA', login: 'usrA'}]);
});
