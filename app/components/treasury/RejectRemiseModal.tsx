'use client';
import React, { useEffect, useState } from 'react';
import { X, AlertTriangle, Loader2 } from 'lucide-react';

const MIN_REASON_LENGTH = 10;

const fmt = (n: number) =>
  new Intl.NumberFormat('fr-HT', { maximumFractionDigits: 0 }).format(n) + ' G';

export interface RejectTarget {
  id: string;
  cashier: { name: string };
  amount: number;
  session_id: string;
  date: string;
  time: string;
}

interface RejectRemiseModalProps {
  remise: RejectTarget | null;
  onClose: () => void;
  /** Doit lancer une Error avec un message lisible en cas d'échec. */
  onConfirm: (id: string, reason: string) => Promise<void>;
}

const RejectRemiseModal: React.FC<RejectRemiseModalProps> = ({ remise, onClose, onConfirm }) => {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Réinitialise le formulaire à chaque ouverture
  useEffect(() => {
    if (remise) {
      setReason('');
      setError(null);
      setSubmitting(false);
    }
  }, [remise]);

  // Échap pour fermer
  useEffect(() => {
    if (!remise) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !submitting) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [remise, submitting, onClose]);

  if (!remise) return null;

  const trimmed = reason.trim();
  const canSubmit = trimmed.length >= MIN_REASON_LENGTH && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(remise.id, trimmed);
    } catch (err: any) {
      setError(err?.message || "Impossible d'enregistrer le rejet.");
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !submitting && onClose()} />

      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-10">
        {/* En-tête */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">Rejeter la remise</h3>
              <p className="text-xs text-gray-500 mt-0.5">Le motif sera conservé dans l&apos;audit trail</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-2 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-4">
            {/* Rappel de la remise */}
            <div className="rounded-xl bg-[#F9F9F6] border border-gray-100 px-4 py-3 space-y-1.5 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-gray-500">Caissière</span>
                <span className="font-semibold text-gray-900">{remise.cashier.name}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-gray-500">Montant remis</span>
                <span className="font-bold text-[#2E7D32]">{fmt(remise.amount)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-gray-500">Session</span>
                <span className="font-mono text-gray-700">
                  {remise.session_id.slice(0, 8).toUpperCase()} · {remise.date} · {remise.time}
                </span>
              </div>
            </div>

            {/* Motif */}
            <div>
              <label htmlFor="reject-reason" className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                Motif du rejet *
              </label>
              <textarea
                id="reject-reason"
                autoFocus
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex. Montant compté différent du montant déclaré…"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-red-200 focus:border-red-400 transition-all resize-none"
              />
              <p className={`text-xs mt-1 ${trimmed.length >= MIN_REASON_LENGTH ? 'text-gray-400' : 'text-amber-600'}`}>
                {trimmed.length < MIN_REASON_LENGTH
                  ? `Au moins ${MIN_REASON_LENGTH} caractères (${trimmed.length}/${MIN_REASON_LENGTH})`
                  : 'Motif valide'}
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-100 text-xs text-red-700">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100 bg-gray-50/50">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl text-sm font-medium bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-red-600 text-white hover:bg-red-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
              Confirmer le rejet
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RejectRemiseModal;