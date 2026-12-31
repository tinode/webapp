jest.mock('../lib/utils.js', () => ({...jest.requireActual('../lib/utils.js'), updateFavicon: jest.fn()}));
jest.mock('react-intl', () => ({
  defineMessages: messages => messages,
  injectIntl: Component => Component,
}));

test('a replaced tab leaves the shared account intact even if login cleanup runs', () => {
  global.Audio = jest.fn();
  const TinodeWeb = require('./tinode-web.jsx').default;
  const page = Object.create(TinodeWeb.prototype);
  global.window = {location: {pathname: '/', search: ''}, history: {replaceState: jest.fn()}};
  page.accounts = {deselect: jest.fn(), forget: jest.fn()};
  page.tinode = {reconnect: jest.fn(), clearStorage: jest.fn()};
  page.getBlankState = () => ({myUserId: null, autoLogin: false});
  page.setState = jest.fn();
  try {
    page.handleSessionReplaced();
    page.handleOnline(true);
    page.handleLogout();
    expect(page.accounts.deselect).toHaveBeenCalledTimes(1);
    expect(page.accounts.forget).not.toHaveBeenCalled();
    expect(page.tinode.clearStorage).not.toHaveBeenCalled();
    expect(page.tinode.reconnect).not.toHaveBeenCalled();
    expect(page.setState).toHaveBeenCalledWith(page.getBlankState());
    expect(page.render().props.children.props.content.props.id).toBe('session_replaced');
  } finally {
    delete global.Audio;
    delete global.window;
  }
});
