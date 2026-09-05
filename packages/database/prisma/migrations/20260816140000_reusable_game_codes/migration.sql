-- Allow the same join code on finished history rows while only one live lobby owns it.
-- Drop rematch-consume tracking (rematch is available for the finished session; codes reuse via partial unique).

ALTER TABLE "game" DROP COLUMN IF EXISTS "rematchConsumedAt";

DROP INDEX IF EXISTS "game_code_key";

CREATE UNIQUE INDEX "game_active_code_key"
  ON "game" ("code")
  WHERE "status" IN ('WAITING', 'IN_PROGRESS');
