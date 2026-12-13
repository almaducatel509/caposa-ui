/* app/lib/permissions.ts. Qui peut faire quoi dans CAPOSA
 * Source unique : utilisée par la page Rôles & permissions ET par les boutons de l'app.
 * Garde-fou UI uniquement : le backend doit appliquer les mêmes règles.
 */
import type { UserRole } from './roles';
export type PermDef = { label: string; roles: UserRole[]; note?: string };
export type PermModule = { label: string; items: Record<string, PermDef> };

export const PERMISSIONS = {
  members: { label: 'Membres & comptes', items: {
    'member.create':  { label: 'Créer un membre / ouvrir un compte', roles: ['conseiller'] },
    'account.status': { label: 'Activer, geler, fermer un compte', roles: ['superviseur'] },
  }},
  cash: { label: 'Caisse', items: {
    'session.open': { label: 'Ouvrir / fermer une session', roles: ['caissier'], note: 'Ne peut pas être son propre responsable cash' },
    'tx.create':    { label: 'Dépôt, retrait, transfert', roles: ['caissier'] },
    'tx.deferred':  { label: 'Dépôt différé', roles: ['superviseur'] },
  }},
  loans: { label: 'Prêts', items: {
    'loan.create': { label: 'Créer une demande', roles: ['conseiller'] },
    'loan.decide': { label: 'Approuver / rejeter', roles: ['superviseur', 'directeur'], note: "Pas sur un prêt qu'il a enregistré ; rejet impossible après approbation" },
  }},
  treasury: { label: 'Trésorerie', items: {
    'vault.deposit':         { label: 'Ajouter au coffre', roles: ['tresorier'] },
    'vault.deposit.approve': { label: 'Valider un ajout au coffre', roles: ['superviseur'], note: 'Pas sur ses propres ajouts' },
    'remittance.approve':    { label: 'Valider une remise', roles: ['tresorier', 'superviseur'] },
  }},
  reports: { label: 'Rapports', items: {
    'reports.view': { label: 'Consulter rapports et audit', roles: ['superviseur', 'directeur'] },
    'reports.pdf':  { label: 'Rapports PDF mensuels / annuels', roles: ['directeur'] },
  }},
  settings: { label: 'Paramètres', items: {
    'settings.manage':   { label: 'Utilisateurs, postes, succursales, horaires', roles: ['administrateur'] },
    'permissions.view':  { label: 'Voir les rôles & permissions', roles: ['administrateur', 'directeur'] },
    'logs.view':         { label: 'Logs système', roles: ['administrateur'] },
  }},
} satisfies Record<string, PermModule>;

export type PermissionCode = {
  [M in keyof typeof PERMISSIONS]: keyof (typeof PERMISSIONS)[M]['items'] & string
}[keyof typeof PERMISSIONS];

/** Vrai si au moins un des rôles (déjà normalisés) a la permission. */
export function can(roles: string[], perm: PermissionCode): boolean {
  for (const mod of Object.values(PERMISSIONS) as PermModule[]) {
    const def = mod.items[perm];
    if (def) return def.roles.some(r => roles.includes(r));
  }
  return false;
}