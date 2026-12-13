// app/lib/api/treasury.ts
// ─────────────────────────────────────────────────────────────────
// Appels API du module Trésorerie (dashboard coffre + remises).
// Les composants n'appellent plus AxiosInstance directement.
// ─────────────────────────────────────────────────────────────────
import AxiosInstance from '@/app/lib/axiosInstance';
import { TreasuryDashboard } from '@/types/tresorerie';
import { Decision, AnomalieDecision } from '@/types/remise';

// ─── Types ───────────────────────────────────────────────────────

export interface BranchOptionLite {
  id: string;
  name: string;
}

export interface DecideHandoverPayload {
  decision: Decision;
  reject_reason?: string;
  anomalie?: AnomalieDecision;
}

// ─── Helpers ─────────────────────────────────────────────────────

const toList = (data: any): any[] =>
  Array.isArray(data) ? data : data?.results ?? [];

/** Message lisible à partir d'une erreur DRF (detail, non_field_errors…). */
export const treasuryErrorMessage = (e: any, fallback: string): string => {
  const d = e?.response?.data;
  if (typeof d?.detail === 'string') return d.detail;
  if (Array.isArray(d?.non_field_errors) && d.non_field_errors.length) return String(d.non_field_errors[0]);
  if (typeof d?.reject_reason?.[0] === 'string') return d.reject_reason[0];
  return fallback;
};

/** Le coffre est-il déjà initialisé ? (champ `vault_initialized_at` ajouté par la migration 0005) */
export const isVaultInitialized = (d: TreasuryDashboard | null): boolean =>
  
  Boolean(d?.vault_initialized_at ?? d?.cash_balance?.vault_initialized_at);

// ─── Succursales ─────────────────────────────────────────────────

export async function fetchBranchOptions(): Promise<BranchOptionLite[]> {
  const { data } = await AxiosInstance.get('/branches/');
  return toList(data).map((b: any) => ({
    id: String(b.id),
    name: b.branch_name || b.name,
  }));
}

// ─── Dashboard coffre ────────────────────────────────────────────

export async function fetchTreasuryDashboard(branchId: string): Promise<TreasuryDashboard> {
  const { data } = await AxiosInstance.get<TreasuryDashboard>('/treasury/dashboard/', {
    params: { branch: branchId },
  });
  return data;
}

// ─── Remises (handovers) ─────────────────────────────────────────

/** Toutes les remises (en attente + décidées). Le tri par statut se fait côté composant. */
export async function fetchHandovers(): Promise<any[]> {
  const { data } = await AxiosInstance.get('/treasury/handovers/');
  return toList(data);
}

export async function decideHandover(id: string, payload: DecideHandoverPayload): Promise<void> {
  await AxiosInstance.post(`/treasury/handovers/${id}/decide/`, payload);
}