/**
 * Ad interface and stub. Real CrazyGames / Poki adapters are added at launch.
 * Portal rules the real adapters must follow (docs read 2026-12-13):
 *  - never reward the player when the ad errored or was unfilled
 *  - pause the game and mute audio during an ad, block input until it settles
 *  - no internal ad timers or cooldowns, no anti-adblock messaging
 */

export type RewardedPlacement = 'hint' | 'archive_unlock';
export type MidgamePlacement = 'practice_next';

export interface Ads {
  /** Resolves true ONLY if the ad completed. On error, unfilled or adblock resolve false. */
  rewarded(placement: RewardedPlacement): Promise<boolean>;
  /** Midgame / interstitial. The platform decides whether an ad actually plays. */
  midgame(placement: MidgamePlacement): Promise<void>;
}

export interface PlatformGame {
  loadingFinished(): void;
  /** First input of a puzzle, and after every pause or ad. */
  gameplayStart(): void;
  /** Win, pause menu, leaving to menus, and before any ad. */
  gameplayStop(): void;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class StubAds implements Ads {
  private readonly fail = new URLSearchParams(location.search).get('ads') === 'fail';

  async rewarded(placement: RewardedPlacement): Promise<boolean> {
    console.log('[ads] rewarded requested:', placement, this.fail ? '(forced fail)' : '');
    await sleep(1000);
    return !this.fail;
  }

  async midgame(placement: MidgamePlacement): Promise<void> {
    console.log('[ads] midgame requested:', placement);
    await sleep(300);
  }
}

export class StubPlatform implements PlatformGame {
  loadingFinished(): void {
    console.log('[platform] loadingFinished');
  }
  gameplayStart(): void {
    console.log('[platform] gameplayStart');
  }
  gameplayStop(): void {
    console.log('[platform] gameplayStop');
  }
}

export const ads: Ads = new StubAds();
export const platform: PlatformGame = new StubPlatform();
