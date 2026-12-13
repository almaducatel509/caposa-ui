'use client';

/**
 * Dashboard Administrateur — V1
 * Raccourcis vers les pages d'administration système (aucune donnée fictive).
 * TODO : ajouter des compteurs réels (utilisateurs actifs, terminaux, derniers logs).
 */

import Link from 'next/link';
import {
  ShieldCheck, Users, Briefcase, Building2, Monitor, Clock, CalendarDays,
  KeyRound, ScrollText, ChevronRight,
} from 'lucide-react';
import PageHeader from '@/app/components/header';
import { useUserRoles } from '@/app/lib/useUserRoles';

const SECTIONS = [
  {
    title: 'Personnel & accès',
    items: [
      { href: '/dashboard/employees',            label: 'Employés',              desc: 'Comptes, postes, archivage',          icon: Users },
      { href: '/dashboard/postes',               label: 'Postes',                desc: 'Postes et rôles associés',            icon: Briefcase },
      { href: '/dashboard/settings/permissions', label: 'Rôles & permissions',   desc: 'Qui peut faire quoi',                 icon: KeyRound },
    ],
  },
  {
    title: 'Réseau & opérations',
    items: [
      { href: '/dashboard/branches',      label: 'Succursales',          desc: 'Création, activation, statut',        icon: Building2 },
      { href: '/dashboard/terminal',      label: 'Terminaux',            desc: 'Caisses et postes de travail',        icon: Monitor },
      { href: '/dashboard/opening-hours', label: 'Horaires',             desc: "Heures d'ouverture par succursale",   icon: Clock },
      { href: '/dashboard/holidays',      label: 'Calendrier',           desc: 'Jours fériés nationaux et locaux',    icon: CalendarDays },
    ],
  },
  {
    title: 'Audit & système',
    items: [
      { href: '/dashboard/settings/logs', label: 'Logs système',  desc: 'Journal des actions sensibles',  icon: ScrollText },
      { href: '/dashboard/settings',      label: 'Paramètres',    desc: "Configuration de l'institution", icon: ShieldCheck },
    ],
  },
];

export default function AdminDashboardPage() {
  const { username } = useUserRoles();

  return (
    <div className="flex flex-col gap-6 p-6 md:p-8 min-h-screen bg-[#F9F9F6]">
      <PageHeader
        title="Administration"
        subtitle={username ? `Connecté en tant que ${username} · gestion du système` : 'Gestion du système'}
        icon={<ShieldCheck className="w-8 h-8 text-[#2E7D32]" />}
      />

      {SECTIONS.map(section => (
        <section key={section.title} className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{section.title}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {section.items.map(({ href, label, desc, icon: Icon }) => (
              <Link key={href} href={href}
                className="group flex items-center gap-4 p-5 bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-[#2E7D32]/30 transition-all">
                <div className="w-11 h-11 rounded-xl bg-[#DDEAD5] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-[#2E7D32]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900">{label}</p>
                  <p className="text-xs text-gray-500 mt-0.5 truncate">{desc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#2E7D32] transition-colors" />
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}