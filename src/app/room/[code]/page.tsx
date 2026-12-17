"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { Watermark } from "@/components/Avatar";
import { GameTable } from "@/components/GameTable";
import { Lobby } from "@/components/Lobby";
import { EntryPanel, Title } from "@/components/EntryPanel";
import { clearSession, loadSession, type Session } from "@/lib/client/session";
import { useRoom } from "@/lib/client/useRoom";

export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const code = use(params).code.toUpperCase();
  const [session, setSession] = useState<Session | null>(null);
  const [checked, setChecked] = useState(false);
  const room = useRoom(code, !!session);
  const joinTried = useRef(false);

  useEffect(() => {
    setSession(loadSession());
    setChecked(true);
  }, []);

  // Remember the room so the home screen can offer "Continue last room".
  useEffect(() => {
    if (room.view?.me) localStorage.setItem("vandol.lastRoom", code);
  }, [room.view?.me, code]);

  useEffect(() => {
    if (room.fatal?.status === 401) {
      clearSession();
      setSession(null);
    }
  }, [room.fatal]);

  // Opening the invite link means "seat me": join automatically while the lobby is open.
  const { view, join } = room;
  useEffect(() => {
    if (!view || view.me || joinTried.current) return;
    if (view.status === "lobby" && view.seats.length < 5) {
      joinTried.current = true;
      join();
    }
  }, [view, join]);

  if (!checked) return <Splash />;

  if (!session)
    return (
      <Shell>
        <Title small />
        <p className="text-center font-bold text-cream/80">
          Room <span className="font-display tracking-widest text-marigold">{code}</span> ma bolayeko chha!
        </p>
        <EntryPanel mode="invite" onReady={setSession} />
      </Shell>
    );

  if (room.fatal && room.fatal.status !== 401 && !view)
    return (
      <Shell>
        <Title small />
        <p className="text-center text-lg font-bold">{room.fatal.message}</p>
        <Link href="/" className="rounded-xl bg-marigold px-6 py-3 font-display text-lg font-extrabold text-ink">
          Back home
        </Link>
      </Shell>
    );

  if (!view) return <Splash />;

  if (!view.me)
    return (
      <Shell>
        <Title small />
        {view.status === "lobby" && view.seats.length < 5 ? (
          <Loader2 className="h-8 w-8 animate-spin text-marigold" />
        ) : (
          <p className="text-center text-lg font-bold">
            {view.seats.length >= 5 ? "Table full chha (5/5)." : "Yo room ma game chaliraheko chha. Round sakiye pachi feri try gara."}
          </p>
        )}
        {room.error && <p className="font-bold text-red-300">{room.error}</p>}
        <Link href="/" className="rounded-xl bg-cream/10 px-6 py-3 font-bold">
          Back home
        </Link>
      </Shell>
    );

  if (view.status === "lobby") return <Lobby room={room} view={view} />;
  return <GameTable room={room} view={view} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative min-h-dvh bg-felt-800">
      <Watermark />
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 px-5 py-8">{children}</div>
    </main>
  );
}

function Splash() {
  return (
    <Shell>
      <Title small />
      <Loader2 className="h-8 w-8 animate-spin text-marigold" />
    </Shell>
  );
}
