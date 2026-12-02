'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, UIMessage } from 'ai';
import {
  AlertCircle,
  Bot,
  Loader2,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useAppState } from '@/context/AppStateContext';
import { AI_CHAT_RESET_EVENT } from '@/lib/ai-chat-events';

/** Server totalMs is 60s; one client safety net 10s later. */
const CLIENT_SAFETY_MS = 70000;

function extractTextFromMessage(message: UIMessage): string {
  return message.parts
    .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
    .map((part) => part.text)
    .join('');
}

function extractBookPaths(text: string): string[] {
  const matches = text.match(/\/book\/[a-f0-9]{24}/gi) ?? [];
  return Array.from(new Set(matches));
}

function formatAiError(error: Error | string): string {
  let raw = (typeof error === 'string' ? error : error.message)?.trim();
  if (!raw) {
    return 'Could not reach AI Trip Assistant. Check GOOGLE_GENERATIVE_AI_API_KEY in .env.local.';
  }
  try {
    const parsed = JSON.parse(raw) as { error?: string; message?: string };
    if (parsed.error) raw = parsed.error;
    else if (parsed.message) raw = parsed.message;
  } catch {
    // Not JSON; keep raw message
  }
  const lower = raw.toLowerCase();
  if (lower.includes('timeout') || lower.includes('took too long')) {
    return 'The AI took too long to respond. Please try again.';
  }
  if (lower.includes('401') || lower.includes('api key') || lower.includes('permission_denied')) {
    return 'Invalid or unauthorized Google Gemini API key. Check GOOGLE_GENERATIVE_AI_API_KEY.';
  }
  if (lower.includes('404') || lower.includes('not found') || lower.includes('not supported')) {
    return 'The configured Gemini model is unavailable. Set GEMINI_MODEL in .env.local to a supported model.';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('rate limit')) {
    return 'Gemini API quota or rate limit exceeded. Please wait a moment and try again.';
  }
  return raw;
}

/** One chat session. Keyed by user id, so it is thrown away on account switch. */
function AiChatPanel({
  userId,
  resetSignal,
}: {
  userId: string | null;
  resetSignal: number;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [errorBubble, setErrorBubble] = useState<string | null>(null);
  const lastUserText = useRef('');

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/ai/chat',
        credentials: 'include',
        // Sent on every request so the server can drop stale cross-account history.
        body: { userId },
      }),
    [userId]
  );

  const { messages, sendMessage, status, stop, setMessages } = useChat({
    transport,
    onError: (err) => setErrorBubble(formatAiError(err)),
    onFinish: ({ isAbort, isError, message }) => {
      if (
        isAbort ||
        isError ||
        (message?.role === 'assistant' && !extractTextFromMessage(message))
      ) {
        setErrorBubble(
          'The AI could not complete that response. Please try again.'
        );
      }
    },
  });

  // Explicit reset via the auth event (logout/login/register).
  useEffect(() => {
    stop();
    setMessages([]);
    setInput('');
    setErrorBubble(null);
    lastUserText.current = '';
    setIsOpen(false);
  }, [resetSignal, setMessages, stop]);

  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener('open-ai-assistant', handleOpen);
    return () => window.removeEventListener('open-ai-assistant', handleOpen);
  }, []);

  const isStreaming = status === 'submitted' || status === 'streaming';

  // Single client safety timeout - no short 30s fetch timer, no 32s timer.
  useEffect(() => {
    if (!isStreaming) return;
    const timer = setTimeout(() => {
      stop();
      setErrorBubble('The AI took too long to respond. Please try again.');
    }, CLIENT_SAFETY_MS);
    return () => clearTimeout(timer);
  }, [isStreaming, stop]);

  const toolStatus = useMemo(() => {
    if (status !== 'streaming') return null;
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === 'assistant');
    const toolParts = (lastAssistant?.parts ?? []).filter((p) =>
      p.type.startsWith('tool-')
    ) as { toolName?: string }[];
    const last = toolParts[toolParts.length - 1];
    const name = last?.toolName ?? '';
    if (name.includes('search')) return 'Searching buses...';
    if (name.includes('seat')) return 'Checking seats...';
    if (name.toLowerCase().includes('booking')) return 'Fetching your bookings...';
    return toolParts.length > 0 ? 'Running live tools...' : null;
  }, [messages, status]);

  const handleSend = async (promptText?: string) => {
    const query = (promptText ?? input).trim();
    if (!query || isStreaming) return;
    if (!promptText) setInput('');
    lastUserText.current = query;
    setErrorBubble(null);
    try {
      await sendMessage({ text: query });
    } catch (err) {
      setErrorBubble(
        err instanceof Error ? formatAiError(err) : 'Failed to reach AI Trip Assistant.'
      );
    }
  };

  const quickPrompts = [
    'Find buses between two cities',
    'Show cheapest sleeper buses',
    'What are my current bookings?',
  ];

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Ask AI Trip Assistant"
          title="Ask AI Trip Assistant"
          className="fixed bottom-4 right-4 z-40 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#0B6FD0] p-0 text-white shadow-[0_8px_24px_rgba(11,111,208,0.35)] transition-all hover:scale-105 hover:bg-[#095BAD] sm:bottom-6 sm:right-6"
        >
          <Sparkles className="h-6 w-6" />
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-[80px] left-3 right-3 z-50 flex h-[calc(100dvh-96px)] max-h-none w-auto flex-col overflow-hidden rounded-[20px] border border-[#E8EDF5] bg-white shadow-[0_16px_48px_rgba(15,23,42,0.14)] sm:bottom-[84px] sm:left-auto sm:right-6 sm:h-[calc(100dvh-100px)] sm:max-h-[760px] sm:min-h-[420px] sm:w-[400px] sm:max-w-[calc(100vw-24px)]">
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between bg-[#0B6FD0] px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold">AI Trip Assistant</h3>
                <p className="text-[11px] text-white/80">
                  Live Tool Calling • Gemini
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-full p-1 text-white/80 hover:bg-white/15 hover:text-white"
              aria-label="Close AI assistant"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Messages */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#F7F9FC] p-[14px] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#CBD5E1]">
            {messages.length === 0 && (
              <div className="rounded-2xl rounded-bl-sm border border-[#E8EDF5] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#0F172A] shadow-2xs">
                Hi! I am connected to YatraBus&apos;s live data. Ask me
                about routes, fares, open window vs. aisle seats, or your own
                bookings!
              </div>
            )}

            {messages.map((msg) => {
              const text = extractTextFromMessage(msg);
              const bookLinks =
                msg.role === 'assistant' ? extractBookPaths(text) : [];
              if (!text && msg.role === 'assistant') return null;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed [overflow-wrap:anywhere] ${
                      msg.role === 'user'
                        ? 'rounded-br-sm bg-[#0B6FD0] text-white'
                        : 'rounded-bl-sm border border-[#E8EDF5] bg-[#F1F5F9] text-[#0F172A]'
                    }`}
                  >
                    <p>{text}</p>
                    {bookLinks.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {bookLinks.map((path) => (
                          <Link
                            key={path}
                            href={path}
                            onClick={() => setIsOpen(false)}
                            className="inline-block rounded-full bg-[#EAF3FC] px-3 py-1 text-[11px] font-semibold text-[#0B6FD0] hover:bg-[#D6E9FA]"
                          >
                            Select Seats →
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isStreaming && (
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span className="flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B6FD0]" />
                  <span>
                    {status === 'submitted'
                      ? 'Thinking...'
                      : toolStatus ?? 'Thinking...'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    stop();
                    setErrorBubble(
                      'The AI response was stopped. Please try again.'
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E8EDF5] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#64748B] hover:bg-[#F1F5F9]"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  Stop
                </button>
              </div>
            )}

            {errorBubble && (
              <div className="flex flex-col gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FDECEC] p-3 text-xs text-[#DC2626]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{errorBubble}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const retry = lastUserText.current;
                    setErrorBubble(null);
                    if (retry) void handleSend(retry);
                  }}
                  className="ml-5 w-fit rounded-full border border-[#DC2626]/30 bg-white px-3 py-1 text-[11px] font-semibold text-[#DC2626] hover:bg-[#FDECEC]"
                >
                  Try again
                </button>
              </div>
            )}
          </div>

          {/* Quick Prompt Chips */}
          <div className="flex shrink-0 flex-nowrap gap-2 overflow-x-auto border-t border-[#E8EDF5] bg-white px-3 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {quickPrompts.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isStreaming}
                onClick={() => void handleSend(chip)}
                className="shrink-0 whitespace-nowrap rounded-full border border-[#BBD9F5] bg-[#EAF3FC] px-3 py-1.5 text-[12.5px] font-medium text-[#0B6FD0] transition-colors hover:bg-[#D6E9FA] disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex shrink-0 items-center gap-2 border-t border-[#E8EDF5] bg-white px-3 py-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about routes, fares, seats..."
              className="h-[42px] flex-1 rounded-full border border-[#E8EDF5] bg-[#F1F5F9] px-4 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0B6FD0] focus:bg-white focus:ring-2 focus:ring-[#BBD9F5] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isStreaming || !input.trim()}
              className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-[#0B6FD0] text-white hover:bg-[#095BAD] disabled:opacity-50"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

/** Identity-aware wrapper: remounting by key clears all messages/state. */
export default function AiChatDrawer() {
  const { currentUser } = useAppState();
  const userId = currentUser?.id ?? null;
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    const handleReset = () => setResetSignal((n) => n + 1);
    window.addEventListener(AI_CHAT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(AI_CHAT_RESET_EVENT, handleReset);
  }, []);

  return (
    <AiChatPanel
      key={`${userId ?? 'guest'}-${resetSignal}`}
      userId={userId}
      resetSignal={resetSignal}
    />
  );
}
