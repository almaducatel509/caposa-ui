import DashboardSuperviseur from "@/app/components/dashboard/DashboardSuperviseur";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: 'Tableau de bord - Supervision',
  description: 'Supervision des opérations de caisse et validation des écarts',
};

export default function CashierPage() {
  return <DashboardSuperviseur />;
}