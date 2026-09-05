export interface VotePublic {
  initiatorId: string;
  startedAtMs: number;
  expiresAtMs: number;
  yesVoterIds: string[];
  neededYes: number;
}

export const VOTE_DURATION_MS = 30_000;
