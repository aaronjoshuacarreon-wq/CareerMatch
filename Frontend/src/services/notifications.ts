import type { Database } from "../types/database.types";
import { getSupabaseClient } from "./supabase";

export type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];

export async function getNotifications(userId: string): Promise<NotificationRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .is("read_at", null);

  if (error) throw new Error(error.message);
}
