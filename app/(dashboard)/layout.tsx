import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DashboardShell } from "@/components/dashboard/shell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Fetch org membership
  const { data: membership } = await supabase
    .from("organization_members")
    .select("org_id, role, organizations(id, name, slug, onboarding_done)")
    .eq("user_id", user.id)
    .limit(1)
    .single();

  // If no org, go to onboarding
  if (!membership && !isOnboardingPath()) {
    redirect("/onboarding");
  }

  const orgsRaw = membership?.organizations as
    | { id: string; name: string; slug: string; onboarding_done: boolean }[]
    | { id: string; name: string; slug: string; onboarding_done: boolean }
    | null;
  const org = Array.isArray(orgsRaw) ? (orgsRaw[0] ?? null) : orgsRaw;

  // If org exists but onboarding not done, redirect to onboarding (unless already there)
  if (org && !org.onboarding_done) {
    redirect("/onboarding");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  const { data: subscription } = org
    ? await supabase
        .from("subscriptions")
        .select("*")
        .eq("org_id", org.id)
        .single()
    : { data: null };

  return (
    <DashboardShell
      user={{ id: user.id, email: user.email!, name: profile?.full_name ?? user.email! }}
      org={org}
      membership={membership ? { role: membership.role } : null}
      subscription={subscription}
    >
      {children}
    </DashboardShell>
  );
}

function isOnboardingPath() {
  // Checked by middleware, but keep as safety valve
  return false;
}
