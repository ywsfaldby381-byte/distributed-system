"use client";

/*
 * ============================================================================
 * P2PChat.tsx — Simplified Public Room Chat Component.
 *
 * DISTRIBUTED SYSTEMS REQUIREMENT 8: P2P ARCHITECTURE
 *
 * This component demonstrates Group Communication via Pub-Sub using Supabase
 * Realtime Broadcast as an EVENT BROKER. Every connected client broadcasts
 * messages to all other clients on the same channel. Scales naturally to N
 * participants because the broker fan-out handles distribution — there is no
 * point-to-point mesh overhead.
 *
 * ARCHITECTURAL NOTE (Lecture 8):
 *   Many-to-many (Pub/Sub via broker) — Scales well, centralised broker.
 *   This is the Public Room pattern used for auction group negotiation.
 * ============================================================================
 */

import { useEffect, useState, useRef, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Send, MessageSquare, Wifi, WifiOff, Users } from "lucide-react";

interface Props {
  auctionId: string;
  userId: string;
}

interface ChatMessage {
  senderId: string;
  text: string;
  timestamp: number;
}

export default function P2PChat({ auctionId, userId }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [connected, setConnected] = useState(false);
  const [peers, setPeers] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const supabase = useRef(createClient()).current;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ====================================================================
  // PUBLIC ROOM — Supabase Realtime Broadcast (Group Communication)
  // ====================================================================
  useEffect(() => {
    const channel = supabase.channel(`public_chat_${auctionId}`);

    // DISTRIBUTED SYSTEMS: Group Communication & Pub/Sub (Lecture 6).
    // All connected clients broadcast to all others via the Event Broker.
    channel.on("broadcast", { event: "message" }, ({ payload }) => {
      if (payload.senderId === userId) return;
      const msg: ChatMessage = {
        senderId: payload.senderId,
        text: payload.text,
        timestamp: payload.timestamp,
      };
      setMessages((prev) => [...prev, msg]);
    });

    // Track presence so we know how many people are in the room
    channel.on("presence", { event: "sync" }, () => {
      try {
        const state = channel.presenceState() as Record<string, Array<Record<string, string>>>;
        const otherIds: string[] = [];
        for (const key in state) {
          for (const entry of state[key]) {
            if (entry && entry.userId && entry.userId !== userId && !otherIds.includes(entry.userId)) {
              otherIds.push(entry.userId);
            }
          }
        }
        setPeers(otherIds.length + 1);
      } catch { /* */ }
    });

    channelRef.current = channel;

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        setConnected(true);
        setError(null);
        await channel.track({ userId });
      }
    });

    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
      setConnected(false);
      setPeers(1);
    };
  }, [auctionId, userId, supabase]);

  // ====================================================================
  // SEND
  // ====================================================================

  const sendMessage = useCallback(() => {
    const text = input.trim();
    if (!text) return;
    setInput("");

    const msg: ChatMessage = { senderId: userId, text, timestamp: Date.now() };

    // DISTRIBUTED SYSTEMS: Group Communication via Pub/Sub — message is
    // broadcast to all subscribers through the Event Broker.
    const ch = channelRef.current;
    if (ch) {
      ch.send({ type: "broadcast", event: "message", payload: msg });
      setMessages((prev) => [...prev, msg]);
    }

    inputRef.current?.focus();
  }, [input, userId]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // ====================================================================
  // RENDER
  // ====================================================================

  return (
    <div className="bg-white rounded-xl border border-brand-secondary shadow-sm overflow-hidden">
      {/* ── Header bar ─────────────────────────── */}
      <div className="px-5 py-3 border-b border-brand-secondary/30 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-brand-primary font-semibold text-sm">
          <MessageSquare className="w-4 h-4" />
          Live Auction Room Chat (Pub/Sub Broadcast)
        </div>
        <span
          className={`flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border font-medium ${
            connected
              ? "bg-green-500/10 text-green-600 border-green-500/30"
              : "bg-slate-100 text-slate-500 border-slate-300"
          }`}
        >
          {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          {connected ? `${peers} connected` : "Connecting..."}
        </span>
      </div>

      {/* ── Error ──────────────────────────────── */}
      {error && (
        <div className="mx-5 mt-3 bg-red-400/10 text-red-500 border border-red-400/20 rounded-lg px-4 py-2.5 text-sm">
          {error}
        </div>
      )}

      {/* ── Messages ───────────────────────────── */}
      <div className="h-72 overflow-y-auto px-5 py-4 space-y-2.5">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <MessageSquare className="w-8 h-8 text-slate-300 mb-2" />
            <p className="text-slate-400 text-sm">
              {connected
                ? "No messages yet. Be the first!"
                : "Connecting to public room..."}
            </p>
          </div>
        ) : (
          messages.map((msg, i) => {
            const isMine = msg.senderId === userId;
            return (
              <div
                key={i}
                className={`flex ${isMine ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                    isMine
                      ? "bg-brand-primary text-white rounded-br-md"
                      : "bg-brand-secondary/30 text-slate-700 rounded-bl-md"
                  }`}
                >
                  {!isMine && (
                    <div className="text-xs font-medium opacity-60 mb-0.5">
                      {msg.senderId.slice(0, 8)}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                  <div
                    className={`text-[10px] mt-1 ${
                      isMine ? "text-white/60" : "text-slate-400"
                    }`}
                  >
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Input ──────────────────────────────── */}
      <div className="px-5 py-4 border-t border-brand-secondary/50 flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Message the room..."
          disabled={!connected}
          className="flex-1 bg-white text-slate-800 rounded-lg px-4 py-2.5 border border-brand-secondary focus:border-brand-primary focus:outline-none focus:ring-0 placeholder:text-slate-400 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
        />
        <button
          onClick={sendMessage}
          disabled={!input.trim() || !connected}
          className="flex items-center justify-center gap-2 bg-brand-primary hover:bg-brand-primary/90 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold px-5 py-2.5 rounded-lg transition-colors shadow-sm"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>

      {/* ── Footer ──────────────────────────────── */}
      <div className="px-5 pb-3 flex items-center justify-between text-xs text-slate-400">
        <span>{peers} participant{peers !== 1 ? "s" : ""} in room</span>
        <span className="text-[10px] opacity-60">
          <Users className="w-3 h-3 inline-block mr-1" />
          Via Supabase Realtime &bull; Pub/Sub Broadcast
        </span>
      </div>
    </div>
  );
}
