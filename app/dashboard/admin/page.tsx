import AdminDashboardPage from '@/app/components/dashboard/AdminDashboardPage';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Tableau de bord Administrateur',
  description: 'Gestion de la caisse — sessions, transactions et réconciliation',
};

export default function CashierPage() {
  return <AdminDashboardPage />;
}
