"use client";

import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Action } from "../game/engine";
import type { RoomView } from "../game/view";
import type { Reaction } from "../server/store";
import { api, ApiError } from "./session";

interface RoomPayload {
  view: RoomView;
  reactions: (Reaction & { age: number })[];
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

// Keeps one player's view of a room in sync: realtime pings when available, polling always as a safety net.
export function useRoom(code: string, enabled: boolean) {
  const [view, setView] = useState<RoomView | null>(null);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const version = useRef(0);
  const seenReactions = useRef(new Set<number>());

  const addReactions = useCallback((list: Reaction[]) => {
    const fresh = list.filter((r) => !seenReactions.current.has(r.id) && Date.now() - r.at < 6000);
    if (!fresh.length) return;
    fresh.forEach((r) => seenReactions.current.add(r.id));
    setReactions((cur) => [...cur.filter((r) => Date.now() - r.at < 6000), ...fresh]);
  }, []);

  const accept = useCallback(
    (p: RoomPayload) => {
      if (p.view.version >= version.current) {
        version.current = p.view.version;
        setView(p.view);
      }
      addReactions((p.reactions ?? []).map((r) => ({ ...r, at: Date.now() - r.age })));
    },
    [addReactions],
  );

  const refresh = useCallback(async () => {
    try {
      accept(await api<RoomPayload>(`/api/rooms/${code}`));
      setFatal(null);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 400 || e.status === 404)) setFatal(e);
    }
  }, [code, accept]);

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      await refresh();
      if (!stop) timer = setTimeout(loop, document.hidden ? 8000 : liveRef.current ? 4000 : 1500);
    };
    const liveRef = { current: false };
    loop();

    let channel: RealtimeChannel | null = null;
    if (supabase) {
      channel = supabase
        .channel(`room-${code}`)
        .on("broadcast", { event: "update" }, ({ payload }) => {
          if ((payload?.v ?? 0) > version.current) refresh();
        })
        .on("broadcast", { event: "reaction" }, ({ payload }) => addReactions([{ ...(payload as Reaction), at: Date.now() }]))
        .subscribe((status) => {
          liveRef.current = status === "SUBSCRIBED";
          setLive(liveRef.current);
        });
    }
    const onVis = () => !document.hidden && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
      if (channel) supabase?.removeChannel(channel);
    };
  }, [code, enabled, refresh, addReactions]);

  const act = useCallback(
    async (action: Action) => {
      setBusy(true);
      setError(null);
      try {
        accept(await api<RoomPayload>(`/api/rooms/${code}/action`, { method: "POST", body: { action, actionId: crypto.randomUUID() } }));
        return true;
      } catch (e) {
        setError((e as Error).message);
        refresh();
        return false;
      } finally {
        setBusy(false);
      }
    },
    [code, accept, refresh],
  );

  const join = useCallback(async () => {
    try {
      accept(await api<RoomPayload>(`/api/rooms/${code}/join`, { method: "POST" }));
      setFatal(null);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, [code, accept]);

  const react = useCallback(
    async (kind: string, target?: string) => {
      try {
        const { reaction } = await api<{ reaction: Reaction }>(`/api/rooms/${code}/react`, { method: "POST", body: { kind, target } });
        addReactions([{ ...reaction, at: Date.now() }]);
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [code, addReactions],
  );

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 3500);
    return () => clearTimeout(t);
  }, [error]);

  useEffect(() => {
    const t = setInterval(() => setReactions((cur) => cur.filter((r) => Date.now() - r.at < 6000)), 1000);
    return () => clearInterval(t);
  }, []);

  return { view, reactions, error, setError, fatal, busy, live, act, join, react, refresh };
}
