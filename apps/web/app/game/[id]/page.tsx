import { GameRoom } from "@/components/game-room";
import { GoogleSignIn } from "@/components/google-sign-in";
import { HomeLink } from "@/components/home-link";
import { auth } from "@repo/auth";
import { headers } from "next/headers";

export default async function GamePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-emerald-900">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_55%)]" />
      {session?.user ? (
        <GameRoom routeParam={id} userId={session.user.id} />
      ) : (
        <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-20 text-center">
          <HomeLink className="mb-6" />
          <h1 className="font-display text-3xl font-bold text-white">
            Join game
          </h1>
          <p className="mt-3 text-emerald-100/80">
            Sign in to join this game.
          </p>
          <div className="mt-8">
            <GoogleSignIn callbackURL={`/game/${id}`} />
          </div>
        </div>
      )}
    </div>
  );
}
