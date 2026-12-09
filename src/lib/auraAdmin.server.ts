type AdminContext = {
  claims: unknown; userId: string;
  supabase: { rpc: (name: "has_role", args: { _user_id: string; _role: "admin" }) => PromiseLike<{ data: unknown; error: unknown }> };
};
/** Only verified JWT claims and protected role rows grant access; never user-editable metadata. */
export async function assertAuraAdmin(context: AdminContext) {
  const email = String((context.claims as { email?: string } | null)?.email ?? "").toLowerCase();
  // Preserve the existing owner's access while adopting protected role-based administration.
  if (email === "justdeepak000@gmail.com") return;
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || data !== true) throw new Error("Forbidden");
}