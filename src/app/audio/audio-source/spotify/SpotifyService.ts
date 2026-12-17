import { SpotifyAuth, SpotifyAuthState } from './SpotifyAuth';

export interface SpotifyImage {
  url: string;
  width?: number | null;
  height?: number | null;
}

export interface SpotifyTrack {
  name: string;
  uri?: string;
  artists?: { name: string }[];
  album?: { name?: string; uri?: string; images?: SpotifyImage[] };
  [key: string]: unknown;
}

/** an album, or a track of an album, that a search has found */
export interface SpotifySearchResult {
  type: 'album' | 'track';
  name: string;
  artists: string;
  albumUri: string;
  /** only for a track */
  trackUri?: string;
  /** a small picture of the cover */
  imageUrl?: string;
}

/**
 * The cover of the album a track is from, in the largest size there is.
 */
export const getCoverUrl = (track: SpotifyTrack | null | undefined): string | null => {
  const images = track?.album?.images?.filter(image => image?.url) ?? [];
  if (images.length === 0) return null;
  return images.reduce((largest, image) => ((image.width ?? 0) > (largest.width ?? 0) ? image : largest)).url;
};

export interface SpotifyState {
  isAuthenticated: boolean;
  isLoading: boolean;
  currentTrack: SpotifyTrack | null;
  error: string | null;
}

const API_URL = 'https://api.spotify.com/v1';
const DEFAULT_ALBUM = 'spotify:album:5Dgqy4bBg09Rdw7CQM545s';

// how long the player script may take to load
const SDK_TIMEOUT = 20000;
// how long the player may take to register with Spotify once it is connected: usually a second or two, at times more
const DEVICE_TIMEOUT = 15000;
// When the album is switched while one is playing, Spotify is only told once no further switch has followed for
// this long: stepping through the visualizations would otherwise start every album on the way.
const SWITCH_DELAY = 400;
// how often a request to start playback is made if it fails for a reason that passes, and the pause in between
const PLAY_ATTEMPTS = 5;
const RETRY_DELAY = 600;
const MAX_RETRY_DELAY = 5000;
// how long the player may take to report the track it has started, and how often it is asked
const TRACK_TIMEOUT = 3000;
const TRACK_INTERVAL = 250;
// how far into a track "previous" still means the track before; further in, it means this track from its start
const RESTART_AFTER = 3000;
// how often Spotify is asked to repeat an album if it does not do so, and how long it is given in between
const REPEAT_ATTEMPTS = 3;
const REPEAT_RETRY = 3000;

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

// thrown inside a request to play an album when another album has been requested since, or playback was stopped
class Superseded extends Error {}

export class SpotifyService {
  // the player script is loaded once, for all instances
  private static sdk: Promise<void> | null = null;

  private auth: SpotifyAuth;
  private player: any = null;
  private connecting: Promise<void> | null = null;
  private deviceId: string | null = null;
  private deviceWaiters: { resolve: (deviceId: string) => void; reject: (error: Error) => void }[] = [];
  private currentTrack: SpotifyTrack | null = null;
  private isLoading: boolean = false;
  // the album that is to play, the album the player was told to play, and the request that brings the two together
  private wanted: string | null = null;
  // the track the album that is wanted is to start with, as long as it has not been started; else, with its first
  private wantedTrack: string | null = null;
  private playing: string | null = null;
  private playback: Promise<SpotifyTrack | null> | null = null;
  private isStarting: boolean = false;
  // the access token whose permissions have been checked
  private validatedToken: string | null = null;
  // the album Spotify is being asked to repeat, and when it was last asked for one
  private repeating: string | null = null;
  private repeatAskedAt: number = 0;
  private onStateChange?: (state: SpotifyState) => void;
  private onPlaybackStart?: () => void;

  constructor(onStateChange?: (state: SpotifyState) => void, onPlaybackStart?: () => void) {
    this.onStateChange = onStateChange;
    this.onPlaybackStart = onPlaybackStart;

    this.auth = new SpotifyAuth((authState: SpotifyAuthState) => {
      this.updateState({
        isAuthenticated: authState.isAuthenticated,
        isLoading: authState.isLoading,
        error: authState.error,
      });
    });
  }

  destroy(): void {
    this.auth.destroy();
    this.wanted = null;
    this.wantedTrack = null;
    this.playing = null;
    this.discardPlayer(new Error('Spotify player was closed'));
  }

  private updateState(updates: Partial<SpotifyState>) {
    if (this.onStateChange) {
      this.onStateChange({
        isAuthenticated: this.auth.isAuthenticated(),
        isLoading: this.isLoading,
        currentTrack: this.currentTrack,
        error: null,
        ...updates,
      });
    }
  }

  async authenticate(): Promise<boolean> {
    return await this.auth.authenticate();
  }

  async checkForAuthOnLoad(): Promise<boolean> {
    return await this.auth.checkForAuthOnLoad();
  }

  /**
   * Connects the player ahead of time, so that it is ready when playback is to start.
   * Failures are left to the request that starts playback.
   */
  prepare(): void {
    if (this.auth.getAccessToken()) {
      this.ensurePlayer().catch(error => console.error('Could not prepare the Spotify player:', error));
    }
  }

  /**
   * Spotify is in use, but there is nothing to play yet: the player gets ready for what is going to be chosen.
   */
  standBy(): void {
    this.prepare();
    this.auth.clearJustAuthenticatedFlag();
    this.auth.startPeriodicTokenCheck();
  }

  /**
   * Browsers only let a page start sound when the user has interacted with it. Call this from a click handler.
   */
  activate(): void {
    try {
      this.player?.activateElement?.()?.catch?.(() => undefined);
    } catch (error) {
      console.error('Could not activate the Spotify player:', error);
    }
  }

  /**
   * Whether an album is playing or about to play.
   */
  isPlaybackWanted(): boolean {
    return this.wanted !== null;
  }

  /**
   * Plays an album and resolves with the track that plays. If another album is requested before this one has
   * started, only the last one is played, and all requests resolve with its track; if playback is stopped in the
   * meantime, they resolve with null.
   * With a track, the album starts with that one instead of its first, also if the album plays already.
   */
  async playAlbumAndGetCurrentTrack(spotifyUri?: string, trackUri?: string): Promise<SpotifyTrack | null> {
    if (!this.auth.getAccessToken()) {
      throw new Error('Not authenticated with Spotify');
    }

    this.wanted = spotifyUri || DEFAULT_ALBUM;
    this.wantedTrack = (spotifyUri && trackUri) || null;
    // Only one request at a time talks to Spotify. It goes on until the album it has started is the one wanted.
    if (!this.isStarting || !this.playback) {
      this.isStarting = true;
      this.isLoading = true;
      this.updateState({ isLoading: true });
      this.playback = this.playWanted();
    }
    return this.playback;
  }

  // Runs until the album that plays is the one that is wanted (or none is wanted any more).
  // It is over (isStarting) in the same breath in which it finds nothing left to do, so that no request gets lost.
  private async playWanted(): Promise<SpotifyTrack | null> {
    try {
      for (;;) {
        const uri = this.wanted;
        // a track that is wanted has not been started yet: the album is, even if it plays already
        if (uri !== null && uri === this.playing && this.currentTrack && this.wantedTrack === null) {
          this.isStarting = false;
          break;
        }
        try {
          if (uri === null) {
            // stopped while an album was starting: it may have started all the same
            await this.pause();
            if (this.wanted === null) {
              this.isStarting = false;
              break;
            }
          } else {
            await this.startAlbum(uri);
          }
        } catch (error) {
          if (!(error instanceof Superseded)) throw error;
        }
      }
      this.isLoading = false;
      this.updateState({ isLoading: false });
      return this.currentTrack;
    } catch (error) {
      console.error('Failed to play album and get track:', error);
      this.isStarting = false;
      this.isLoading = false;
      // what played before goes on playing
      this.wanted = this.playing;
      this.wantedTrack = null;
      this.updateState({ isLoading: false, error: 'Failed to play album and get track: ' + (error as Error).message });
      throw error;
    }
  }

  private async startAlbum(uri: string): Promise<void> {
    let track = this.wantedTrack;
    const stillWanted = () => {
      if (this.wanted !== uri || this.wantedTrack !== track) throw new Superseded();
    };

    await this.ensureAllowed();
    stillWanted();
    await this.deviceReady();
    stillWanted();
    if (this.playing) {
      await delay(SWITCH_DELAY);
      stillWanted();
    }

    await this.startPlayback(uri, track, stillWanted);
    this.playing = uri;
    this.repeatAlbum();
    const startedWith = track;
    if (this.wanted === uri && this.wantedTrack === track) {
      // the track has been started: from here on it is the album that is wanted, wherever it has got to
      this.wantedTrack = null;
      track = null;
    }
    this.auth.clearJustAuthenticatedFlag();
    this.onPlaybackStart?.();
    this.auth.startPeriodicTokenCheck();
    stillWanted();

    const found = await this.findTrack(uri, startedWith);
    stillWanted();
    this.currentTrack = found;
    this.updateState({ currentTrack: found });
  }

  // the token must be valid and allow playback; this is checked once per token, not for every album
  private async ensureAllowed(): Promise<void> {
    if (!(await this.auth.ensureValidToken())) {
      throw new Error('Spotify session expired. Please re-authenticate.');
    }
    if (this.validatedToken !== this.auth.getAccessToken()) {
      if (!(await this.auth.validateScopes())) {
        throw new Error('Spotify authentication lacks required permissions. Please re-authenticate.');
      }
      this.validatedToken = this.auth.getAccessToken();
    }
  }

  private request(path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(API_URL + path, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.auth.getAccessToken()}`,
        'Content-Type': 'application/json',
      },
    });
  }

  // Has Spotify repeat the album that plays: it starts over when it has come to its end. Right after an album
  // was started, Spotify may not be ready for it yet, so it is tried a few times.
  private async repeatAlbum(): Promise<void> {
    const uri = this.playing;
    if (!uri || this.repeating === uri) return;
    this.repeating = uri;
    try {
      for (let attempt = 0; attempt < REPEAT_ATTEMPTS; attempt++) {
        if (attempt > 0) await delay(REPEAT_RETRY);
        const deviceId = this.deviceId;
        // another album, or none any more
        if (this.playing !== uri || !deviceId) return;
        const path = `/me/player/repeat?state=context&device_id=${encodeURIComponent(deviceId)}`;
        const response = await this.request(path, { method: 'PUT' }).catch(() => null);
        if (response?.ok) return;
        console.error('Could not set Spotify to repeat:', response ? response.status : 'no answer');
      }
    } finally {
      this.repeatAskedAt = Date.now();
      if (this.repeating === uri) this.repeating = null;
    }
  }

  private async startPlayback(uri: string, track: string | null, stillWanted: () => void): Promise<void> {
    let failure = '';
    for (let attempt = 0; attempt < PLAY_ATTEMPTS; attempt++) {
      // the device can change in between: the player reconnects when the connection was lost
      const deviceId = await this.deviceReady();
      stillWanted();
      const response = await this.request(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
        method: 'PUT',
        body: JSON.stringify(track ? { context_uri: uri, offset: { uri: track } } : { context_uri: uri }),
      });
      if (response.ok) return;

      const reason = await response.text().catch(() => '');
      failure = `${response.status} ${response.statusText}`.trim();
      console.error('Failed to start playback:', failure, reason);

      let wait = RETRY_DELAY * (attempt + 1);
      if (response.status === 401) {
        if (!(await this.auth.refreshAccessToken())) {
          throw new Error('Spotify session expired. Please re-authenticate.');
        }
        wait = 0;
      } else if (response.status === 404) {
        // Spotify does not know the device yet, or has no active one: hand playback over to it, then try again
        await this.request('/me/player', {
          method: 'PUT',
          body: JSON.stringify({ device_ids: [deviceId], play: false }),
        }).catch(error => console.error('Failed to set active device:', error));
      } else if (response.status === 429) {
        // too many requests: Spotify says how long to wait
        const seconds = Number(response.headers.get('Retry-After'));
        if (seconds > 0) wait = seconds * 1000;
      } else if (response.status < 500) {
        // nothing that passes by itself, e.g. an account without Premium
        break;
      }
      if (attempt < PLAY_ATTEMPTS - 1) {
        await delay(Math.min(wait, MAX_RETRY_DELAY));
        stillWanted();
      }
    }
    throw new Error(`Failed to play album: ${failure}`);
  }

  // The track that plays once an album has been started, at one of its tracks or at its first.
  private async findTrack(uri: string, startedWith: string | null = null): Promise<SpotifyTrack> {
    // the player knows first, and it knows which album the track is from
    for (let waited = 0; waited < TRACK_TIMEOUT && this.wanted === uri; waited += TRACK_INTERVAL) {
      const state = await this.player?.getCurrentState?.().catch(() => null);
      const track = state?.track_window?.current_track;
      // an album that played already is still at the track before for a moment
      const isIt = !startedWith || track?.uri === startedWith || track?.linked_from?.uri === startedWith;
      if (track && state.context?.uri === uri && isIt) {
        return { ...track, is_playing: !state.paused, progress_ms: state.position };
      }
      await delay(TRACK_INTERVAL);
    }

    try {
      const response = await this.request('/me/player/currently-playing');
      // 204: Spotify has nothing to say yet
      if (response.ok && response.status !== 204) {
        const data = await response.json();
        if (data?.item) {
          return { ...data.item, is_playing: data.is_playing, progress_ms: data.progress_ms };
        }
      }
      const albumResponse = await this.request(`/albums/${uri.split(':')[2]}`);
      if (albumResponse.ok) {
        const album = await albumResponse.json();
        const tracks: SpotifyTrack[] = album?.tracks?.items ?? [];
        const track = tracks.find(item => item?.uri === startedWith) ?? tracks[0];
        if (track) {
          // the tracks of an album do not say which album they are from
          return { ...track, album: { name: album.name, uri: album.uri, images: album.images } };
        }
      }
    } catch (error) {
      console.error('Could not get track information:', error);
    }
    // The album plays, even if nobody says which track: the player will tell when the track changes.
    return { name: 'Spotify', uri };
  }

  private static loadSdk(): Promise<void> {
    if ((window as any).Spotify?.Player) {
      return Promise.resolve();
    }
    if (!SpotifyService.sdk) {
      SpotifyService.sdk = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Spotify player did not load')), SDK_TIMEOUT);
        // the script calls this once it is ready
        (window as any).onSpotifyWebPlaybackSDKReady = () => {
          clearTimeout(timer);
          resolve();
        };
        const script = document.createElement('script');
        script.src = `${process.env.PUBLIC_PATH}spotify-player.js`;
        script.async = true;
        script.onerror = () => {
          clearTimeout(timer);
          script.remove();
          reject(new Error('Could not load the Spotify player'));
        };
        document.head.appendChild(script);
      }).catch(error => {
        // the next attempt loads it again
        SpotifyService.sdk = null;
        throw error;
      });
    }
    return SpotifyService.sdk;
  }

  async initializeWebPlayback(): Promise<boolean> {
    if (!this.auth.getAccessToken()) {
      throw new Error('Not authenticated with Spotify');
    }

    await SpotifyService.loadSdk();
    return await this.setupPlayer();
  }

  // The player, connected to Spotify. Several requests may wait for the same connection.
  private ensurePlayer(): Promise<void> {
    if (!this.connecting) {
      const connecting = this.initializeWebPlayback().then(connected => {
        if (!connected) {
          throw new Error('Spotify player could not connect');
        }
      });
      this.connecting = connecting;
      connecting.catch(error => {
        // the next request tries again with a new player
        if (this.connecting === connecting) {
          this.discardPlayer(error);
        }
      });
    }
    return this.connecting;
  }

  // Resolves with the id of the device once the player is registered with Spotify.
  private async deviceReady(): Promise<string> {
    await this.ensurePlayer();
    if (this.deviceId) {
      return this.deviceId;
    }
    return new Promise<string>((resolve, reject) => {
      const waiter = {
        resolve: (deviceId: string) => {
          clearTimeout(timer);
          resolve(deviceId);
        },
        reject: (error: Error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      const timer = setTimeout(() => {
        this.deviceWaiters = this.deviceWaiters.filter(other => other !== waiter);
        reject(new Error('Spotify device not ready. Please try again in a moment.'));
      }, DEVICE_TIMEOUT);
      this.deviceWaiters.push(waiter);
    });
  }

  // Gives up the player, e.g. because it cannot work with this account or session; whoever waits for it is told why.
  private discardPlayer(reason: Error): void {
    const waiters = this.deviceWaiters;
    this.deviceWaiters = [];
    waiters.forEach(waiter => waiter.reject(reason));

    if (this.player) {
      try {
        this.player.disconnect();
      } catch (error) {
        console.error('Error disconnecting the Spotify player:', error);
      }
      this.player = null;
    }
    this.connecting = null;
    this.deviceId = null;
  }

  private async setupPlayer(): Promise<boolean> {
    const SpotifyPlayer = (window as any).Spotify.Player;

    const player = new SpotifyPlayer({
      name: 'TMusic Web Player',
      getOAuthToken: async (cb: (token: string) => void) => {
        const isValid = await this.auth.ensureValidToken();
        if (!isValid) {
          this.updateState({
            error: 'Spotify session expired. Please re-authenticate.',
          });
        }

        const accessToken = this.auth.getAccessToken();
        cb(accessToken!);
      },
      volume: 1.0,
      enableMediaSession: true,
    });
    this.player = player;

    // events of a player that has been given up in the meantime are of no interest
    const listen = (event: string, listener: (payload: any) => void) =>
      player.addListener(event, (payload: any) => {
        if (this.player === player) listener(payload);
      });
    // the player cannot go on: say so, and start over with a new one at the next request
    const fail = (message: string) => {
      this.discardPlayer(new Error(message));
      this.updateState({ error: message });
    };

    listen('initialization_error', ({ message }) => {
      console.error('Spotify Player initialization error:', message);
      fail('Spotify player could not start in this browser: ' + message);
    });

    listen('authentication_error', ({ message }) => {
      console.error('Spotify Player authentication error:', message);
      this.validatedToken = null;
      fail('Spotify session expired. Please re-authenticate.');
    });

    listen('account_error', ({ message }) => {
      console.error('Spotify Player account error:', message);
      fail('Spotify Premium is required to play in the browser: ' + message);
    });

    listen('playback_error', ({ message }) => {
      console.error('Spotify Player playback error:', message);
    });

    listen('autoplay_failed', () => {
      console.error('Spotify Player autoplay failed');
      this.updateState({ error: 'The browser blocked Spotify from starting playback. Please try again.' });
    });

    listen('ready', ({ device_id }) => {
      this.deviceId = device_id;
      const waiters = this.deviceWaiters;
      this.deviceWaiters = [];
      waiters.forEach(waiter => waiter.resolve(device_id));
    });

    listen('not_ready', ({ device_id }) => {
      // the connection was lost: the player reports ready again once it is back
      console.error('Spotify Player not ready:', device_id);
      if (this.deviceId === device_id) {
        this.deviceId = null;
      }
    });

    listen('player_state_changed', state => {
      // 1: the album is repeated (0: nothing is, 2: the track is). Spotify takes a moment to say so once asked.
      const isRepeated = state?.repeat_mode === 1 || Date.now() - this.repeatAskedAt < REPEAT_RETRY;
      if (this.playing && state?.context?.uri === this.playing && !isRepeated) {
        this.repeatAlbum();
      }
      // keeps the track up to date while the album plays on
      const track = state?.track_window?.current_track;
      if (track && this.playing && this.currentTrack && state.context?.uri === this.playing) {
        if (track.uri !== this.currentTrack.uri) {
          this.currentTrack = { ...track, is_playing: !state.paused, progress_ms: state.position };
          this.updateState({ currentTrack: this.currentTrack });
        }
      }
    });

    return await player.connect();
  }

  private async pause(): Promise<void> {
    if (this.player) {
      await this.player.pause();
    }
  }

  /**
   * The albums and the tracks that Spotify finds for what was typed, albums first.
   */
  async search(query: string, limit: number = 5): Promise<SpotifySearchResult[]> {
    const text = query.trim();
    if (!text) return [];
    if (!(await this.auth.ensureValidToken())) {
      throw new Error('Spotify session expired. Please re-authenticate.');
    }

    const path = `/search?q=${encodeURIComponent(text)}&type=album,track&limit=${limit}`;
    let response = await this.request(path);
    if (response.status === 401 && (await this.auth.refreshAccessToken())) {
      response = await this.request(path);
    }
    if (!response.ok) {
      throw new Error(`Spotify search failed: ${response.status} ${response.statusText}`.trim());
    }

    const data = await response.json();
    const artists = (item: any): string =>
      (item.artists ?? []).map((artist: { name: string }) => artist.name).join(', ');
    // the pictures of a cover come largest first
    const smallest = (images?: SpotifyImage[]): string | undefined => images?.[images.length - 1]?.url;
    // Spotify leaves gaps (null) in its lists at times
    const albums: SpotifySearchResult[] = (data?.albums?.items ?? [])
      .filter((album: any) => album?.uri)
      .map((album: any) => ({
        type: 'album',
        name: album.name,
        artists: artists(album),
        albumUri: album.uri,
        imageUrl: smallest(album.images),
      }));
    const tracks: SpotifySearchResult[] = (data?.tracks?.items ?? [])
      .filter((track: any) => track?.uri && track.album?.uri)
      .map((track: any) => ({
        type: 'track',
        name: track.name,
        artists: artists(track),
        albumUri: track.album.uri,
        trackUri: track.uri,
        imageUrl: smallest(track.album.images),
      }));
    return [...albums, ...tracks];
  }

  /**
   * Skips to the next track of the album that plays. The player reports the track once it has changed.
   */
  async nextTrack(): Promise<void> {
    await this.skip(player => player.nextTrack());
  }

  /**
   * Goes back, as players do: to the start of the track that plays if that is more than a few seconds in,
   * else to the track before it.
   */
  async previousTrack(): Promise<void> {
    await this.skip(async player => {
      // if the player does not say where it is, it is the track before
      const state = await player.getCurrentState?.().catch(() => null);
      if (state && state.position > RESTART_AFTER) {
        await player.seek(0);
      } else {
        await player.previousTrack();
      }
    });
  }

  private async skip(change: (player: any) => Promise<void>): Promise<void> {
    // there is nothing to skip while no album plays
    if (!this.player || !this.playing || !this.currentTrack) return;
    try {
      await change(this.player);
    } catch (error) {
      console.error('Error changing the Spotify track:', error);
      this.updateState({ error: 'Failed to change the track: ' + (error as Error).message });
    }
  }

  async stopPlayback(): Promise<void> {
    // nothing is wanted any more: a request that is still starting an album gives up at its next step
    this.wanted = null;
    this.wantedTrack = null;
    this.playing = null;
    this.currentTrack = null;
    try {
      await this.pause();
      this.updateState({ currentTrack: null });
    } catch (error) {
      console.error('Error stopping Spotify playback:', error);
      this.updateState({ error: 'Error stopping Spotify playback: ' + (error as Error).message });
    }
  }

  getCurrentTrackDisplay(): string {
    if (!this.currentTrack) return '';
    const artists = this.currentTrack.artists?.map(a => a.name).join(', ');
    return artists ? `${this.currentTrack.name} by ${artists}` : this.currentTrack.name;
  }

  getState(): SpotifyState {
    return {
      isAuthenticated: this.auth.isAuthenticated(),
      isLoading: this.isLoading,
      currentTrack: this.currentTrack,
      error: null,
    };
  }

  async validateScopes(): Promise<boolean> {
    return await this.auth.validateScopes();
  }

  async checkUserPremium(): Promise<boolean> {
    return await this.auth.checkUserPremium();
  }

  clearAuthData(): void {
    this.auth.clearAuthData();
    this.validatedToken = null;
    this.updateState({
      isAuthenticated: false,
      isLoading: false,
      currentTrack: null,
      error: null,
    });
  }

  getAuthUrl(): string {
    return this.auth.getAuthUrl();
  }

  isAuthenticated(): boolean {
    return this.auth.isAuthenticated();
  }
}
