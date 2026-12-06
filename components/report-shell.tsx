import Link from "next/link";
import { Crosshair, ShieldCheck } from "lucide-react";

import { SITE } from "@/lib/constants";

export function ReportBackgroundEffects() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="absolute inset-x-0 top-0 h-[820px] bg-fine-grid opacity-35 [background-size:46px_46px] [mask-image:linear-gradient(to_bottom,black,transparent_90%)]" />
      <div className="absolute -right-48 -top-56 h-[760px] w-[760px] rounded-full bg-blood/[0.13] blur-[170px]" />
      <div className="absolute -left-64 top-[480px] h-[620px] w-[620px] rounded-full bg-acid/[0.04] blur-[170px]" />
      <div className="absolute left-1/2 top-[170px] h-[460px] w-[900px] -translate-x-1/2 rounded-full bg-blood/[0.045] blur-3xl" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blood/70 to-transparent" />
      <div className="absolute inset-x-0 top-[720px] h-px bg-gradient-to-r from-transparent via-line-strong to-transparent" />
      <div className="absolute left-[calc(50%-590px)] top-0 hidden h-full w-px bg-gradient-to-b from-blood/25 via-line to-transparent xl:block" />
      <div className="absolute right-[calc(50%-590px)] top-0 hidden h-full w-px bg-gradient-to-b from-blood/25 via-line to-transparent xl:block" />
    </div>
  );
}

export function ReportFooter() {
  return (
    <footer className="mt-14 border-t border-line-strong bg-[#0b0606]/80">
      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-gradient-to-r from-transparent via-blood/70 to-transparent"
      />
      <div className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center border border-line-strong bg-black/30">
                <Crosshair className="h-3.5 w-3.5 text-acid" />
              </span>
              <span className="font-display text-[13px] font-bold uppercase tracking-[0.14em] text-bone">
                SVR<span className="text-acid">//</span>{SITE.server} WAR HUB
              </span>
            </div>
            <p className="mt-3 max-w-xl text-[11px] leading-relaxed text-zinc-500">
              Unified Server {SITE.server} portal for Last Z: Survival Shooter —
              NAP Violation Enforcement, Cross-Server Capital War Top 100
              standings, and [L0LZ] Alliance War weekly scoreboards.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-display uppercase tracking-[0.1em]">
            <Link href="/" className="text-ash transition-colors hover:text-acid-300">
              NAP Violations
            </Link>
            <span className="text-line-strong">/</span>
            <Link href="/capital-war/" className="text-ash transition-colors hover:text-acid-300">
              Capital War
            </Link>
            <span className="text-line-strong">/</span>
            <Link href="/alliance-war/" className="text-ash transition-colors hover:text-acid-300">
              Alliance War
            </Link>
            <span className="ml-2 flex h-8 w-8 items-center justify-center border border-acid/20 bg-acid/[0.04]">
              <ShieldCheck className="h-4 w-4 text-acid/80" />
            </span>
          </div>
        </div>
        <div className="mt-6 flex flex-col justify-between gap-2 border-t border-line pt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-600 sm:flex-row sm:items-center">
          <span>Built for the Server {SITE.server} community · Not affiliated with the game publisher</span>
          <span>Verified in-game leaderboards · Static fast delivery</span>
        </div>
      </div>
    </footer>
  );
}
