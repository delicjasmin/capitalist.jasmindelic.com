export const GIVE_UP_VOTE_DURATION_MS = 30_000;
export const GIVE_UP_COOLDOWN_SECONDS = 120;

export interface GiveUpVotePublic {
  initiatorId: string;
  startedAtMs: number;
  expiresAtMs: number;
  yesVoterIds: string[];
  neededYes: number;
}

export interface GiveUpVoteStatus {
  vote: GiveUpVotePublic | null;
  cooldownUntilMs: number | null;
}
