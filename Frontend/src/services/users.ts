import { getSupabaseClient } from "./supabase";
import type { ProfileRow } from "./verification";

export async function getAllUsers(): Promise<ProfileRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function promoteToAdmin(userId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("promote_to_admin", {
    p_user_id: userId,
  });

  if (error) throw new Error(error.message);
}

export async function setAdminStatus(
  userId: string,
  enabled: boolean,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("set_admin_status", {
    p_user_id: userId,
    p_enabled: enabled,
  });

  if (error) throw new Error(error.message);
}

export type CreateAdminInput = {
  email: string;
  password: string;
  fullName: string;
  campus: string;
};

/**
 * Calls the `manage-admin` Supabase Edge Function to create a new verified
 * Admin account without exposing the service_role key to the browser.
 */
export async function createAdminAccount(
  input: CreateAdminInput,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke("manage-admin", {
    body: input,
  });

  if (error) {
    throw new Error(
      error.message.includes("Failed to send a request")
        ? "The manage-admin Edge Function is not deployed yet. You can still promote any existing verified user to Admin below."
        : error.message,
    );
  }

  if (data && typeof data === "object" && "error" in data && data.error) {
    throw new Error(String(data.error));
  }
}
