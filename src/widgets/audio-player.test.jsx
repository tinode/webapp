import AudioPlayer from './audio-player.jsx';

jest.mock('react-intl', () => ({
  defineMessages: messages => messages,
  injectIntl: Component => Component,
}));

describe('audio preview seeking', () => {
  it('ignores a seek until the recording has a source', () => {
    const player = new AudioPlayer({duration: 8000, src: null});
    player.setState = jest.fn();
    player.visualize = jest.fn();
    player.effectiveWidth = 200;
    const event = {
      preventDefault: jest.fn(),
      target: {getBoundingClientRect: () => ({left: 10})},
      clientX: 60,
    };

    player.handleSeek(event);
    expect(player.setState).not.toHaveBeenCalled();
    expect(player.visualize).not.toHaveBeenCalled();

    player.audioPlayer = {currentTime: 0};
    player.handleSeek(event);
    expect(player.audioPlayer.currentTime).toBe(4);
    expect(player.setState).toHaveBeenCalledWith({currentTime: '0:04'});
    expect(player.visualize).toHaveBeenCalledTimes(1);
  });
});
