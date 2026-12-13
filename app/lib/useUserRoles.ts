'use client';

/**
 * useUserRoles.ts — rôles de l'utilisateur connecté, lus depuis la session NextAuth
 * ─────────────────────────────────────────────────────────────────
 * Emplacement : app/lib/useUserRoles.ts
 *
 * Usage dans un composant :
 *   const { hasRole, loading } = useUserRoles();
 *   const canDecide = hasRole('superviseur', 'directeur', 'administrateur');
 *
 * Les rôles sont fixés à la connexion : si un poste change côté Django,
 * l'utilisateur doit se reconnecter pour que ça se reflète ici.
 * L'UI s'en sert seulement pour afficher ou masquer des boutons —
 * le backend reste le seul à autoriser réellement une action.
 * ─────────────────────────────────────────────────────────────────
 */
import { can as canDo, type PermissionCode } from './permissions'; // ← et non '../lib/api/permissions'
import { useCallback, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { normalizeRole } from './roles';        
export function useUserRoles() {
  const { data: session, status } = useSession();

  const roles = useMemo<string[]>(
    () => ((session?.user as { roles?: string[] } | undefined)?.roles ?? []),
    [session],
  );

  const username = useMemo<string>(
    () => ((session?.user as { username?: string } | undefined)?.username ?? ''),
    [session],
  );

  const employeeId = useMemo<string>(
    () => ((session?.user as { employee_id?: string } | undefined)?.employee_id ?? ''),
    [session],
  );

  /** Vrai si l'utilisateur a AU MOINS UN des rôles donnés (accents et casse ignorés). */
  const hasRole = useCallback(
    (...wanted: string[]) => wanted.some(w => roles.includes(normalizeRole(w))),
    [roles],
  );

  const can = useCallback((perm: PermissionCode) => canDo(roles, perm), [roles]);

  return {
    roles,
    hasRole,
    can,
    loading: status === 'loading',   // ← manquait : `loading` n'était pas défini
    username,
    employeeId,
  };

  // return {
  //   roles,
  //   hasRole,
  //   loading: status === 'loading',
  //   username,
  //   employeeId,
  // };
}