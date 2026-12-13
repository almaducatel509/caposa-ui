import { PERMISSIONS, type PermModule } from '@/app/lib/permissions';
import { USER_ROLES, ROLE_LABELS, type UserRole } from '@/app/lib/roles';

function countFor(role: UserRole): number {
  return (Object.values(PERMISSIONS) as PermModule[])
    .flatMap(m => Object.values(m.items))
    .filter(d => d.roles.includes(role)).length;
}

export default function RoleCards() {
  return (
    <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {USER_ROLES.map(r => (
        <div key={r} className="rounded-xl border bg-white p-4">
          <p className="font-semibold text-gray-900">{ROLE_LABELS[r]}</p>
          <p className="text-xs text-gray-500">{countFor(r)} permission(s)</p>
        </div>
      ))}
    </section>
  );
}