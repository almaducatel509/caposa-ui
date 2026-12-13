"use client";
import { ShieldCheck, Lock, KeyRound } from "lucide-react";
import { useUserRoles } from "@/app/lib/useUserRoles";
import RoleCards from "@/app/components/settings/permissions/RoleCards";
import PermissionMatrix from "@/app/components/settings/permissions/PermissionMatrix";
import PageHeader from "@/app/components/header";

export default function PermissionsPage() {
  const { can, loading } = useUserRoles();

  if (loading) return null;

  if (!can("permissions.view")) {
    return (
      <div className="flex items-center gap-2 p-6 text-gray-500">
        <Lock size={18} /> Accès réservé à l'administration et à la direction.
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
    <PageHeader
        title="Permissions"
        subtitle="Configuration des rôles et contrôle des accès par module"
        icon={<KeyRound className="w-8 h-8 text-[#2E7D32]" />}
    />
      <RoleCards />
      <PermissionMatrix />
    </div>
  );
}