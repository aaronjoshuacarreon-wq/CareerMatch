import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  type ChatMessageRow,
  getAllChatMessages,
  groupConversations,
  sendCareerChatMessage,
} from "../../services/chat";
import { formatDateTime } from "../../utils/roles";

type CareerChatPageProps = {
  userId: string;
};

const STARTER_PROMPTS = [
  "Which listed partner companies or roles fit my skills?",
  "How can I improve my resume for an OJT internship?",
  "What interview questions should I prepare for?",
];

export function CareerChatPage({ userId }: CareerChatPageProps) {
  const [messages, setMessages] = useState<ChatMessageRow[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string>(
    () => crypto.randomUUID(),
  );
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getAllChatMessages(userId)
      .then((rows) => {
        if (!active) return;
        setMessages(rows);
        const threads = groupConversations(rows);
        if (threads[0]) {
          setActiveConversationId(threads[0].conversationId);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Could not load chat history.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const threads = useMemo(() => groupConversations(messages), [messages]);
  const activeMessages = useMemo(
    () => messages.filter((m) => m.conversation_id === activeConversationId),
    [messages, activeConversationId],
  );

  function startNewChat() {
    setActiveConversationId(crypto.randomUUID());
    setError("");
  }

  async function sendText(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError("");
    try {
      const { userMessage, assistantMessage } = await sendCareerChatMessage(
        activeConversationId,
        trimmed,
      );
      setMessages((prev) => {
        const next = [...prev];
        if (userMessage) next.push(userMessage);
        if (assistantMessage) next.push(assistantMessage);
        return next;
      });
      setInput("");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not send message.",
      );
    } finally {
      setSending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendText(input);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <aside className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs lg:col-span-4">
        <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
          <h2 className="text-sm font-bold text-[#17223F]">Conversations</h2>
          <button
            type="button"
            onClick={startNewChat}
            className="rounded-lg cm-gradient px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
          >
            + New Chat
          </button>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-[#64748B]">
            Loading history...
          </p>
        ) : threads.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#64748B]">
            Start your first CareerMatch AI conversation.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {threads.map((t) => (
              <li key={t.conversationId}>
                <button
                  type="button"
                  onClick={() => setActiveConversationId(t.conversationId)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                    activeConversationId === t.conversationId
                      ? "border-[#121B43] bg-[#F1EFFD]"
                      : "border-[#E5E7EB] bg-white hover:bg-[#F8F9FC]"
                  }`}
                >
                  <p className="truncate font-semibold text-[#17223F]">
                    {t.preview}
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    {formatDateTime(t.updatedAt)}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="flex min-h-[520px] flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs lg:col-span-8">
        <div className="border-b border-[#E5E7EB] pb-3">
          <h2 className="text-base font-bold text-[#17223F]">
            CareerMatch AI Assistant
          </h2>
          <p className="text-xs text-[#64748B]">
            Ask about career advice, resume tips, or listed partner companies
            and jobs.
          </p>
        </div>

        <div className="my-4 flex-1 space-y-3 overflow-y-auto pr-1">
          {activeMessages.length === 0 ? (
            <div className="space-y-3 py-8 text-center">
              <p className="text-sm text-[#64748B]">
                Try one of these questions to get started:
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendText(prompt)}
                    className="rounded-full border border-[#E5E7EB] bg-[#F8F9FC] px-3.5 py-2 text-xs font-medium text-[#17223F] transition hover:border-[#363E99] hover:text-[#363E99]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.sender === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.sender === "user"
                      ? "cm-gradient text-white"
                      : "border border-[#E5E7EB] bg-[#F8F9FC] text-[#17223F]"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8F9FC] px-4 py-3 text-xs font-medium text-[#64748B]">
                CareerMatch AI is thinking...
              </div>
            </div>
          )}
        </div>

        <div>
          {error && (
            <p
              role="alert"
              className="mb-3 rounded-lg bg-[#fff0f0] px-3 py-2 text-xs text-[#9c1b2e]"
            >
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={4000}
              placeholder="Ask about resumes, interviews, or partner companies..."
              className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] px-4 py-2.5 text-sm text-[#17223F] focus:border-[#363E99] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="rounded-xl cm-gradient px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
            >
              {sending ? "Sending..." : "Send"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
