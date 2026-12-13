/**
 * roles.ts — rôles CAPOSA : liste officielle, normalisation, libellés, routes
 * ─────────────────────────────────────────────────────────────────
 * Emplacement : app/lib/roles.ts  (PAS de 'use client' / 'use server')
 *
 * Django renvoie `roles` dans la réponse de POST /auth/login/.
 * On ne suppose pas sa forme exacte : chaînes ("Superviseur"),
 * codes ("superviseur") ou objets ({ name } / { code }).
 * Tout est ramené à l'un des 6 rôles officiels (UserRole).
 * ─────────────────────────────────────────────────────────────────
 */

/* ─── Rôles officiels ─────────────────────────────────────────── */

export const USER_ROLES = [
  'conseiller', 'caissier', 'superviseur', 'tresorier', 'administrateur', 'directeur',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  conseiller:     'Service à la clientèle',
  caissier:       'Caissier',
  superviseur:    'Superviseur',
  tresorier:      'Trésorier',
  administrateur: 'Administrateur',
  directeur:      'Directeur',
};

export const ROLE_ROUTES: Record<UserRole, string> = {
  conseiller:     '/dashboard/advisor',
  caissier:       '/dashboard/cashier',
  superviseur:    '/dashboard/supervisor',
  tresorier:      '/dashboard/tresorier',
  administrateur: '/dashboard/admin',
  directeur:      '/dashboard/director',
};

/* ─── Normalisation ───────────────────────────────────────────── */

/** Variantes connues (après nettoyage) → rôle officiel. */
const ROLE_ALIASES: Record<string, UserRole> = {
  conseiller: 'conseiller', service_a_la_clientele: 'conseiller', advisor: 'conseiller',
  caissier: 'caissier', caissiere: 'caissier', cashier: 'caissier',
  superviseur: 'superviseur', supervisor: 'superviseur',
  tresorier: 'tresorier', tresoriere: 'tresorier', treasurer: 'tresorier',
  administrateur: 'administrateur', admin: 'administrateur',
  directeur: 'directeur', directrice: 'directeur', director: 'directeur',
};

function clean(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')   // retire les accents
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');             // "service a la clientele" → "service_a_la_clientele"
}

/** Ramène un libellé au rôle officiel ; sinon renvoie la clé nettoyée (ne donnera aucun droit). */
export function normalizeRole(value: string): string {
  const key = clean(value);
  return ROLE_ALIASES[key] ?? key;
}

export function isUserRole(value: string): value is UserRole {
  return (USER_ROLES as readonly string[]).includes(value);
}

/** Accepte n'importe quelle forme renvoyée par Django et rend une liste propre, sans doublons. */
export function normalizeRoles(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out = raw
    .map(r => {
      if (typeof r === 'string') return r;
      if (r && typeof r === 'object') {
        const o = r as Record<string, unknown>;
        return String(o.code ?? o.name ?? o.label ?? '');
      }
      return '';
    })
    .filter(Boolean)
    .map(normalizeRole);
  return Array.from(new Set(out));
}

/* ─── Dashboard d'accueil ─────────────────────────────────────── */

const ROLE_PRIORITY: UserRole[] = [
  'administrateur', 'directeur', 'superviseur', 'tresorier', 'conseiller', 'caissier',
];

/** Dashboard du rôle le plus élevé ; null si aucun rôle reconnu. */
export function homeRouteFor(roles: string[]): string | null {
  const r = ROLE_PRIORITY.find(p => roles.includes(p));
  return r ? ROLE_ROUTES[r] : null;
}