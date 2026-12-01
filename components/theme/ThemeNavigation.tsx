import { Dropdown } from "@/components/ui/Dropdown";
import { SiteSelector } from "@/components/studio/SiteSelector";
import { StudioBrand } from "@/components/studio/UI";
import type { Site } from "@/lib/types";
import { panelGroups, type PanelSection } from "./panel-sections";

const sectionChoices = panelGroups.flatMap(({ label: group, sections }) =>
  sections.map(({ id, label }) => ({ value: id, label, group })),
);

interface Props {
  site: Site;
  sites: Site[];
  section: PanelSection;
  disabled: boolean;
  onSection: (value: PanelSection) => void;
  onSite: (id: string) => void;
  onBack: () => void;
}

export function ThemeNavigation({ site, sites, section, disabled, onSection, onSite, onBack }: Props) {
  return (
    <aside className="theme-sidebar" aria-label="Theme studio navigation">
      <div className="sidebar-top">
        <button type="button" className="brand-home" onClick={onBack} aria-label="ArcadePress overview">
          <StudioBrand />
        </button>
      </div>
      <SiteSelector site={site} sites={sites} choose={onSite} />
      <nav className="studio-nav" aria-label="Theme settings sections">
        {panelGroups.map(({ label, sections }) => (
          <section key={label}>
            <h2>{label}</h2>
            {sections.map(({ id, label: title, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={section === id ? "page" : undefined}
                className={section === id ? "is-active" : undefined}
                disabled={disabled}
                onClick={() => onSection(id)}
              >
                <Icon size={18} strokeWidth={1.75} aria-hidden />
                {title}
              </button>
            ))}
          </section>
        ))}
      </nav>
      <Dropdown
        className="theme-section-picker"
        aria-label="Panel section"
        value={section}
        disabled={disabled}
        options={sectionChoices}
        onValueChange={(id) => onSection(id as PanelSection)}
      />
    </aside>
  );
}
