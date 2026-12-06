import type { Metadata } from "next";

import { CapitalWarView } from "@/components/capital-war-view";

export const metadata: Metadata = {
  title: "Capital War Report",
  description:
    "Server 837 Capital War cross-server top 100 standings, individual scores grouped by alliance, and deltas against the previous capture.",
};

export default function CapitalWarPage() {
  return <CapitalWarView />;
}
