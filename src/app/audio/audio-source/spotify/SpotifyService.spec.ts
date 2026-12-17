import { SpotifyService, SpotifyState } from './SpotifyService';

const mockAuth = {
  token: 'token' as string | null,
  validateScopes: jest.fn(async () => true),
  refreshAccessToken: jest.fn(async () => true),
};

jest.mock('./SpotifyAuth', () => ({
  SpotifyAuth: jest.fn().mockImplementation(() => ({
    destroy: jest.fn(),
    isAuthenticated: () => mockAuth.token !== null,
    getAccessToken: () => mockAuth.token,
    ensureValidToken: async () => mockAuth.token !== null,
    validateScopes: () => mockAuth.validateScopes(),
    refreshAccessToken: () => mockAuth.refreshAccessToken(),
    clearJustAuthenticatedFlag: jest.fn(),
    startPeriodicTokenCheck: jest.fn(),
    clearAuthData: jest.fn(),
  })),
}));

// stands in for the player of the Spotify Web Playback SDK
class FakePlayer {
  static instances: FakePlayer[] = [];

  listeners = new Map<string, (payload: any) => void>();
  state: any = null;
  connect = jest.fn(async () => true);
  disconnect = jest.fn();
  pause = jest.fn(async () => undefined);
  activateElement = jest.fn(async () => undefined);
  getCurrentState = jest.fn(async () => this.state);

  constructor() {
    FakePlayer.instances.push(this);
  }

  addListener(event: string, listener: (payload: any) => void) {
    this.listeners.set(event, listener);
    return true;
  }

  emit(event: string, payload?: any) {
    this.listeners.get(event)?.(payload);
  }
}

const album = (name: string) => `spotify:album:${name}`;
// what the player reports while it plays a track of an album
const stateOf = (name: string, track: string) => ({
  context: { uri: album(name) },
  paused: false,
  position: 0,
  track_window: { current_track: { name: track, uri: `spotify:track:${track}`, artists: [{ name: 'Artist' }] } },
});
const response = (status: number, body?: unknown, headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status === 404 ? 'Not Found' : '',
  headers: { get: (name: string) => headers[name] ?? null },
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
  json: async () => {
    if (body === undefined) throw new SyntaxError('Unexpected end of JSON input');
    return body;
  },
});

describe('SpotifyService', () => {
  let fetchMock: jest.Mock;
  // answers of Spotify to requests to start playback, in order; when they are used up, it starts
  let playAnswers: ReturnType<typeof response>[];
  let services: SpotifyService[];

  const player = () => FakePlayer.instances[FakePlayer.instances.length - 1];
  const requests = (path: string) =>
    fetchMock.mock.calls
      .filter(([url]) => (url as string).split('?')[0].endsWith(path))
      .map(([url, init]) => ({ url: url as string, body: init?.body ? JSON.parse(init.body) : undefined }));
  const played = () => requests('/me/player/play').map(request => request.body.context_uri);
  const create = (onStateChange?: (state: SpotifyState) => void) => {
    const service = new SpotifyService(onStateChange);
    services.push(service);
    return service;
  };
  // starts an album on a player that is ready right away
  const start = async (service: SpotifyService, name: string) => {
    const playing = service.playAlbumAndGetCurrentTrack(album(name));
    await jest.advanceTimersByTimeAsync(0);
    player().state = stateOf(name, `${name}1`);
    player().emit('ready', { device_id: 'device-1' });
    await jest.advanceTimersByTimeAsync(1000);
    return playing;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    FakePlayer.instances = [];
    services = [];
    mockAuth.token = 'token';
    mockAuth.validateScopes.mockClear();
    mockAuth.refreshAccessToken.mockClear();
    playAnswers = [];
    (window as any).Spotify = { Player: FakePlayer };
    (SpotifyService as any).sdk = null;
    fetchMock = jest.fn(async (url: string) => {
      if (url.includes('/me/player/play')) return playAnswers.shift() ?? response(204);
      if (url.includes('/currently-playing')) return response(204);
      if (url.includes('/albums/')) return response(200, { tracks: { items: [{ name: 'First of the album' }] } });
      return response(204);
    });
    (global as any).fetch = fetchMock;
  });

  afterEach(() => {
    services.forEach(service => service.destroy());
    jest.useRealTimers();
    jest.restoreAllMocks();
    delete (window as any).Spotify;
    delete (window as any).onSpotifyWebPlaybackSDKReady;
    document.head.querySelectorAll('script').forEach(script => script.remove());
  });

  it('waits for the player to become ready instead of giving up', async () => {
    const service = create();
    const playing = service.playAlbumAndGetCurrentTrack(album('A'));

    await jest.advanceTimersByTimeAsync(4000);
    expect(played()).toEqual([]);

    player().state = stateOf('A', 'A1');
    player().emit('ready', { device_id: 'device-1' });
    await jest.advanceTimersByTimeAsync(1000);

    await expect(playing).resolves.toMatchObject({ name: 'A1' });
    expect(played()).toEqual([album('A')]);
    expect(requests('/me/player/play')[0].url).toContain('device_id=device-1');
    expect(service.getCurrentTrackDisplay()).toBe('A1 by Artist');
  });

  it('says so if the player does not become ready at all', async () => {
    const states: SpotifyState[] = [];
    const service = create(state => states.push(state));
    const outcome = service.playAlbumAndGetCurrentTrack(album('A')).catch((error: Error) => error);

    await jest.advanceTimersByTimeAsync(16000);

    expect(((await outcome) as Error).message).toMatch(/device not ready/);
    expect(states[states.length - 1]).toMatchObject({ isLoading: false, error: expect.stringMatching(/not ready/) });
    expect(played()).toEqual([]);
    expect(service.isPlaybackWanted()).toBe(false);
  });

  it('tries again when Spotify does not know the device yet', async () => {
    playAnswers = [response(404, { error: { message: 'Device not found' } })];
    const service = create();

    await expect(start(service, 'A')).resolves.toMatchObject({ name: 'A1' });

    expect(played()).toEqual([album('A'), album('A')]);
    // in between, playback is handed over to the device
    expect(requests('/me/player')[0].body).toEqual({ device_ids: ['device-1'], play: false });
  });

  it('waits as long as Spotify asks when there are too many requests', async () => {
    playAnswers = [response(429, undefined, { 'Retry-After': '3' })];
    const service = create();
    const playing = service.playAlbumAndGetCurrentTrack(album('A'));
    await jest.advanceTimersByTimeAsync(0);
    player().state = stateOf('A', 'A1');
    player().emit('ready', { device_id: 'device-1' });

    await jest.advanceTimersByTimeAsync(2500);
    expect(played()).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(1500);

    await expect(playing).resolves.toMatchObject({ name: 'A1' });
    expect(played()).toHaveLength(2);
  });

  it('does not repeat a request that cannot succeed', async () => {
    playAnswers = [response(403, { error: { reason: 'PREMIUM_REQUIRED' } })];
    const service = create();
    const outcome = service.playAlbumAndGetCurrentTrack(album('A')).catch((error: Error) => error);
    await jest.advanceTimersByTimeAsync(0);
    player().emit('ready', { device_id: 'device-1' });
    await jest.advanceTimersByTimeAsync(5000);

    expect(((await outcome) as Error).message).toMatch(/Failed to play album: 403/);
    expect(played()).toHaveLength(1);
  });

  it('refreshes the session when Spotify rejects the token', async () => {
    playAnswers = [response(401)];
    const service = create();

    await expect(start(service, 'A')).resolves.toMatchObject({ name: 'A1' });

    expect(mockAuth.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(played()).toHaveLength(2);
  });

  it('starts only the last album when the album is switched quickly', async () => {
    const service = create();
    await start(service, 'A');

    const b = service.playAlbumAndGetCurrentTrack(album('B'));
    await jest.advanceTimersByTimeAsync(100);
    const c = service.playAlbumAndGetCurrentTrack(album('C'));
    await jest.advanceTimersByTimeAsync(100);
    const d = service.playAlbumAndGetCurrentTrack(album('D'));
    player().state = stateOf('D', 'D1');
    await jest.advanceTimersByTimeAsync(3000);

    expect(played()).toEqual([album('A'), album('D')]);
    await expect(b).resolves.toMatchObject({ name: 'D1' });
    await expect(c).resolves.toMatchObject({ name: 'D1' });
    await expect(d).resolves.toMatchObject({ name: 'D1' });
    expect(service.getState().isLoading).toBe(false);
  });

  it('leaves the album alone when the switching ends where it began', async () => {
    const service = create();
    await start(service, 'A');

    service.playAlbumAndGetCurrentTrack(album('B'));
    await jest.advanceTimersByTimeAsync(100);
    const back = service.playAlbumAndGetCurrentTrack(album('A'));
    await jest.advanceTimersByTimeAsync(3000);

    await expect(back).resolves.toMatchObject({ name: 'A1' });
    expect(played()).toEqual([album('A')]);
  });

  it('starts the album that is wanted by the time the player is ready', async () => {
    const service = create();
    const a = service.playAlbumAndGetCurrentTrack(album('A'));
    await jest.advanceTimersByTimeAsync(500);
    const b = service.playAlbumAndGetCurrentTrack(album('B'));
    player().state = stateOf('B', 'B1');
    player().emit('ready', { device_id: 'device-1' });
    await jest.advanceTimersByTimeAsync(1000);

    await expect(a).resolves.toMatchObject({ name: 'B1' });
    await expect(b).resolves.toMatchObject({ name: 'B1' });
    expect(played()).toEqual([album('B')]);
  });

  it('follows a switch that comes while the album before is being started', async () => {
    const service = create();
    await start(service, 'A');

    const b = service.playAlbumAndGetCurrentTrack(album('B'));
    // the request for B is under way to Spotify, the player still reports A
    await jest.advanceTimersByTimeAsync(600);
    expect(played()).toEqual([album('A'), album('B')]);
    const c = service.playAlbumAndGetCurrentTrack(album('C'));
    player().state = stateOf('C', 'C1');
    await jest.advanceTimersByTimeAsync(3000);

    expect(played()).toEqual([album('A'), album('B'), album('C')]);
    await expect(b).resolves.toMatchObject({ name: 'C1' });
    await expect(c).resolves.toMatchObject({ name: 'C1' });
  });

  it('plays nothing when playback is stopped while an album is starting', async () => {
    const states: SpotifyState[] = [];
    const service = create(state => states.push(state));
    const playing = service.playAlbumAndGetCurrentTrack(album('A'));
    await jest.advanceTimersByTimeAsync(500);

    await service.stopPlayback();
    player().emit('ready', { device_id: 'device-1' });
    await jest.advanceTimersByTimeAsync(1000);

    await expect(playing).resolves.toBeNull();
    expect(played()).toEqual([]);
    expect(player().pause).toHaveBeenCalled();
    expect(states[states.length - 1]).toMatchObject({ isLoading: false, currentTrack: null, error: null });
    expect(service.isPlaybackWanted()).toBe(false);
  });

  it('keeps the album that plays when a switch fails', async () => {
    const service = create();
    await start(service, 'A');
    playAnswers = [response(403)];

    const outcome = service.playAlbumAndGetCurrentTrack(album('B')).catch((error: Error) => error);
    await jest.advanceTimersByTimeAsync(3000);

    expect(await outcome).toBeInstanceOf(Error);
    expect(service.getState().currentTrack).toMatchObject({ name: 'A1' });
    // and the next switch is tried again
    const c = service.playAlbumAndGetCurrentTrack(album('C'));
    player().state = stateOf('C', 'C1');
    await jest.advanceTimersByTimeAsync(3000);
    await expect(c).resolves.toMatchObject({ name: 'C1' });
  });

  it('asks Spotify for the track when the player does not report one', async () => {
    const service = create();
    const playing = service.playAlbumAndGetCurrentTrack(album('A'));
    await jest.advanceTimersByTimeAsync(0);
    player().emit('ready', { device_id: 'device-1' });
    await jest.advanceTimersByTimeAsync(5000);

    // Spotify had nothing to say about what plays (204), so it is the first track of the album
    await expect(playing).resolves.toMatchObject({ name: 'First of the album' });
    expect(requests('/me/player/currently-playing')).toHaveLength(1);
  });

  it('goes on playing even if nobody says which track it is', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('/me/player/play') ? response(204) : response(500)
    );
    const service = create();
    const playing = service.playAlbumAndGetCurrentTrack(album('A'));
    await jest.advanceTimersByTimeAsync(0);
    player().emit('ready', { device_id: 'device-1' });
    await jest.advanceTimersByTimeAsync(5000);

    await expect(playing).resolves.toMatchObject({ name: 'Spotify' });
    expect(service.getCurrentTrackDisplay()).toBe('Spotify');
    expect(service.isPlaybackWanted()).toBe(true);
  });

  it('keeps the track up to date while the album plays on', async () => {
    const states: SpotifyState[] = [];
    const service = create(state => states.push(state));
    await start(service, 'A');

    player().emit('player_state_changed', stateOf('A', 'A2'));

    expect(states[states.length - 1].currentTrack).toMatchObject({ name: 'A2' });
    // what the player reports after it was stopped does not bring the track back
    await service.stopPlayback();
    player().emit('player_state_changed', stateOf('A', 'A3'));
    expect(states[states.length - 1].currentTrack).toBeNull();
  });

  it('checks the permissions of a token only once', async () => {
    const service = create();
    await start(service, 'A');
    service.playAlbumAndGetCurrentTrack(album('B'));
    player().state = stateOf('B', 'B1');
    await jest.advanceTimersByTimeAsync(3000);

    expect(played()).toEqual([album('A'), album('B')]);
    expect(mockAuth.validateScopes).toHaveBeenCalledTimes(1);
  });

  it('starts over with a new player when the account cannot play', async () => {
    const states: SpotifyState[] = [];
    const service = create(state => states.push(state));
    const outcome = service.playAlbumAndGetCurrentTrack(album('A')).catch((error: Error) => error);
    await jest.advanceTimersByTimeAsync(0);
    const first = player();
    first.emit('account_error', { message: 'no premium' });
    await jest.advanceTimersByTimeAsync(0);

    expect(((await outcome) as Error).message).toMatch(/Premium/);
    expect(first.disconnect).toHaveBeenCalled();
    expect(states.some(state => /Premium/.test(state.error ?? ''))).toBe(true);

    await expect(start(service, 'A')).resolves.toMatchObject({ name: 'A1' });
    expect(player()).not.toBe(first);
  });

  it('waits for the device again after the connection was lost', async () => {
    const service = create();
    await start(service, 'A');

    player().emit('not_ready', { device_id: 'device-1' });
    const b = service.playAlbumAndGetCurrentTrack(album('B'));
    await jest.advanceTimersByTimeAsync(2000);
    expect(played()).toEqual([album('A')]);

    player().state = stateOf('B', 'B1');
    player().emit('ready', { device_id: 'device-2' });
    await jest.advanceTimersByTimeAsync(3000);

    await expect(b).resolves.toMatchObject({ name: 'B1' });
    expect(requests('/me/player/play')[1].url).toContain('device_id=device-2');
  });

  it('loads the player script once, and connects ahead of time', async () => {
    delete (window as any).Spotify;
    const service = create();

    service.prepare();
    service.prepare();
    const playing = service.playAlbumAndGetCurrentTrack(album('A'));
    await jest.advanceTimersByTimeAsync(0);
    expect(document.head.querySelectorAll('script[src$="spotify-player.js"]')).toHaveLength(1);
    expect(FakePlayer.instances).toHaveLength(0);

    // the script has loaded
    (window as any).Spotify = { Player: FakePlayer };
    (window as any).onSpotifyWebPlaybackSDKReady();
    await jest.advanceTimersByTimeAsync(0);
    expect(FakePlayer.instances).toHaveLength(1);
    expect(player().connect).toHaveBeenCalledTimes(1);

    player().state = stateOf('A', 'A1');
    player().emit('ready', { device_id: 'device-1' });
    await jest.advanceTimersByTimeAsync(1000);
    await expect(playing).resolves.toMatchObject({ name: 'A1' });

    // the click that starts playback reaches the player
    service.activate();
    expect(player().activateElement).toHaveBeenCalled();
  });

  it('reports a player script that cannot be loaded', async () => {
    delete (window as any).Spotify;
    const service = create();
    const outcome = service.playAlbumAndGetCurrentTrack(album('A')).catch((error: Error) => error);
    await jest.advanceTimersByTimeAsync(0);

    (document.head.querySelector('script[src$="spotify-player.js"]') as HTMLScriptElement).onerror?.(
      new Event('error')
    );
    await jest.advanceTimersByTimeAsync(0);

    expect(((await outcome) as Error).message).toMatch(/Could not load the Spotify player/);
  });

  it('refuses to play without a session', async () => {
    mockAuth.token = null;
    const service = create();

    await expect(service.playAlbumAndGetCurrentTrack(album('A'))).rejects.toThrow('Not authenticated with Spotify');
  });
});
