import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {MessageChannel} from 'node:worker_threads';

function worker(tabs = []) {
  const events = {};
  const clients = {matchAll: async () => tabs, openWindow: jest.fn()};
  runInNewContext(readFileSync('service-worker.js', 'utf8'), {
    URL, MessageChannel, setTimeout, clearTimeout,
    importScripts() {},
    PACKAGE_VERSION: 'test',
    FIREBASE_INIT: {},
    firebase: {initializeApp() {}, messaging: () => ({onBackgroundMessage() {}})},
    self: {
      clients, location: {origin: 'https://chat.example'},
      addEventListener: (name, callback) => { events[name] = callback; }
    }
  });
  return {events, clients};
}

test.each(['/v0/file/s/1', '/image?auth=token&secret=abc', '/image?secret=abc'])(
  'does not serve protected requests from shared storage: %s', path => {
    const respondWith = jest.fn();
    worker().events.fetch({request: new Request('https://chat.example' + path), respondWith});
    expect(respondWith).not.toHaveBeenCalled();
  });

test('notification clicks navigate only the tab owning the registration', async () => {
  function tab(owns) {
    return {
      focus: jest.fn(),
      postMessage: jest.fn((message, ports) => {
        if (message.type === 'owns-push') {
          ports[0].postMessage(owns);
          ports[0].close();
        }
      })
    };
  }
  const a = tab(false);
  const b = tab(true);
  const {events} = worker([a, b]);
  let done;
  events.notificationclick({
    notification: {data: {topic: 'grpShared'}, close() {}},
    waitUntil: promise => { done = promise; }
  });
  await done;
  expect(a.focus).not.toHaveBeenCalled();
  expect(b.focus).toHaveBeenCalledTimes(1);
  expect(b.postMessage).toHaveBeenCalledWith(expect.objectContaining({type: 'open-push', topic: 'grpShared'}));
});
