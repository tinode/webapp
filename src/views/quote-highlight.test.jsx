import MessagesView from './messages-view.jsx';

jest.mock('react-intl', () => ({
  defineMessages: messages => messages,
  injectIntl: Component => Component,
}));

function messageNode() {
  return {scrollIntoView: jest.fn(), classList: {add: jest.fn(), remove: jest.fn()}};
}

describe('quote highlight', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('reports an unresolved message when the ref is missing', () => {
    const view = {getOrCreateMessageRef: () => null};
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      MessagesView.prototype.handleQuoteClick.call(view, 42);
      expect(error).toHaveBeenCalledWith('Unresolved message ref', 42);
    } finally {
      error.mockRestore();
    }
  });

  it.each(['unmount', 'reuse'])('clears the original highlight on ref %s', scenario => {
    const next = scenario === 'reuse' ? messageNode() : null;
    const original = messageNode();
    const ref = {current: original};
    const view = {getOrCreateMessageRef: () => ref};

    MessagesView.prototype.handleQuoteClick.call(view, 42);
    expect(original.scrollIntoView).toHaveBeenCalledWith({block: 'center', behavior: 'smooth'});
    expect(original.classList.add).toHaveBeenCalledWith('flash');

    ref.current = next;
    jest.advanceTimersByTime(1000);
    expect(original.classList.remove).toHaveBeenCalledWith('flash');
    if (next) {
      expect(next.classList.remove).not.toHaveBeenCalled();
    }
  });
});
