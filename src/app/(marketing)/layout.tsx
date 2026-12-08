import Link from "next/link";
import type { ReactNode } from "react";

import { DeveloperLinks } from "@/components/layout/developer-links";
import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { siteConfig } from "@/config/site";

/** `wideOnly` links are hidden below 1024 px so the row fits on one line on tablets. */
const sectionLinks: { href: string; label: string; wideOnly?: boolean }[] = [
  { href: "/#modules", label: "What it does" },
  { href: "/map", label: "Map" },
  { href: "/demo", label: "Guided demo" },
  { href: "/#data-integrity", label: "Data integrity", wideOnly: true },
  { href: "/#principles", label: "Principles", wideOnly: true },
  { href: "/#developer", label: "Developer" },
];

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-night text-white [color-scheme:dark]">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-night/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Logo tone="light" />
          <nav aria-label="Sections" className="hidden md:block">
            <ul className="flex items-center gap-1">
              {sectionLinks.map((link) => (
                <li key={link.href} className={link.wideOnly ? "hidden lg:block" : undefined}>
                  <Link
                    href={link.href}
                    className="rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-300 hover:bg-white/10 hover:text-white"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <ButtonLink href="/dashboard" size="sm" className="ml-auto">
            Open dashboard
            <Icon name="arrowRight" size={16} />
          </ButtonLink>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>

      <footer className="border-t border-white/10 bg-night">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo tone="light" />
            <p className="mt-3 text-sm leading-6 text-slate-400">
              {siteConfig.description}
            </p>
          </div>
          <p className="max-w-md text-xs leading-5 text-slate-400">
            {siteConfig.name} is in active development. It provides general
            air-quality information, not medical advice. Community reports
            submitted in {siteConfig.name} are not official complaints to
            any authority.
          </p>
        </div>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-3 border-t border-white/10 py-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-400">
              Designed and built by{" "}
              <Link
                href="/#developer"
                className="font-medium text-slate-200 underline-offset-4 hover:text-white hover:underline"
              >
                {siteConfig.developer.name}
              </Link>
              , {siteConfig.developer.location}
            </p>
            <DeveloperLinks compact className="-ml-2 sm:-mr-2 sm:ml-0" />
          </div>
        </div>
      </footer>
    </div>
  );
}
