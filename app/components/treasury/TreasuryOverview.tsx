'use client';
import { useCallback, useEffect, useState, type FC } from 'react';
import { FaLock, FaUniversity } from 'react-icons/fa';
import { FiBell } from 'react-icons/fi';
import { AlertTriangle, RefreshCw } from 'lucide-react';

import PageHeader from '../header';
import RemisesTable from './RemisesTable';
import { VaultInitializeModal } from './coffre/VaultInitializeModal';
import { TreasuryDashboard, CurrencyCode } from '@/types/tresorerie';
import {
  fetchBranchOptions,
  fetchTreasuryDashboard,
  isVaultInitialized,
  treasuryErrorMessage,
  BranchOptionLite,
} from '@/app/lib/api/treasury';
import { Skeleton } from '../ui/skeleton';
import { TableSkeleton } from '../ui/TableSkeleton';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const formatCurrency = (value: number, currency: CurrencyCode = 'HTG') =>
  new Intl.NumberFormat(currency === 'HTG' ? 'fr-HT' : 'fr-CA', {
    style: 'currency',
    currency,
    minimumFractionDigits: currency === 'HTG' ? 0 : 2,
    maximumFractionDigits: currency === 'HTG' ? 0 : 2,
  }).format(value);

/** ISO → "13h17" (même format que les heures du tableau des remises) */
const formatTime = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
};

// ─── Composant ───────────────────────────────────────────────────────────────
const TreasuryOverview: FC = () => {
  const [dashboard, setDashboard] = useState<TreasuryDashboard | null>(null);
  const [dashboardForbidden, setDashboardForbidden] = useState(false); // 403 → remises seulement
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [branches, setBranches] = useState<BranchOptionLite[]>([]);
  const [currentBranchId, setCurrentBranchId] = useState('');
  const [isInitModalOpen, setIsInitModalOpen] = useState(false);

  // 1. Succursales : au montage (et sur « Réessayer » si elles ont échoué)
  const loadBranches = useCallback(async () => {
    try {
      const list = await fetchBranchOptions();
      setBranches(list);
      if (list[0]) {
        setCurrentBranchId(prev => prev || list[0].id);
        setLoadError(null);
      } else {
        setLoadError('Aucune succursale disponible pour afficher la trésorerie.');
      }
    } catch (e: any) {
      setLoadError(treasuryErrorMessage(e, 'Impossible de charger les succursales.'));
    }
  }, []);

  useEffect(() => { loadBranches(); }, [loadBranches]);

  // 2. Résumé du coffre : à chaque changement de succursale, et après chaque décision
  const refreshDashboard = useCallback(async () => {
    if (!currentBranchId) return;
    try {
      setDashboard(await fetchTreasuryDashboard(currentBranchId));
      setDashboardForbidden(false);
      setLoadError(null);
    } catch (e: any) {
      if (e?.response?.status === 403) {
        // Pas le droit de voir le coffre : on affiche quand même les remises
        setDashboard(null);
        setDashboardForbidden(true);
        setLoadError(null);
      } else {
        setLoadError(treasuryErrorMessage(e, 'Impossible de charger les données de trésorerie. Vérifiez votre connexion ou réessayez.'));
      }
    }
  }, [currentBranchId]);

  useEffect(() => { refreshDashboard(); }, [refreshDashboard]);

  const retry = () => (currentBranchId ? refreshDashboard() : loadBranches());

  const scrollToRemises = () =>
    document.getElementById('remises-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // ── 403 sur le dashboard : remises seulement ──
  if (dashboardForbidden) {
    return (
      <div className="flex flex-col gap-6 p-6 md:p-8 min-h-screen bg-[#F9F9F6]">
        <PageHeader
          title="Remises de caisse"
          subtitle="Consultation et suivi des remises de fin de session"
        />
        <RemisesTable onPendingCountChange={setPendingCount} />
      </div>
    );
  }

  // ── Erreur sans données : message explicite + remises quand même ──
  if (!dashboard && loadError) {
    return (
      <div className="flex flex-col gap-6 p-6 md:p-8 min-h-screen bg-[#F9F9F6]">
        <PageHeader
          title="Trésorerie & Remises"
          subtitle="Suivi du coffre et validation des remises de caisse"
        />
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            <p className="text-sm font-medium text-red-800">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={retry}
            className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-red-300 text-sm font-semibold text-red-800 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className="w-4 h-4" /> Réessayer
          </button>
        </div>
        <RemisesTable onPendingCountChange={setPendingCount} />
      </div>
    );
  }

  // ── Chargement ──
  if (!dashboard) {
    return (
      <div className="flex flex-col gap-6 p-6 md:p-8 min-h-screen bg-[#F9F9F6]">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <Skeleton className="h-8 w-48 mb-2" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-40 rounded-xl" />
        </div>
        <div className="bg-linear-to-br from-[#2E7D32] to-[#1B5E20] rounded-2xl p-6 md:p-8 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:divide-x md:divide-white/15">
            {[0, 1, 2].map(i => (
              <div key={i} className="md:px-6 space-y-4">
                <Skeleton className="h-4 w-32 bg-white/20" />
                <Skeleton className="h-8 w-40 bg-white/20" />
              </div>
            ))}
          </div>
        </div>
        <TableSkeleton columns={6} rows={5} />
      </div>
    );
  }

  const cur = dashboard.cash_balance.reference_currency;
  const vaultInitialized = isVaultInitialized(dashboard);

  return (
    <div className="flex flex-col gap-6 p-6 md:p-8 min-h-screen bg-[#F9F9F6]">

      {/* ── Header ── */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <PageHeader
          title="Trésorerie"
          subtitle={`${dashboard.branch_name} · Mis à jour à ${formatTime(dashboard.generated_at)}`}
        />

        <div className="flex items-center gap-3">
          {/* Initialisation : opération unique → bouton caché une fois faite */}
          {!vaultInitialized && (
            <button
              onClick={() => setIsInitModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#2E7D32] to-[#1B5E20] text-sm font-semibold text-white shadow-sm hover:shadow-md transition-all cursor-pointer"
              title="Initialiser le solde de départ du coffre de l'agence"
            >
              <FaLock className="w-3.5 h-3.5" />
              Initialiser le coffre
            </button>
          )}

          {/* Cloche : descend jusqu'au tableau des remises */}
          <div className="relative">
            <button
              onClick={scrollToRemises}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 transition-all cursor-pointer"
              title="Voir les remises en attente de validation"
            >
              <FiBell className="w-4 h-4" />
              Remises en attente
            </button>
            {pendingCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold px-1">
                {pendingCount}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Erreur de rafraîchissement (on garde les dernières données affichées) */}
      {loadError && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {loadError}
        </div>
      )}

      {/* ── Bannière solde consolidé ── */}
      <div className="bg-linear-to-br from-[#2E7D32] to-[#1B5E20] rounded-2xl p-6 md:p-8 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:divide-x md:divide-white/15">

          <div className="md:pr-6">
            <p className="text-white/70 text-xs font-medium uppercase tracking-widest mb-2">Solde total consolidé</p>
            <p className="text-4xl font-bold text-white">
              {formatCurrency(dashboard.cash_balance.total_consolidated, cur)}
            </p>
            <p className="text-white/60 text-xs mt-2">Caisses physiques + comptes bancaires</p>
          </div>

          <div className="md:px-6">
            <div className="flex items-center gap-2 mb-2">
              <FaLock className="w-3 h-3 text-white/70" />
              <p className="text-white/70 text-xs font-medium uppercase tracking-widest">Encaisse physique</p>
            </div>
            <p className="text-2xl font-semibold text-white">
              {formatCurrency(dashboard.cash_balance.cash_physical, cur)}
            </p>
            <div className="mt-2.5 space-y-1 text-xs text-white/80 border-t border-white/15 pt-2">
              <div className="flex justify-between items-center">
                <span>Au coffre :</span>
                <span className="font-semibold text-white">{formatCurrency(dashboard.cash_balance.vault_cash ?? 0, cur)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span>En caisses ouvertes :</span>
                <span className="font-semibold text-white">{formatCurrency(dashboard.cash_balance.open_cashboxes ?? 0, cur)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span>En transit (remises) :</span>
                <span className="font-semibold text-white">{formatCurrency(dashboard.cash_balance.transit_cash ?? 0, cur)}</span>
              </div>
            </div>
          </div>

          <div className="md:pl-6">
            <div className="flex items-center gap-2 mb-2">
              <FaUniversity className="w-3 h-3 text-white/70" />
              <p className="text-white/70 text-xs font-medium uppercase tracking-widest">Comptes bancaires</p>
            </div>
            <p className="text-2xl font-semibold text-white">
              {formatCurrency(dashboard.cash_balance.bank_accounts, cur)}
            </p>
          </div>

        </div>
      </div>

      {/* ── Tableau remises ── */}
      <div id="remises-table" className="scroll-mt-6">
        <RemisesTable
          onDecided={refreshDashboard}
          onPendingCountChange={setPendingCount}
        />
      </div>

      {/* ── Modal Initialisation Coffre ── */}
      <VaultInitializeModal
        isOpen={isInitModalOpen}
        onClose={() => setIsInitModalOpen(false)}
        branches={branches}
        currentBranchId={currentBranchId}
        onSuccess={refreshDashboard}
      />
    </div>
  );
};

export default TreasuryOverview;