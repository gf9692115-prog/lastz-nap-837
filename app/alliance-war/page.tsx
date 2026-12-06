import type { Metadata } from "next";

import { AllianceWarView } from "@/components/alliance-war-view";

export const metadata: Metadata = {
  title: "Alliance War Report",
  description:
    "Server 837 [L0LZ] Alliance War weekly report with daily score totals, distribution statistics, rank trajectory bump chart, and sortable 98-member pivot table.",
};

export default function AllianceWarPage() {
  return <AllianceWarView />;
}
