import type { VotePublic } from "./vote";

export const GIVE_UP_COOLDOWN_SECONDS = 120;

export interface GiveUpVoteStatus {
  vote: VotePublic | null;
  cooldownUntilMs: number | null;
}
