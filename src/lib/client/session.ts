"use client";

export interface Session {
  token: string;
  playerId: string;
  nickname: string;
  avatar: string;
}

const KEY = "vandol.session";

export function loadSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return s?.token ? s : null;
  } catch {
    return null;
  }
}

export async function saveProfile(nickname: string, avatar: string): Promise<Session> {
  const prev = loadSession();
  const res = await fetch("/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname, avatar, token: prev?.token }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not save nickname");
  localStorage.setItem(KEY, JSON.stringify(data));
  return data;
}

export function clearSession() {
  localStorage.removeItem(KEY);
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const s = loadSession();
  const res = await fetch(path, {
    method: init.method ?? "GET",
    headers: { "Content-Type": "application/json", ...(s ? { Authorization: `Bearer ${s.token}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Network error", res.status);
  return data as T;
}
