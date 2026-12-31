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
});
