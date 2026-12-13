// app/dashboard/page.tsx — Server Component
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { homeRouteFor, normalizeRoles } from "@/app/lib/roles";

export default async function DashboardPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login?callbackUrl=/dashboard");
  }

  const roles = normalizeRoles((session.user as { roles?: unknown }).roles);
  const route = homeRouteFor(roles);

  // Rôle inconnu → pas de repli silencieux sur caissier
  redirect(route ?? "/login?error=no_role");
}