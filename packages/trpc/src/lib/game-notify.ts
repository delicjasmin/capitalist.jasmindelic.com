export async function notifyGameRoomUpdate(gameId: string): Promise<void> {
  const apiUrl = process.env.API_URL ?? "http://localhost:3001";
  const secret = process.env.INTERNAL_API_SECRET;

  if (!secret) {
    return;
  }

  try {
    await fetch(`${apiUrl}/internal/games/${gameId}/broadcast`, {
      method: "POST",
      headers: {
        "x-internal-secret": secret,
      },
    });
  } catch {
    // Live sync is best-effort; clients fall back to polling.
  }
}
