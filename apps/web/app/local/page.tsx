import { LocalGameRoom } from "@/components/local-game-room";
import { auth } from "@repo/auth";
import { headers } from "next/headers";

export default async function LocalGamePage() {
  // Optional: signed-in name for Player 1. Local play itself is IndexedDB-only
  // and must keep working if Postgres/auth is unavailable.
  let hostName = "Player 1";
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    const name = session?.user?.name?.trim();
    if (name) {
      hostName = name;
    }
  } catch {
    // ignore — local game does not need the database
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-emerald-900">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_55%)]" />
      <LocalGameRoom hostName={hostName} />
    </div>
  );
}
