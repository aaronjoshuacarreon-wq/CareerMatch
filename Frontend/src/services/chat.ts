import type { Database } from "../types/database.types";
import { getSupabaseClient } from "./supabase";

export type ChatMessageRow =
  Database["public"]["Tables"]["chat_messages"]["Row"];

export type ChatThreadSummary = {
  conversationId: string;
  preview: string;
  updatedAt: string;
};

export async function getAllChatMessages(
  userId: string,
): Promise<ChatMessageRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export function groupConversations(
  messages: ChatMessageRow[],
): ChatThreadSummary[] {
  const map = new Map<string, ChatThreadSummary>();
  for (const msg of messages) {
    const existing = map.get(msg.conversation_id);
    if (!existing) {
      map.set(msg.conversation_id, {
        conversationId: msg.conversation_id,
        preview:
          msg.sender === "user"
            ? msg.content.slice(0, 60)
            : "CareerMatch AI conversation",
        updatedAt: msg.created_at,
      });
    } else {
      existing.updatedAt = msg.created_at;
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export async function sendCareerChatMessage(
  conversationId: string,
  message: string,
): Promise<{
  userMessage: ChatMessageRow | null;
  assistantMessage: ChatMessageRow | null;
}> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke("career-chat", {
    body: { conversationId, message },
  });

  if (error) {
    let detailed = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) {
        const body = await ctx.json();
        if (body?.error) detailed = String(body.error);
      }
    } catch {
      // keep default error message
    }
    throw new Error(
      detailed.includes("Failed to send a request")
        ? "The career-chat Edge Function is not deployed yet. Deploy it with `supabase functions deploy career-chat` and set `GEMINI_API_KEY`."
        : detailed,
    );
  }

  if (data && typeof data === "object" && "error" in data && data.error) {
    throw new Error(String(data.error));
  }

  return data as {
    userMessage: ChatMessageRow | null;
    assistantMessage: ChatMessageRow | null;
  };
}
