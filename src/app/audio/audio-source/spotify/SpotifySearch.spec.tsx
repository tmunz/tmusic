import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SpotifySearch } from './SpotifySearch';
import { SpotifySearchResult } from './SpotifyService';

const results: SpotifySearchResult[] = [
  { type: 'album', name: 'Crises', artists: 'Mike Oldfield', albumUri: 'spotify:album:crises', imageUrl: 'crises-64' },
  {
    type: 'track',
    name: 'Moonlight Shadow',
    artists: 'Mike Oldfield',
    albumUri: 'spotify:album:crises',
    trackUri: 'spotify:track:moonlight',
  },
];

describe('SpotifySearch', () => {
  let search: jest.Mock<Promise<SpotifySearchResult[]>, [string]>;

  const type = async (text: string, wait = 400) => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Search Spotify' }), { target: { value: text } });
    await act(() => jest.advanceTimersByTimeAsync(wait));
  };

  beforeEach(() => {
    jest.useFakeTimers();
    search = jest.fn<Promise<SpotifySearchResult[]>, [string]>(async () => results);
  });

  afterEach(() => jest.useRealTimers());

  it('asks Spotify once the typing has come to a rest, and hands over what is chosen', async () => {
    const onChoose = jest.fn();
    render(<SpotifySearch search={search} onChoose={onChoose} />);

    await type('cri', 100);
    // on its way: shown, not written
    fireEvent.change(screen.getByRole('textbox', { name: 'Search Spotify' }), { target: { value: 'crises' } });
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    await act(() => jest.advanceTimersByTimeAsync(400));
    expect(screen.queryByRole('status')).toBeNull();
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith('crises');

    expect(screen.getByRole('button', { name: /Crises.*Album · Mike Oldfield/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Moonlight Shadow.*Song/ }));
    expect(onChoose).toHaveBeenCalledWith(results[1]);
    // it takes a moment until it plays: it is marked meanwhile
    expect(screen.getByRole('button', { name: /Moonlight Shadow/ })).toHaveClass('spotify-search-chosen');
    expect(screen.getByRole('button', { name: /Crises/ })).not.toHaveClass('spotify-search-chosen');
  });

  it('says so when nothing is found, or the search fails', async () => {
    search.mockResolvedValueOnce([]);
    render(<SpotifySearch search={search} onChoose={jest.fn()} />);

    await type('xyz');
    expect(screen.getByText('Nothing found.')).toBeInTheDocument();

    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    search.mockRejectedValueOnce(new Error('no connection'));
    await type('xyzz');
    expect(screen.getByText(/did not work/)).toBeInTheDocument();
  });

  it('does not show what was found for something typed before', async () => {
    let answerFirst: (found: SpotifySearchResult[]) => void = () => undefined;
    search.mockImplementationOnce(() => new Promise(resolve => (answerFirst = resolve)));
    search.mockResolvedValueOnce([results[1]]);
    render(<SpotifySearch search={search} onChoose={jest.fn()} />);

    await type('crises');
    await type('moonlight');
    await act(async () => answerFirst([results[0]]));

    expect(screen.getByRole('button', { name: /Moonlight Shadow/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Crises/ })).toBeNull();
  });

  it('tells while the cursor is with it, also on what was found', async () => {
    const onFocusChange = jest.fn();
    const { unmount } = render(<SpotifySearch search={search} onChoose={jest.fn()} onFocusChange={onFocusChange} />);
    const field = screen.getByRole('textbox', { name: 'Search Spotify' });

    fireEvent.focus(field);
    expect(onFocusChange).toHaveBeenLastCalledWith(true);
    await type('crises');
    // from the field to something that was found: still with the search
    fireEvent.blur(field, { relatedTarget: screen.getByRole('button', { name: /Crises/ }) });
    expect(onFocusChange).toHaveBeenCalledTimes(1);

    fireEvent.blur(screen.getByRole('button', { name: /Crises/ }), { relatedTarget: null });
    expect(onFocusChange).toHaveBeenLastCalledWith(false);

    // gone while the cursor is in it: that counts as left
    fireEvent.focus(field);
    unmount();
    expect(onFocusChange).toHaveBeenLastCalledWith(false);
    expect(onFocusChange).toHaveBeenCalledTimes(4);
  });

  it('resets what was searched, and what was chosen if anything was', async () => {
    const onReset = jest.fn();
    const { rerender } = render(<SpotifySearch search={search} onChoose={jest.fn()} />);
    // nothing typed, nothing chosen: nothing to reset
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();

    await type('crises');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('textbox', { name: 'Search Spotify' })).toHaveValue('');
    expect(screen.queryByRole('button', { name: /Crises/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();

    // something was chosen: that can be taken back, also with nothing typed
    rerender(<SpotifySearch search={search} onChoose={jest.fn()} onReset={onReset} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
