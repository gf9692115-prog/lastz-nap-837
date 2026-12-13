"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, BarChart3, Crosshair, Crown, ShieldAlert } from "lucide-react";

import { LogoMark } from "./logo";

const NAV_ITEMS = [
  { href: "/", label: "NAP Violations", shortLabel: "NAP", icon: ShieldAlert },
  { href: "/capital-war/", label: "Capital War", shortLabel: "Capital War", icon: Crown },
  { href: "/alliance-war/", label: "Alliance War", shortLabel: "Alliance War", icon: BarChart3 },
  { href: "/base-finder/", label: "Base Finder", shortLabel: "Bases", icon: Crosshair },
] as const;

function isActivePath(pathname: string, href: string): boolean {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const cleanHref = href.replace(/\/+$/, "") || "/";
  if (cleanHref === "/") {
    return cleanPath === "/";
  }
  return cleanPath === cleanHref || cleanPath.startsWith(`${cleanHref}/`);
}

export function SiteHeader() {
  const pathname = usePathname() || "/";
  const onHome = isActivePath(pathname, "/");

  return (
    <header className="sticky top-0 z-40 border-b border-line-strong bg-[#0a0606]/95 backdrop-blur-xl">
      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-gradient-to-r from-blood via-acid to-blood"
      />
      <div className="mx-auto flex h-[66px] w-full max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid/80"
          aria-label="Last Z Server 837 War Hub home"
        >
          <span className="relative text-acid drop-shadow-[0_0_12px_rgba(242,169,0,0.25)]">
            <LogoMark className="h-9 w-9 transition-transform duration-500 group-hover:rotate-45" />
            <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-blood shadow-[0_0_12px_rgba(200,16,46,.95)]" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-display text-[15px] font-bold uppercase leading-none tracking-[0.12em] text-bone">
              SVR<span className="text-acid">//</span>837
            </span>
            <span className="mt-1.5 block truncate font-mono text-[9px] uppercase leading-none tracking-[0.22em] text-ash">
              Last Z · War Hub
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1.5 md:flex"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActivePath(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] transition-colors ${
                  active
                    ? "border-blood bg-gradient-to-b from-[#2b0e12] to-[#17090a] text-acid-300 shadow-[inset_0_0_12px_rgba(200,16,46,0.3)]"
                    : "border-transparent text-zinc-400 hover:border-line-strong hover:bg-black/30 hover:text-bone"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? "text-acid" : "text-ash"}`} aria-hidden="true" />
                {label}
              </Link>
            );
          })}
          {onHome ? (
            <>
              <span className="mx-2 h-4 w-px bg-line-strong" aria-hidden="true" />
              <a
                href="#leaderboard"
                className="px-1.5 text-[11px] font-medium tracking-wide text-zinc-500 transition-colors hover:text-acid-300"
              >
                Leaderboard
              </a>
              <a
                href="#evidence"
                className="px-1.5 text-[11px] font-medium tracking-wide text-zinc-500 transition-colors hover:text-acid-300"
              >
                Evidence
              </a>
            </>
          ) : null}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden rounded-sm border border-line-strong bg-black/30 px-2.5 py-1.5 font-mono text-[10px] tracking-[0.15em] text-ash sm:inline-flex">
            SVR <span className="ml-1 text-acid-300">837</span>
          </span>
          {onHome ? (
            <a
              href="#upload"
              className="group inline-flex h-9 items-center gap-2 rounded-sm bg-acid-300 px-3.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-[#1a0d08] transition-colors hover:bg-acid sm:px-4"
            >
              Upload Report
              <ArrowUpRight
                aria-hidden="true"
                className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>
          ) : (
            <Link
              href="/#upload"
              className="group inline-flex h-9 items-center gap-2 rounded-sm bg-acid-300 px-3.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-[#1a0d08] transition-colors hover:bg-acid sm:px-4"
            >
              Upload NAP
              <ArrowUpRight
                aria-hidden="true"
                className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </Link>
          )}
        </div>
      </div>

      {/* Mobile section switcher */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center gap-1 border-t border-line bg-[#0e0808]/95 px-3 py-1.5 md:hidden"
      >
        {NAV_ITEMS.map(({ href, shortLabel, icon: Icon }) => {
          const active = isActivePath(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-sm border py-1.5 font-display text-[10px] font-bold uppercase tracking-[0.09em] transition-colors ${
                active
                  ? "border-blood bg-[#240c0f] text-acid-300"
                  : "border-line bg-black/20 text-zinc-400 hover:text-bone"
              }`}
            >
              <Icon className={`h-3 w-3 ${active ? "text-acid" : "text-ash"}`} aria-hidden="true" />
              {shortLabel}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
