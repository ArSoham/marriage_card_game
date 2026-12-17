"use client";

import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Watermark } from "@/components/Avatar";
import { EntryPanel, Title } from "@/components/EntryPanel";
import { PlayingCard } from "@/components/PlayingCard";
import { FullscreenButton } from "@/components/Overlays";
import { api } from "@/lib/client/session";

export default function Home() {
  const router = useRouter();

  return (
    <main className="relative min-h-dvh overflow-x-hidden bg-felt-800">
      <Watermark />
      <div className="absolute right-3 top-3 z-20">
        <FullscreenButton />
      </div>
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-5xl flex-col items-center justify-center gap-5 px-4 py-6 max-lg:landscape:flex-row max-lg:landscape:gap-8">
        <motion.div initial={{ y: -16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex flex-col items-center gap-2">
          <div className="flex -space-x-5 [--mini-h:56px] sm:[--mini-h:68px]">
            {["H-1-0", "S-13-0", "D-7-0"].map((c, i) => (
              <motion.div key={c} animate={{ rotate: (i - 1) * 14, y: i === 1 ? -6 : 0 }} transition={{ delay: 0.15 }}>
                <PlayingCard id={c} size="mini" />
              </motion.div>
            ))}
          </div>
          <Title />
          <p className="text-center font-bold text-cream/80 sm:text-lg">&ldquo;Taash khelne ho? Saathi haru bolau!&rdquo;</p>
        </motion.div>

        <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }} className="flex w-full max-w-md flex-col items-center gap-3">
          <EntryPanel
            mode="home"
            onCreate={async () => {
              const { code } = await api<{ code: string }>("/api/rooms", { method: "POST" });
              router.push(`/room/${code}`);
            }}
            onJoin={(_, code) => router.push(`/room/${code}`)}
          />
          <p className="text-xs text-cream/40">2–5 players · 3 decks + Man cards · no signup</p>
        </motion.div>
      </div>
    </main>
  );
}
