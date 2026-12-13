import DashboardTresorier from '@/app/components/dashboard/DashboardTresorier';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Tableau de bord Trésorerie Centrale',
  description: 'Gestion centralisée de la trésorerie et supervision des coffres',
};

export default function CashierPage() {
  return <DashboardTresorier />;
}