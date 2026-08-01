export const REMATCH_VOTE_DURATION_MS = 30_000;
export const REMATCH_WINDOW_MS = 10 * 60 * 1000;

export interface RematchVotePublic {
  initiatorId: string;
  startedAtMs: number;
  expiresAtMs: number;
  yesVoterIds: string[];
  neededYes: number;
}

export interface RematchVoteStatus {
  vote: RematchVotePublic | null;
  /** False once consumed, outside the window, or otherwise ineligible. */
  eligible: boolean;
}

export interface RematchReadyPayload {
  id: string;
  code: string;
}
