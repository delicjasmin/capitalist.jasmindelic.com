import { GameRoom } from "@/components/game-room";

export default async function GamePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="relative flex min-h-full flex-col overflow-hidden bg-emerald-900">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_55%)]" />
      <GameRoom gameId={id} />
    </div>
  );
}
