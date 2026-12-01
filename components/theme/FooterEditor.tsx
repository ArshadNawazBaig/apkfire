"use client";

import { RotateCcw } from "lucide-react";
import { footerColumnKinds, footerColumnTitle, footerCredit, getFooterColumns } from "@/lib/footer";
import type { AppynOptions, Entry, Site } from "@/lib/types";
import { MenuEditor } from "./MenuEditor";
import { AssetInput, CheckOption, Setting, TextInput, type ThemeMedia } from "./PanelFields";
import { ThemeWidgetLayout } from "./ThemeWidgetLayout";

interface Props extends ThemeMedia {
  site: Site;
  options: AppynOptions;
  apps: Entry[];
  entries: Entry[];
  onChange: (patch: Partial<AppynOptions>) => void;
}

export function FooterEditor({ site, options, apps, entries, onChange, media, onUpload }: Props) {
  const columns = getFooterColumns(options);
  const defaults = getFooterColumns({ ...options, footerColumns: undefined });
  const showCredit = options.showFooterCredit !== false;
  const showLinks = options.showFooterLinks !== false;
  const showLogo = options.showFooterLogo !== false;
  return (
    <>
      <Setting label="Footer columns" help="Choose the content and order of the columns on this website.">
        <ThemeWidgetLayout
          key={site.id}
          location="footer"
          site={site}
          apps={apps}
          options={options}
          widgets={columns}
          kinds={footerColumnKinds.filter((kind) => kind !== "links" || !options.referenceCatalog)}
          heading={(column) => footerColumnTitle(column, options, site.name)}
          onChange={(footerColumns) => onChange({ footerColumns })}
        />
        {options.footerColumns && JSON.stringify(columns) !== JSON.stringify(defaults) && (
          <button
            type="button"
            className="btn secondary"
            onClick={() => onChange({ footerColumns: defaults })}
          >
            <RotateCcw size={15} aria-hidden /> Restore default columns
          </button>
        )}
      </Setting>
      <Setting label="Copyright">
        <CheckOption
          label="Show copyright"
          checked={showCredit}
          onChange={(showFooterCredit) => onChange({ showFooterCredit })}
        />
        {showCredit && (
          <>
            <TextInput
              label="Copyright text"
              multiline
              maxLength={2000}
              placeholder={site.name}
              value={options.footerText}
              onChange={(footerText) => onChange({ footerText })}
            />
            <label className="wp-widget-field">
              Copyright link (optional)
              <TextInput
                label="Copyright link"
                placeholder="https://"
                value={footerCredit(options, site.name).url}
                onChange={(footerCreditUrl) => onChange({ footerCreditUrl })}
              />
            </label>
          </>
        )}
      </Setting>
      <Setting label="Footer logo" help="The footer uses the site logo unless you choose another image.">
        <CheckOption
          label="Show footer logo"
          checked={showLogo}
          onChange={(showFooterLogo) => onChange({ showFooterLogo })}
        />
        {showLogo && (
          <AssetInput
            label="Footer logo"
            value={options.footerLogo ?? ""}
            media={media}
            onUpload={onUpload}
            onChange={(footerLogo) => onChange({ footerLogo })}
          />
        )}
      </Setting>
      <Setting label="Footer links">
        <CheckOption
          label="Show footer links"
          checked={showLinks}
          onChange={(showFooterLinks) => onChange({ showFooterLinks })}
        />
        {showLinks && (
          <MenuEditor
            location="footer"
            site={site}
            menus={options.menus}
            entries={entries}
            onChange={(menus) => onChange({ menus })}
          />
        )}
      </Setting>
      <Setting label="Homepage closing text" help="Appears above the footer on the homepage.">
        <TextInput
          label="Homepage closing text"
          value={options.homeOutro}
          maxLength={5000}
          multiline
          onChange={(homeOutro) => onChange({ homeOutro })}
        />
      </Setting>
    </>
  );
}
