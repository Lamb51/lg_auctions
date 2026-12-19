import { redirect } from "next/navigation";
import { getUserAndProfile } from "@/lib/supabase/server";

export async function requireAdmin() {
  const ctx = await getUserAndProfile();
  if (!ctx.user) redirect("/login?next=/admin");
  if (!ctx.profile?.is_admin) redirect("/");
  return ctx;
}
