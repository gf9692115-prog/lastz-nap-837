import type { Metadata } from "next";

import { BaseFinderView } from "@/components/base-finder-view";

export const metadata: Metadata = {
  title: "Base Finder · Hybrid HQ Radar",
  description:
    "Search Last Z player bases by name, alliance, UID, or coordinates with shield filters, nearby farm radar, and optional live spiral-hunt companion connection.",
};

export default function BaseFinderPage() {
  return <BaseFinderView />;
}
