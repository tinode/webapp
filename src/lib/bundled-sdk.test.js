// The app loads the checked-in UMD files, which can differ from node_modules.
describe.each(['dev', 'prod'])('bundled SDK (%s)', mode => {
  const {Tinode, IndexedDBAdapter} = require('../../umd/tinode.' + mode + '.js');

  afterEach(() => {
    Tinode.setDatabaseProvider(null);
    jest.restoreAllMocks();
  });

  test('logging out of a temporary session leaves the saved account intact', async () => {
    const open = jest.fn();
    Tinode.setDatabaseProvider({factory: {open}, keyRange: {bound: jest.fn()}});
    const destroy = jest.spyOn(IndexedDBAdapter.prototype, 'destroy').mockResolvedValue();
    const client = new Tinode({host: 'example.test', transport: 'ws', persist: false});
    try {
      client._connection.sendText = raw => client._connection.onMessage(JSON.stringify({
        ctrl: {id: JSON.parse(raw).login.id, code: 200, params: {user: 'usrA'}}
      }));
      await client.loginToken('test');
      expect(client.isAuthenticated()).toBe(true);
      await client.clearStorage();
      expect(open).not.toHaveBeenCalled();
      expect(destroy).not.toHaveBeenCalled();
    } finally {
      client.dispose();
    }
  });

  test('a restored draft does not advance the server message query', async () => {
    const client = new Tinode({host: 'example.test', transport: 'ws', storage: null});
    try {
      const topic = client.getTopic('grpTest');
      const draft = topic.createMessage('pending');
      topic.publishDraft(draft, new Promise(() => {}));
      const restored = client.getTopic('grpRestored');
      await restored._loadMessages({
        readMessages: async () => [draft, {seq: 42, content: 'server'}],
        readDelLog: async () => []
      });
      expect(restored.startMetaQuery().withLaterData(24).build().data.since).toBe(43);
      expect(restored.findMessage(draft.seq).content).toBe('pending');
    } finally {
      client.dispose();
    }
  });

  test('switching accounts without storage drops the previous chats', async () => {
    const client = new Tinode({host: 'example.test', transport: 'ws', storage: null});
    const login = user => {
      client._connection.sendText = raw => client._connection.onMessage(JSON.stringify({
        ctrl: {id: JSON.parse(raw).login.id, code: 200, params: {user}}
      }));
      return client.loginToken('test');
    };
    try {
      await login('usrA');
      const old = client.getTopic('grpPrivate');
      old.publishDraft(old.createMessage('private A'), new Promise(() => {}));
      client._connection.onDisconnect(new Error('offline'));
      await login('usrB');
      expect(client.isTopicCached('grpPrivate')).toBe(false);
      expect(client.getTopic('grpPrivate').messageCount()).toBe(0);
    } finally {
      client.dispose();
    }
  });
});
