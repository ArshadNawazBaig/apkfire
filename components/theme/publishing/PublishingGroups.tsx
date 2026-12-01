"use client";
import type { WorkspaceChange } from "@/lib/workspace-changes";
import { useState } from "react";
import type { Entry, Site, MediaAsset } from "@/lib/types";
import {
  fileHosts,
  hostedFile,
  type PublishingOptions,
  type ImportSettings,
  type PreserveField,
} from "@/lib/publishing-options";
import {
  CheckOption,
  Choice,
  CountInput,
  Setting,
  TextInput,
} from "../PanelFields";
import { CatalogTransfer } from "./CatalogTransfer";
const preserve: Record<PreserveField, string> = {
  title: "Title",
  description: "Description",
  category: "Categories",
  cover: "Featured image",
  screenshots: "Screenshots",
  video: "Video",
  downloads: "Download links and section content",
};
interface Props {
  group: "importer" | "mods" | "servers" | "shorteners" | "updates";
  settings: PublishingOptions;
  site: Site;
  entries: Entry[];
  media: MediaAsset[];
  onChange: (options: PublishingOptions) => void;
  onWorkspaceChange: (change: WorkspaceChange) => void;
}
export function PublishingGroups({
  group,
  settings,
  site,
  entries,
  media,
  onChange,
  onWorkspaceChange,
}: Props) {
  const [sample, setSample] = useState("");
  function change(patch: Partial<PublishingOptions>) {
    onChange({ ...settings, ...patch });
  }
  if (group === "servers") {
    const address = settings.fileBases[settings.fileHost] ?? "",
      result = sample ? hostedFile(sample, settings) : null;
    return (
      <>
        <Setting
          label="External server"
          help="Choose the delivery host for relative download files in your catalog imports."
        >
          <Choice
            label="External server"
            value={settings.fileHost}
            labels={fileHosts}
            onChange={(fileHost) => change({ fileHost })}
          />
        </Setting>
        {settings.fileHost !== "direct" && (
          <Setting
            label="Public file address"
            help="Use a public HTTPS directory or a URL containing {file}. Upload files with your existing hosting account."
          >
            <TextInput
              label="Public file address"
              value={address}
              placeholder="https://downloads.example.com/apps/"
              onChange={(value) =>
                change({
                  fileBases: {
                    ...settings.fileBases,
                    [settings.fileHost]: value,
                  },
                })
              }
            />
          </Setting>
        )}
        <Setting
          label="Check a file address"
          help="Resolve a file path locally before importing it."
        >
          <TextInput
            label="File path to check"
            value={sample}
            onChange={setSample}
            placeholder={
              settings.fileHost === "direct"
                ? "https://downloads.example.com/file.zip"
                : "releases/file.zip"
            }
          />
          {sample && (
            <output>
              {result ||
                "Enter a supported address and check the server settings."}
            </output>
          )}
        </Setting>
        <Setting label="Remote uploads">
          <p className="wp-note">
            Appyn’s remote upload connector requires its licensed service and a
            linked provider account. This installation accepts public HTTPS
            files you already host.
          </p>
        </Setting>
      </>
    );
  }
  if (group === "shorteners")
    return (
      <>
        <Setting label="URL shortener">
          <CheckOption
            label="Enable site short links"
            checked={settings.shortLinks}
            onChange={(shortLinks) => change({ shortLinks })}
          />
          <p className="wp-note">
            Published download links use a short address on this website. Each
            address resolves only to a saved file destination.
          </p>
        </Setting>
        <Setting label="Original link">
          <CheckOption
            label="Show the original download link"
            checked={settings.showOriginal}
            disabled={!settings.shortLinks}
            onChange={(showOriginal) => change({ showOriginal })}
          />
        </Setting>
        <Setting label="External shortener services">
          <p className="wp-note">
            Paid shorteners require an external service account. The built-in
            shortener runs on your site and has no API key.
          </p>
        </Setting>
      </>
    );
  const mod = group === "mods",
    key = mod ? "mods" : "imports",
    rule = settings[key];
  function set(patch: Partial<ImportSettings>) {
    change({ [key]: { ...rule, ...patch } });
  }
  return (
    <>
      <CatalogTransfer
        key={group}
        site={site}
        entries={entries}
        media={media}
        settings={settings}
        mod={mod}
        onWorkspaceChange={onWorkspaceChange}
        updateOnly={group === "updates"}
      />
      <Setting label="Default post status">
        <Choice
          label="Default post status"
          value={rule.status}
          labels={{ draft: "Draft", published: "Published" }}
          onChange={(status) => set({ status })}
        />
      </Setting>
      <Setting label="If app already exists">
        <Choice
          label="If app already exists"
          value={rule.duplicates}
          labels={{
            skip: "Skip the existing post",
            update: "Update the existing post",
          }}
          onChange={(duplicates) => set({ duplicates })}
        />
      </Setting>
      <Setting
        label="Language"
        help="Language used when requesting the Google Play listing."
      >
        <TextInput
          label="Importer language"
          value={rule.language}
          maxLength={12}
          onChange={(language) => set({ language })}
        />
      </Setting>
      <Setting label="Permalink suffix">
        <TextInput
          label="Permalink suffix"
          value={rule.suffix}
          maxLength={35}
          onChange={(suffix) => set({ suffix })}
        />
      </Setting>
      <Setting label="Post information">
        {(
          [
            ["category", "Import categories"],
            ["developer", "Import developer"],
            ["rating", "Import ratings"],
          ] as const
        ).map(([id, label]) => (
          <CheckOption
            key={id}
            label={label}
            checked={rule[id]}
            onChange={(value) => set({ [id]: value })}
          />
        ))}
      </Setting>
      <Setting
        label="Number of screenshots"
        help="Maximum screenshots retained from an imported catalog entry."
      >
        <CountInput
          label="Number of screenshots"
          min={0}
          max={30}
          value={rule.screenshots}
          onChange={(screenshots) => set({ screenshots })}
        />
      </Setting>
      <Setting label="Fields to keep when updating">
        {(Object.keys(preserve) as PreserveField[]).map((key) => (
          <CheckOption
            key={key}
            label={preserve[key]}
            checked={rule.preserve.includes(key)}
            onChange={(keep) =>
              set({
                preserve: keep
                  ? [...rule.preserve, key]
                  : rule.preserve.filter((k) => k !== key),
              })
            }
          />
        ))}
      </Setting>
      <Setting label="Version history">
        <CheckOption
          label="Keep the previous release when importing a new version"
          checked={rule.archiveVersion}
          onChange={(archiveVersion) => set({ archiveVersion })}
        />
      </Setting>
      <Setting label="Appyn API">
        <p className="wp-note">
          The Appyn API, automated update feed and MOD provider require an
          active ThemesPixel license and authorized domain. Use a local catalog,
          a WordPress export or a public Google Play listing here.
        </p>
      </Setting>
    </>
  );
}
