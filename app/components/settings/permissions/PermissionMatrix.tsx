'use client';
import { useState } from 'react';
import { Check, Minus, Info, Users, Wallet, Landmark, Vault, FileText, Settings } from 'lucide-react';
import { PERMISSIONS, type PermModule } from '@/app/lib/permissions';
import { USER_ROLES, ROLE_LABELS } from '@/app/lib/roles';

const MODULE_ICONS: Record<string, typeof Users> = {
  members: Users, cash: Wallet, loans: Landmark, treasury: Vault, reports: FileText, settings: Settings,
};

export default function PermissionMatrix() {
  const modules = Object.entries(PERMISSIONS) as [string, PermModule][];
  const [active, setActive] = useState(modules[0][0]);
  const current = modules.find(([code]) => code === active)![1];

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      {/* Onglets — même rendu que Actifs / Archive */}
      <nav className="flex gap-2 overflow-x-auto border-b border-gray-100 px-4">
        {modules.map(([code, mod]) => {
          const Icon = MODULE_ICONS[code] ?? Settings;
          const isActive = code === active;
          return (
            <button
              key={code}
              onClick={() => setActive(code)}
              className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-4 text-sm transition-colors ${
                isActive
                  ? 'border-[#2E7D32] font-semibold text-[#1B5E20]'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <Icon size={16} />
              {mod.label}
              <span className={`rounded-md px-1.5 text-xs ${isActive ? 'bg-[#DDEAD5] text-[#1B5E20]' : 'bg-gray-100 text-gray-500'}`}>
                {Object.keys(mod.items).length}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gradient-to-b from-[#DDEAD5] to-[#F9F9F6] text-xs font-semibold uppercase tracking-wide text-gray-600">
            <tr>
              <th className="px-6 py-4 text-left">Action</th>
              {USER_ROLES.map(r => (
                <th key={r} className="px-3 py-4 text-center">{ROLE_LABELS[r]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(current.items).map(([perm, def], i) => (
              <tr key={perm} className={`border-t border-gray-100 transition-colors hover:bg-[#F9F9F6] ${i % 2 ? 'bg-[#FCFCFA]' : ''}`}>
                <td className="px-6 py-4">
                  <p className="font-medium text-gray-900">{def.label}</p>
                  {def.note && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-700">
                      <Info size={12} /> {def.note}
                    </p>
                  )}
                </td>
                {USER_ROLES.map(r => (
                  <td key={r} className="px-3 py-4 text-center">
                    {def.roles.includes(r) ? (
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#DDEAD5]">
                        <Check size={15} className="text-[#2E7D32]" />
                      </span>
                    ) : (
                      <Minus size={15} className="mx-auto text-gray-300" />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}