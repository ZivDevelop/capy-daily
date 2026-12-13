import { synth } from '../audio/synth';
import { ads, type MidgamePlacement, type RewardedPlacement } from './ads';
import { track } from './analytics';

/**
 * Wraps one ad call: silences audio and tells the UI to block input until the ad settles.
 * Rewarded results are `true` only when the ad completed. Errors never grant a reward.
 */
export async function showRewarded(placement: RewardedPlacement, busy: (b: boolean) => void): Promise<boolean> {
  busy(true);
  synth.setDucked(true);
  let ok = false;
  try {
    ok = await ads.rewarded(placement);
  } catch {
    ok = false;
  } finally {
    synth.setDucked(false);
    busy(false);
  }
  track('ad_rewarded_shown', { placement, completed: ok ? 1 : 0 });
  return ok;
}

export async function showMidgame(placement: MidgamePlacement, busy: (b: boolean) => void): Promise<void> {
  busy(true);
  synth.setDucked(true);
  try {
    await ads.midgame(placement);
  } catch {
    /* the game stays playable when ads fail */
  } finally {
    synth.setDucked(false);
    busy(false);
  }
  track('ad_interstitial_shown', { placement });
}
