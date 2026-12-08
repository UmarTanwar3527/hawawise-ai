import { Icon, type IconName } from "@/components/ui/icon";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils/cn";

const { name, links } = siteConfig.developer;

const developerLinks: { label: string; accessibleName: string; href: string; icon: IconName }[] = [
  { label: "Portfolio", accessibleName: `${name}'s portfolio`, href: links.portfolio, icon: "globe" },
  { label: "GitHub", accessibleName: `${name} on GitHub`, href: links.github, icon: "github" },
  { label: "LinkedIn", accessibleName: `${name} on LinkedIn`, href: links.linkedin, icon: "linkedin" },
];

type DeveloperLinksProps = {
  /** Icon-only links, e.g. in a footer. The accessible name still carries the label. */
  compact?: boolean;
  className?: string;
};

/** The developer's public profile links. They open in a new tab. */
export function DeveloperLinks({ compact = false, className }: DeveloperLinksProps) {
  return (
    <ul className={cn("flex flex-wrap items-center", compact ? "gap-1" : "gap-2", className)}>
      {developerLinks.map((link) => (
        <li key={link.href}>
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "inline-flex items-center text-sm font-medium text-slate-200 transition-colors hover:text-white",
              compact
                ? "size-9 justify-center rounded-lg hover:bg-white/10"
                : "h-10 gap-2 rounded-lg border border-white/20 px-3.5 hover:border-white/40 hover:bg-white/10",
            )}
          >
            <Icon name={link.icon} size={compact ? 18 : 16} />
            {compact ? null : <span aria-hidden="true">{link.label}</span>}
            <span className="sr-only">{link.accessibleName} (opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
