'use client';

/**
 * PermissionMatrix.tsx — matrice rôles × actions, par module
 * Même structure visuelle que LoansTable / EmployeeTable (onglets, en-tête grid, lignes alternées).
 * Lecture seule : source unique = app/lib/permissions.ts
 */

import React, { useMemo, useState } from 'react';
import {
  Users, Wallet, Landmark, SquareX, FileText, Settings, Check, Minus, Info, ShieldCheck,
} from 'lucide-react';
import { PERMISSIONS, type PermModule } from '@/app/lib/permissions';
import { USER_ROLES, ROLE_LABELS } from '@/app/lib/roles';

const GRID = `minmax(260px, 2.2fr) repeat(${USER_ROLES.length}, minmax(110px, 1fr))`;

const MODULE_ICONS: Record<string, React.ElementType> = {
  members: Users, cash: Wallet, loans: Landmark, treasury: SquareX, reports: FileText, settings: Settings,
};

export default function PermissionMatrix() {
  const modules = useMemo(() => Object.entries(PERMISSIONS) as [string, PermModule][], []);
  const [activeTab, setActiveTab] = useState(modules[0][0]);
  const current = modules.find(([code]) => code === activeTab)![1];
  const rows = Object.entries(current.items);
  const totalPerms = modules.reduce((n, [, m]) => n + Object.keys(m.items).length, 0);

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">

      {/* Onglets */}
      <div className="flex items-center px-2 border-b border-gray-100 bg-white overflow-x-auto overflow-y-hidden">
        {modules.map(([code, mod]) => {
          const Icon = MODULE_ICONS[code] ?? Settings;
          const isCurrent = activeTab === code;
          const count = Object.keys(mod.items).length;
          return (
            <button key={code} onClick={() => setActiveTab(code)}
              className={`flex items-center gap-2 px-4 py-3.5 text-sm transition-all -mb-px border-b-2 whitespace-nowrap shrink-0 ${
                isCurrent ? 'border-[#2E7D32] text-[#1B5E20] font-semibold' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}>
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {mod.label}
              {count > 0 && (
                <span className={`px-1.5 py-0.5 rounded-md text-xs font-semibold ${
                  isCurrent ? 'bg-[#DDEAD5] text-[#1B5E20]' : 'bg-gray-100 text-gray-500'
                }`}>{count}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bandeau lecture seule — même style que l'Archive des prêts, en vert */}
      <div className="flex items-start gap-3 px-5 py-3 bg-[#F9F9F6] border-b border-gray-100">
        <ShieldCheck className="w-4 h-4 text-[#2E7D32] mt-0.5 shrink-0" />
        <p className="text-xs text-gray-500">
          Lecture seule — le serveur revérifie chaque action, ce tableau reflète ce que l'interface autorise.
        </p>
      </div>

      {/* Tableau */}
      <div className="table-scroll overflow-x-auto">
        <div className="min-w-[950px]">

          {/* En-tête */}
          <div className="bg-linear-to-r from-[#DDEAD5] to-[#F9F9F6] border-b border-gray-200 px-5 py-3"
            style={{ display: 'grid', gridTemplateColumns: GRID }}>
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-600">Action</span>
            {USER_ROLES.map(r => (
              <span key={r} className="text-xs font-semibold uppercase tracking-wide text-gray-600 text-center">
                {ROLE_LABELS[r]}
              </span>
            ))}
          </div>

          {/* Lignes */}
          <div className="divide-y divide-gray-50">
            {rows.map(([perm, def], i) => (
              <div key={perm}
                className={`grid items-center px-5 py-3.5 transition-all duration-150 ${
                  i % 2 === 0 ? 'bg-white hover:bg-[#DDEAD5]/10' : 'bg-gray-50/40 hover:bg-[#DDEAD5]/10'
                }`}
                style={{ gridTemplateColumns: GRID }}>

                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 leading-tight">{def.label}</p>
                  {def.note && (
                    <p className="flex items-center gap-1 text-xs text-[#B45309] mt-0.5">
                      <Info className="w-3 h-3 shrink-0" /> {def.note}
                    </p>
                  )}
                </div>

                {USER_ROLES.map(r => (
                  <div key={r} className="flex items-center justify-center">
                    {def.roles.includes(r) ? (
                      <span className="w-7 h-7 rounded-full bg-[#DDEAD5] flex items-center justify-center">
                        <Check className="w-3.5 h-3.5 text-[#2E7D32]" strokeWidth={3} />
                      </span>
                    ) : (
                      <Minus className="w-3.5 h-3.5 text-gray-300" />
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Pied — même barre que LoansTable */}
      <div className="px-5 py-3 border-t border-gray-100 bg-[#F9F9F6] flex items-center justify-between">
        <p className="text-xs text-gray-400">
          <span className="font-semibold text-gray-600">{rows.length}</span> action{rows.length !== 1 ? 's' : ''} sur cet onglet
        </p>
        <p className="text-xs text-gray-400">{totalPerms} permissions au total</p>
      </div>
    </div>
  );
}