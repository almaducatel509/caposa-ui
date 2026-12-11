'use client';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Clock, Archive, ShieldAlert, Check, X, AlertTriangle, Inbox,
  ChevronDown, ChevronUp, ChevronsUpDown, FileDown, MessageSquare,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import AnomalieModal from './AnomalieModal';
import RejectRemiseModal from './RejectRemiseModal';
import { Remise, Decision, AnomalieDecision } from '@/types/remise';
import { fetchHandovers, decideHandover, treasuryErrorMessage } from '@/app/lib/api/treasury';
import { TableSkeleton } from '../ui/TableSkeleton';
import Pagination from '@/app/components/ui/Pagination';

// ─── Type étendu ──────────────────────────────────────────────────────────────
// Champs optionnels : affichés seulement quand le backend les renvoie.
// (Noms à ajuster quand CS confirme ceux de son serializer.)
type RemiseRow = Omit<Remise, 'cashier'> & {
  cashier: Remise['cashier'] & { username?: string; matricule?: string };
  expected_amount?: number;   // ouverture + dépôts − retraits
  discrepancy?: number;       // remis − attendu
  closing_note?: string;      // note saisie par la caissière à la fermeture
  auto_closed?: boolean;      // session fermée par le cron (argent non compté)
};

interface RemisesTableProps {
  /** Appelé après chaque décision réussie (pour rafraîchir le résumé du coffre). */
  onDecided?: () => void;
  /** Appelé à chaque chargement avec le nombre de remises en attente (badge). */
  onPendingCountChange?: (count: number) => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  new Intl.NumberFormat('fr-HT', { maximumFractionDigits: 0 }).format(n) + ' G';

const fmtSigned = (n: number) =>
  n === 0 ? fmt(0) : (n > 0 ? '+' : '−') + fmt(Math.abs(n));

// fmt pour jsPDF — évite les espaces insécables et caractères non-Latin1
const pdfFmt = (n: number) => {
  const abs = Math.abs(Math.round(n));
  return abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' HTG';
};

const pad = (n: number) => String(n).padStart(2, '0');
/** "16:20:00" ou "16h20" → "16h20" */
const toHhMm = (t: unknown) => String(t ?? '').slice(0, 5).replace(':', 'h');
/** ISO → "13h16" */
const isoToHhMm = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}h${pad(d.getMinutes())}`;
};

/** Écart = remis − attendu. undefined si le backend ne fournit pas l'attendu. */
const discrepancyOf = (r: RemiseRow): number | undefined =>
  r.discrepancy ?? (r.expected_amount != null ? r.amount - r.expected_amount : undefined);

const discrepancyClass = (d: number) =>
  d === 0 ? 'text-[#2E7D32]' : d < 0 ? 'text-red-600' : 'text-amber-600';

const toNum = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const nameOf = (info: any): string =>
  typeof info === 'string' ? info : info?.name ?? info?.nom ?? info?.username ?? '—';
const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('') || '?';

function mapHandover(h: any): RemiseRow {
  const cashierName = nameOf(h.cashier_info);
  // Une seule étape de validation (PFE) : verified_by_info = la personne qui a décidé.
  const deciderName = h.verified_by_info ? nameOf(h.verified_by_info) : '—';
  const expected    = h.expected_amount ?? h.montant_attendu;
  const disc        = h.discrepancy ?? h.ecart;
  const closeReason = String(h.close_reason ?? h.motif_fermeture ?? '');

  return {
    id:             String(h.id),
    session_id:     String(h.session_id ?? ''),
    date:           h.date ?? '',
    time:           toHhMm(h.time),
    opening_amount: toNum(h.opening_amount),
    amount:         toNum(h.amount),
    anomaly:        Boolean(h.anomaly),
    late_days:      Number(h.late_days) || 0,
    cashier: {
      name:      cashierName,
      initials:  initialsOf(cashierName),
      username:  h.cashier_info?.username ?? undefined,
      matricule: h.cashier_info?.matricule ?? undefined,
    },
    verified_by:    { name: deciderName, initials: initialsOf(deciderName) },
    decision:       h.decision ?? undefined,
    decided_at:     h.decided_at ? isoToHhMm(h.decided_at) : undefined,
    decided_by:     h.decision ? deciderName : undefined,
    reject_reason:  h.reject_reason || undefined,
    anomalie_decision: h.anomalie_resolution
      ? {
          resolution: h.anomalie_resolution,
          note:       h.anomalie_note ?? '',
          amount:     h.anomalie_amount != null ? toNum(h.anomalie_amount) : undefined,
        }
      : undefined,
    expected_amount: expected != null ? toNum(expected) : undefined,
    discrepancy:     disc != null ? toNum(disc) : undefined,
    closing_note:    h.closing_note || h.note_fermeture || undefined,
    auto_closed:     closeReason.toUpperCase().includes('AUTO'),
  };
}

// ─── Export PDF (jsPDF) ───────────────────────────────────────────────────────
const exportRemisePDF = async (r: RemiseRow) => {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  const GREEN = [46, 125, 50]   as [number, number, number];
  const GRAY  = [100, 100, 100] as [number, number, number];
  const BLACK = [30, 30, 30]    as [number, number, number];
  const RED   = [185, 28, 28]   as [number, number, number];
  const AMBER = [146, 64, 14]   as [number, number, number];

  const lm = 18;  // marge gauche
  const rw = 174; // largeur utile

  // ── En-tête ──
  doc.setFillColor(...GREEN);
  doc.rect(0, 0, 210, 12, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('CAPOSA Remise de Caisse', lm, 8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Genere le ${new Date().toLocaleDateString('fr-FR')}`, 192, 8, { align: 'right' });

  let y = 22;

  // ── Titre ──
  doc.setTextColor(...BLACK);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`Remise ${r.id.slice(0, 8).toUpperCase()}`, lm, y);
  y += 6;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...GRAY);
  doc.text(`Session : ${r.session_id}   ·   Date : ${r.date} à ${r.time}`, lm, y);
  y += 10;

  doc.setDrawColor(...GREEN);
  doc.setLineWidth(0.5);
  doc.line(lm, y, lm + rw, y);
  y += 7;

  // ── Acteurs ──
  const colW = rw / 3;
  const acteurs = [
    { label: 'Caissière',  value: r.cashier.name },
    { label: 'Validé par', value: r.decided_by ?? '—' },
    { label: 'Matricule',  value: r.cashier.matricule ?? '—' },
  ];
  acteurs.forEach((a, i) => {
    const x = lm + i * colW;
    doc.setFontSize(7); doc.setFont('helvetica', 'normal'); doc.setTextColor(...GRAY);
    doc.text(a.label.toUpperCase(), x, y);
    doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.setTextColor(...BLACK);
    doc.text(a.value, x, y + 5);
  });
  y += 16;

  // ── Montants ──
  const disc = discrepancyOf(r);
  doc.setFillColor(240, 247, 240);
  doc.roundedRect(lm, y, rw, 22, 2, 2, 'F');

  const blocks: { label: string; value: string; color: [number, number, number] }[] = [
    { label: 'OUVERTURE (DONNE)', value: pdfFmt(r.opening_amount), color: BLACK },
    { label: 'ATTENDU', value: r.expected_amount != null ? pdfFmt(r.expected_amount) : 'Non calcule', color: BLACK },
    { label: 'REMIS', value: pdfFmt(r.amount), color: GREEN },
    {
      label: 'ECART',
      value: disc == null ? 'Non calcule' : disc === 0 ? '0 HTG' : (disc > 0 ? '+' : '-') + pdfFmt(disc),
      color: disc == null || disc === 0 ? GREEN : disc < 0 ? RED : AMBER,
    },
  ];
  blocks.forEach((b, i) => {
    const x = lm + 5 + i * (rw / 4);
    doc.setFontSize(7); doc.setFont('helvetica', 'normal'); doc.setTextColor(...GRAY);
    doc.text(b.label, x, y + 5);
    doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.setTextColor(...b.color);
    doc.text(b.value, x, y + 10);
  });
  y += 28;

  // ── Décision ──
  doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(...GRAY);
  doc.text('DÉCISION', lm, y);
  y += 4;
  doc.setFontSize(11); doc.setFont('helvetica', 'bold');
  doc.setTextColor(...(r.decision === 'approved' ? GREEN : RED));
  doc.text(r.decision === 'approved' ? 'Approuvé' : 'Rejeté', lm, y);
  if (r.decided_at) {
    doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(...GRAY);
    doc.text(`à ${r.decided_at} par ${r.decided_by ?? '—'}`, lm + 28, y);
  }
  y += 10;

  // ── Blocs texte (clôture auto, note caissière, anomalie, rejet) ──
  const textBlock = (title: string, body: string, color: [number, number, number]) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(0.4);
    doc.line(lm, y, lm + rw, y);
    y += 6;
    doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...color);
    doc.text(title, lm, y);
    y += 5;
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BLACK); doc.setFontSize(9);
    const lines = doc.splitTextToSize(body, rw);
    doc.text(lines, lm, y);
    y += lines.length * 5 + 4;
  };

  if (r.auto_closed) {
    textBlock('CLOTURE AUTOMATIQUE', 'Session fermée par le système : montant théorique, argent non compté.', AMBER);
  }
  if (r.closing_note) textBlock('NOTE DE LA CAISSIERE', r.closing_note, GRAY);
  if (r.anomalie_decision) {
    const resLabel = r.anomalie_decision.resolution === 'justified'
      ? 'ANOMALIE JUSTIFIEE'
      : 'ANOMALIE IMPUTEE A LA CAISSIERE';
    const amount = r.anomalie_decision.amount ? ` · ${pdfFmt(r.anomalie_decision.amount)}` : '';
    textBlock(resLabel + amount, r.anomalie_decision.note, AMBER);
  }
  if (r.reject_reason) textBlock('MOTIF DE REJET', r.reject_reason, RED);

  // ── Audit trail ──
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.3);
  doc.line(lm, y, lm + rw, y);
  y += 7;
  doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...GRAY);
  doc.text('AUDIT TRAIL', lm, y);
  y += 5;
  [
    `Remise effectuée · ${r.date} ${r.time}`,
    `Décision · ${r.decided_by ?? '—'} · ${r.decided_at ?? '—'}`,
  ].forEach(step => {
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...BLACK); doc.setFontSize(8);
    doc.text(`• ${step}`, lm + 2, y);
    y += 5;
  });

  // ── Pied de page ──
  doc.setFillColor(248, 248, 248);
  doc.rect(0, 285, 210, 12, 'F');
  doc.setFontSize(7); doc.setTextColor(...GRAY);
  doc.text(`CAPOSA · Document genere automatiquement · ${new Date().toLocaleString('fr-FR')}`, 105, 291, { align: 'center' });

  doc.save(`remise_${r.id.slice(0, 8)}_${r.date}.pdf`);
};

// ─── Micro-composants ─────────────────────────────────────────────────────────
const SortIcon: React.FC<{ field: string; sortField: string; sortDir: 'asc' | 'desc' }> = ({
  field, sortField, sortDir,
}) => {
  if (sortField !== field) return <ChevronsUpDown className="w-3 h-3 text-gray-300 inline ml-1" />;
  return sortDir === 'asc'
    ? <ChevronUp   className="w-3 h-3 text-[#2E7D32] inline ml-1" />
    : <ChevronDown className="w-3 h-3 text-[#2E7D32] inline ml-1" />;
};

const Avatar: React.FC<{ initials: string }> = ({ initials }) => (
  <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 bg-[#DDEAD5] text-[#1B5E20]">
    {initials}
  </div>
);

const Tag: React.FC<{ color: 'amber' | 'red' | 'gray'; title?: string; children: React.ReactNode }> = ({ color, title, children }) => (
  <span
    title={title}
    className={`ml-1.5 inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
      color === 'amber' ? 'bg-yellow-100 text-yellow-800'
      : color === 'red' ? 'bg-red-100 text-red-700'
      : 'bg-gray-100 text-gray-600'
    }`}
  >
    {children}
  </span>
);

const AuditStep: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex items-center gap-1.5">
    <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32] shrink-0" />
    <span className="text-xs text-gray-400">{label}</span>
  </div>
);

/** Badges à côté du nom de la caissière (anomalie, retard, clôture auto, note). */
const CashierTags: React.FC<{ r: RemiseRow }> = ({ r }) => (
  <>
    {r.anomaly       && <Tag color="amber">⚠ Anomalie</Tag>}
    {r.late_days > 0 && <Tag color="red">{r.late_days}j retard</Tag>}
    {r.auto_closed   && (
      <Tag color="amber" title="Session fermée par le système : montant théorique, argent non compté">
        Clôture auto
      </Tag>
    )}
    {r.closing_note  && (
      <Tag color="gray" title={r.closing_note}>
        <MessageSquare className="w-2.5 h-2.5" /> Note
      </Tag>
    )}
  </>
);

const headerBase =
  'bg-gradient-to-r from-[#DDEAD5] to-[#F9F9F6] border-b border-gray-200 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-gray-600';

// Grilles (classes littérales pour Tailwind)
const PENDING_COLS_FULL  = 'grid-cols-[1.6fr_110px_110px_110px_1fr_110px_150px]'; // avec Attendu + Écart
const PENDING_COLS_BASIC = 'grid-cols-[1.6fr_110px_1fr_110px_150px]';             // sans (backend pas encore prêt)
const ARCHIVE_COLS       = 'grid-cols-[1.4fr_1.1fr_110px_1fr_1.5fr_110px_44px]';

// ─── États vides ──────────────────────────────────────────────────────────────
const EmptyPendingState: React.FC<{ hasArchived: boolean }> = ({ hasArchived }) => {
  if (hasArchived) {
    return (
      <div className="py-14 text-center text-sm text-gray-400">
        <Check className="w-8 h-8 mx-auto mb-2 text-[#2E7D32]" />
        Toutes les remises ont été traitées
      </div>
    );
  }
  return (
    <div className="py-14 text-center text-sm text-gray-400">
      <Inbox className="w-8 h-8 mx-auto mb-2 text-gray-300" />
      <p className="text-gray-500 font-medium">Aucune remise pour le moment</p>
      <p className="text-xs text-gray-400 mt-1">
        Les remises apparaîtront ici dès qu&apos;une caissière fermera sa session.
      </p>
    </div>
  );
};

// ─── Composant principal ──────────────────────────────────────────────────────
const RemisesTable: React.FC<RemisesTableProps> = ({ onDecided, onPendingCountChange }) => {
  const { data: session } = useSession();
  const currentUsername: string | undefined = (session?.user as any)?.username;

  const [tab, setTab] = useState<'pending' | 'archived'>('pending');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  useEffect(() => { setCurrentPage(1); }, [tab]);

  const [pending,  setPending]  = useState<RemiseRow[]>([]);
  const [archived, setArchived] = useState<RemiseRow[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Erreur d'action affichée sur la ligne concernée (disparaît après 6 s)
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  useEffect(() => {
    if (!rowError) return;
    const t = setTimeout(() => setRowError(null), 6000);
    return () => clearTimeout(t);
  }, [rowError]);

  // ── Chargement ────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    try {
      const list = (await fetchHandovers()).map(mapHandover);
      const p = list.filter(r => !r.decision);
      setPending(p);
      setArchived(list.filter(r => r.decision));
      setLoadError(null);
      onPendingCountChange?.(p.length);
    } catch (e: any) {
      setLoadError(treasuryErrorMessage(e, 'Impossible de charger les remises.'));
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => { load(); }, [load]);

  // ── Séparation des tâches (le backend bloque aussi) ───────────────────────
  const isOwn = (r: RemiseRow) =>
    Boolean(currentUsername && r.cashier.username && r.cashier.username === currentUsername);

  // ── Modales ───────────────────────────────────────────────────────────────
  const [anomalieTarget, setAnomalieTarget] = useState<RemiseRow | null>(null);
  const [rejectTarget,   setRejectTarget]   = useState<RemiseRow | null>(null);

  // ── Expand archive ────────────────────────────────────────────────────────
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const toggleExpand = (id: string) => setExpandedId(prev => (prev === id ? null : id));

  // ── Tri (archive) ─────────────────────────────────────────────────────────
  const [sortField, setSortField] = useState('date');
  const [sortDir,   setSortDir]   = useState<'asc' | 'desc'>('desc');
  const toggleSort = (field: string) => {
    if (sortField === field) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('asc'); }
  };

  const sortedArchived = useMemo(() => [...archived].sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    if (sortField === 'amount')   return (a.amount - b.amount) * dir;
    if (sortField === 'cashier')  return a.cashier.name.localeCompare(b.cashier.name) * dir;
    if (sortField === 'decision') return (a.decision ?? '').localeCompare(b.decision ?? '') * dir;
    return (new Date(`${a.date}T${a.time.replace('h', ':')}`).getTime()
          - new Date(`${b.date}T${b.time.replace('h', ':')}`).getTime()) * dir;
  }), [archived, sortField, sortDir]);

  // ── Décisions ─────────────────────────────────────────────────────────────
  /** Envoie la décision, recharge, prévient le parent. Lance une Error lisible en cas d'échec. */
  const decide = async (id: string, payload: { decision: Decision; reject_reason?: string; anomalie?: AnomalieDecision }) => {
    setBusyId(id);
    setRowError(null);
    try {
      await decideHandover(id, payload);
      await load();
      onDecided?.();
    } catch (e: any) {
      throw new Error(treasuryErrorMessage(e, "Impossible d'enregistrer la décision."));
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (id: string) => {
    try { await decide(id, { decision: 'approved' }); }
    catch (e: any) { setRowError({ id, message: e.message }); }
  };

  // La modale de rejet affiche elle-même l'erreur (decide lance une Error)
  const handleRejectConfirm = async (id: string, reason: string) => {
    await decide(id, { decision: 'rejected', reject_reason: reason });
    setRejectTarget(null);
  };

  const handleAnomalieConfirm = async (id: string, decision: Decision, anomalie: AnomalieDecision) => {
    try {
      await decide(id, { decision, anomalie });
      setAnomalieTarget(null);
    } catch (e: any) {
      setAnomalieTarget(null);
      setRowError({ id, message: e.message });
    }
  };

  // ── Pagination ────────────────────────────────────────────────────────────
  const activeList = tab === 'pending' ? pending : sortedArchived;
  const totalPages = Math.max(1, Math.ceil(activeList.length / pageSize));
  const paginatedList = useMemo(
    () => activeList.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [activeList, currentPage, pageSize],
  );

  // Colonnes Attendu/Écart affichées seulement si le backend fournit l'attendu
  const showExpected = pending.some(r => r.expected_amount != null || r.discrepancy != null);
  const pendingCols  = showExpected ? PENDING_COLS_FULL : PENDING_COLS_BASIC;

  const SortTh: React.FC<{ field: string; label: string }> = ({ field, label }) => (
    <button
      onClick={() => toggleSort(field)}
      className="flex items-center gap-0.5 text-xs font-semibold uppercase tracking-wide text-gray-600 hover:text-[#1B5E20] transition-colors"
    >
      {label}
      <SortIcon field={field} sortField={sortField} sortDir={sortDir} />
    </button>
  );

  // ── Render ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col mt-6">
        <TableSkeleton columns={7} rows={4} />
      </div>
    );
  }

  return (
    <div>
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {loadError && (
          <div className="flex items-start gap-2 px-5 py-3 bg-red-50 border-b border-red-100 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{loadError}</span>
          </div>
        )}

        {/* ── Onglets ── */}
        <div className="flex border-b border-gray-100 px-1 overflow-x-auto">
          {[
            { id: 'pending'  as const, label: 'En attente de validation', icon: <Clock   className="w-3.5 h-3.5" />, count: pending.length,  activeClass: 'border-yellow-500 text-yellow-800', badgeClass: 'bg-yellow-100 text-yellow-800' },
            { id: 'archived' as const, label: 'Archive & audit trail',    icon: <Archive className="w-3.5 h-3.5" />, count: archived.length, activeClass: 'border-gray-500 text-gray-700',    badgeClass: 'bg-gray-100 text-gray-600'    },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-3.5 text-sm transition-all -mb-px border-b-2 whitespace-nowrap ${
                tab === t.id ? `${t.activeClass} font-semibold` : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.icon}
              {t.label}
              {t.count > 0 && (
                <span className={`px-1.5 py-0.5 rounded-md text-xs font-semibold ${tab === t.id ? t.badgeClass : 'bg-gray-100 text-gray-500'}`}>
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {tab === 'archived' && (
          <div className="flex items-center gap-2 px-5 py-2.5 bg-gray-50 border-b border-gray-100 text-xs text-gray-500">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            Lecture seule — sessions clôturées avec audit trail complet
          </div>
        )}

        <div className="table-scroll overflow-x-auto">
          <div className="min-w-[900px]">
            {/* ── En-têtes ── */}
            {tab === 'pending' ? (
              <div className={`${headerBase} grid ${pendingCols} gap-3`}>
                <span>Caissière</span>
                {showExpected && <span>Attendu</span>}
                <span>Remis</span>
                {showExpected && <span>Écart</span>}
                <span>Session</span>
                <span>Statut</span>
                <span>Actions</span>
              </div>
            ) : (
              <div className={`${headerBase} grid ${ARCHIVE_COLS} gap-3`}>
                <SortTh field="cashier"  label="Caissière" />
                <span>Validé par</span>
                <SortTh field="amount"   label="Montant" />
                <SortTh field="date"     label="Date" />
                <span>Audit trail</span>
                <SortTh field="decision" label="Décision" />
                <span></span>
              </div>
            )}

            <div className="divide-y divide-gray-50">
              {tab === 'pending' && pending.length === 0 && (
                <EmptyPendingState hasArchived={archived.length > 0} />
              )}

              {/* ── En attente ── */}
              {tab === 'pending' && paginatedList.map(r => {
                const own  = isOwn(r);
                const busy = busyId === r.id;
                const disc = discrepancyOf(r);
                const ownTitle = own ? 'Vous ne pouvez pas traiter votre propre remise' : undefined;

                return (
                  <div key={r.id} className="hover:bg-[#FAFAF6] transition-colors">
                    <div className={`grid ${pendingCols} gap-3 items-center px-5 py-3.5`}>
                      {/* Caissière */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar initials={r.cashier.initials} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 leading-tight">
                            {r.cashier.name}
                            <CashierTags r={r} />
                          </p>
                          {r.cashier.matricule && (
                            <p className="text-xs text-gray-400 font-mono">{r.cashier.matricule}</p>
                          )}
                        </div>
                      </div>

                      {/* Attendu */}
                      {showExpected && (
                        <p className="text-sm font-medium text-gray-700">
                          {r.expected_amount != null ? fmt(r.expected_amount) : '—'}
                        </p>
                      )}

                      {/* Remis */}
                      <p className="text-[15px] font-bold text-[#2E7D32]">{fmt(r.amount)}</p>

                      {/* Écart */}
                      {showExpected && (
                        <p className={`text-sm font-bold ${disc != null ? discrepancyClass(disc) : 'text-gray-400'}`}>
                          {disc != null ? fmtSigned(disc) : '—'}
                        </p>
                      )}

                      {/* Session */}
                      <div>
                        <p className="text-sm font-medium text-gray-800 font-mono">{r.session_id.slice(0, 8).toUpperCase()}</p>
                        <p className="text-xs text-gray-400">{r.date} · {r.time}</p>
                      </div>

                      {/* Statut */}
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FEF9EC] text-[#B45309] w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-yellow-400" />
                        En attente
                      </span>

                      {/* Actions */}
                      <div className="flex items-center gap-2" title={ownTitle}>
                        {r.anomaly ? (
                          <button
                            disabled={busy || own}
                            onClick={() => setAnomalieTarget(r)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-yellow-800 border border-yellow-300 bg-yellow-50 hover:bg-yellow-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <AlertTriangle className="w-3 h-3" /> Traiter
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={() => handleApprove(r.id)}
                              disabled={busy || own}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1B5E20] border border-[#A7D1A2] hover:bg-[#DDEAD5] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Check className="w-3 h-3" /> Valider
                            </button>
                            <button
                              onClick={() => setRejectTarget(r)}
                              disabled={busy || own}
                              title={own ? ownTitle : 'Rejeter la remise'}
                              className="p-1.5 rounded-lg text-red-700 border border-red-200 hover:bg-red-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Erreur propre à cette ligne */}
                    {rowError?.id === r.id && (
                      <div className="flex items-center gap-2 mx-5 mb-3 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-xs text-red-700">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{rowError.message}</span>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* ── Archive ── */}
              {tab === 'archived' && archived.length === 0 && (
                <div className="py-14 text-center text-sm text-gray-400">
                  <Inbox className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500 font-medium">Aucune remise archivée</p>
                  <p className="text-xs text-gray-400 mt-1">
                    L&apos;historique apparaîtra ici une fois des remises traitées.
                  </p>
                </div>
              )}

              {tab === 'archived' && paginatedList.map(r => {
                const isOpen = expandedId === r.id;
                const disc = discrepancyOf(r);
                return (
                  <div key={r.id} className="border-b border-gray-50 last:border-0">
                    <div
                      onClick={() => toggleExpand(r.id)}
                      className={`grid ${ARCHIVE_COLS} gap-3 items-center px-5 py-3.5 cursor-pointer transition-colors ${
                        isOpen ? 'bg-[#F5F9F3]' : 'hover:bg-[#FAFAF6]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar initials={r.cashier.initials} />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-700">
                            {r.cashier.name}
                            <CashierTags r={r} />
                          </p>
                          {r.cashier.matricule && (
                            <p className="text-xs text-gray-400 font-mono">{r.cashier.matricule}</p>
                          )}
                        </div>
                      </div>
                      <p className="text-sm font-medium text-gray-700">{r.decided_by ?? '—'}</p>
                      <p className="text-[15px] font-bold text-[#2E7D32]">{fmt(r.amount)}</p>
                      <div>
                        <p className="text-sm font-medium text-gray-700">{r.date}</p>
                        <p className="text-xs text-gray-400">{r.time}</p>
                      </div>
                      <div className="space-y-1">
                        <AuditStep label={`Remise · ${r.time}`} />
                        <AuditStep label={`Décision · ${r.decided_by ?? '—'} · ${r.decided_at ?? '—'}`} />
                        {r.anomalie_decision && (
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 shrink-0" />
                            <span className="text-xs text-yellow-700 font-medium">
                              Anomalie {r.anomalie_decision.resolution === 'justified' ? 'justifiée' : 'imputée'}
                              {r.anomalie_decision.amount ? ` · ${fmt(r.anomalie_decision.amount)}` : ''}
                            </span>
                          </div>
                        )}
                      </div>
                      <div>
                        {r.decision === 'approved' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#DDEAD5] text-[#1B5E20]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32]" /> Approuvé
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500" /> Rejeté
                          </span>
                        )}
                      </div>
                      <div className="flex justify-center">
                        {isOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                      </div>
                    </div>

                    {isOpen && (
                      <div className="bg-[#F5F9F3] border-t border-[#DDEAD5] px-6 py-5">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                          <ExpandSection title="Acteurs">
                            <ExpandField label="Caissière"  value={r.cashier.name} />
                            {r.cashier.matricule && <ExpandField label="Matricule" value={r.cashier.matricule} />}
                            <ExpandField label="Validé par" value={r.decided_by ?? '—'} />
                            <ExpandField label="Décision à" value={r.decided_at ?? '—'} />
                          </ExpandSection>

                          <ExpandSection title="Montants">
                            <ExpandField label="Ouverture (donné)" value={fmt(r.opening_amount)} />
                            {r.expected_amount != null && <ExpandField label="Attendu" value={fmt(r.expected_amount)} />}
                            <ExpandField label="Remis" value={fmt(r.amount)} green />
                            {disc != null && (
                              <ExpandField label="Écart" value={fmtSigned(disc)} className={discrepancyClass(disc)} />
                            )}
                            {r.anomalie_decision?.amount != null && (
                              <ExpandField
                                label={r.anomalie_decision.resolution === 'justified' ? 'Montant justifié' : 'Montant imputé'}
                                value={fmt(r.anomalie_decision.amount)}
                              />
                            )}
                            <ExpandField label="Session" value={r.session_id.slice(0, 8).toUpperCase()} />
                            <ExpandField label="Date · Heure" value={`${r.date} · ${r.time}`} />
                          </ExpandSection>

                          <ExpandSection title="Notes">
                            {r.auto_closed && (
                              <NoteBox label="Clôture automatique" tone="amber">
                                Session fermée par le système : montant théorique, argent non compté.
                              </NoteBox>
                            )}
                            {r.closing_note && (
                              <NoteBox label="Note de la caissière" tone="gray">{r.closing_note}</NoteBox>
                            )}
                            {r.anomalie_decision && (
                              <NoteBox
                                label={r.anomalie_decision.resolution === 'justified' ? 'Justification' : "Motif d'imputation"}
                                tone="amber"
                              >
                                {r.anomalie_decision.note}
                              </NoteBox>
                            )}
                            {r.reject_reason && (
                              <NoteBox label="Motif de rejet" tone="red">{r.reject_reason}</NoteBox>
                            )}
                            {!r.auto_closed && !r.closing_note && !r.anomalie_decision && !r.reject_reason && (
                              <p className="text-sm text-gray-400 italic">Aucune note</p>
                            )}
                          </ExpandSection>
                        </div>

                        <div className="mt-4 flex justify-end">
                          <button
                            onClick={e => { e.stopPropagation(); exportRemisePDF(r); }}
                            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 border border-gray-200 hover:bg-gray-50 transition-colors"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            Exporter PDF
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {activeList.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            totalItems={activeList.length}
            pageSize={pageSize}
            onPageSizeChange={(s: number) => { setPageSize(s); setCurrentPage(1); }}
          />
        )}
      </div>

      <AnomalieModal
        remise={anomalieTarget}
        onClose={() => setAnomalieTarget(null)}
        onConfirm={handleAnomalieConfirm}
      />

      <RejectRemiseModal
        remise={rejectTarget}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleRejectConfirm}
      />
    </div>
  );
};

// ─── Sous-composants du détail ────────────────────────────────────────────────
const ExpandSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">{title}</p>
    <div className="space-y-2">{children}</div>
  </div>
);

const ExpandField: React.FC<{ label: string; value: string; green?: boolean; className?: string }> = ({
  label, value, green, className,
}) => (
  <div className="flex items-baseline justify-between gap-4">
    <span className="text-xs text-gray-400 shrink-0">{label}</span>
    <span className={`text-sm font-medium text-right ${className ?? (green ? 'text-[#2E7D32]' : 'text-gray-700')}`}>{value}</span>
  </div>
);

const NoteBox: React.FC<{ label: string; tone: 'amber' | 'red' | 'gray'; children: React.ReactNode }> = ({
  label, tone, children,
}) => (
  <div>
    <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1">{label}</p>
    <p className={`text-sm leading-relaxed rounded-lg px-3 py-2.5 border ${
      tone === 'red'   ? 'text-red-600 bg-red-50 border-red-100'
      : tone === 'amber' ? 'text-yellow-800 bg-yellow-50 border-yellow-100'
      : 'text-gray-700 bg-white border-[#DDEAD5]'
    }`}>
      {children}
    </p>
  </div>
);

export default RemisesTable;