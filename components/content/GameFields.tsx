"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import type { Block, MediaAsset } from "@/lib/types";
import { forEntrySection, MediaPicker, type MediaUpload } from "./MediaPicker";
import { BlockEditor } from "./BlockEditor";

const emptyContent: Block[] = [];

interface Props {
  block: Block;
  update: (patch: Partial<Block>) => void;
  media: MediaAsset[];
  onUpload?: MediaUpload;
}
type TextKey =
  | "text"
  | "publisher"
  | "version"
  | "android"
  | "size"
  | "releaseDate"
  | "updatedDate"
  | "installs"
  | "price"
  | "storeUrl"
  | "liveWebsiteUrl"
  | "websiteButtonText"
  | "videoUrl";
function Details({
  title,
  children,
  count,
}: {
  title: string;
  children: ReactNode;
  count?: number;
}) {
  return (
    <details className="cms-game-section">
      <summary>
        {title}
        {count !== undefined && <span>{count}</span>}
      </summary>
      <div>{children}</div>
    </details>
  );
}
function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      className="cms-icon-btn danger"
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      <Trash2 size={15} />
    </button>
  );
}
function PageShareFields({ page, title, description, changeTitle, changeDescription }: {
  page: string;
  title?: string;
  description?: string;
  changeTitle: (value: string) => void;
  changeDescription: (value: string) => void;
}) {
  return (
    <>
      <label className="cms-label">
        {page} share title
        <input className="cms-input" maxLength={250} value={title ?? ""}
          placeholder="Use automatic title" onChange={(event) => changeTitle(event.target.value)} />
      </label>
      <label className="cms-label">
        {page} share description
        <textarea className="cms-input" maxLength={700} rows={3} value={description ?? ""}
          placeholder="Use automatic description" onChange={(event) => changeDescription(event.target.value)} />
      </label>
    </>
  );
}
function mapItem<T>(items: T[], index: number, patch: Partial<T>) {
  return items.map((item, i) => (i === index ? { ...item, ...patch } : item));
}
function shiftItem<T>(items: T[], index: number, by: number) {
  const result = [...items];
  const [item] = result.splice(index, 1);
  result.splice(index + by, 0, item);
  return result;
}

export function GameFields({ block, update, media, onUpload }: Props) {
  const [picking, setPicking] = useState(false);
  const websiteHelpId = useId();
  const buttonHelpId = useId();
  const downloads = block.downloads ?? [],
    versions = block.versions ?? [],
    screenshots = block.screenshots ?? [];
  function input(
    key: TextKey,
    label: string,
    maxLength: number,
    type = "text",
    placeholder?: string,
    descriptionId?: string
  ) {
    return (
      <label className="cms-label">
        {label}
        <input
          className="cms-input"
          value={block[key] ?? ""}
          type={type}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-describedby={descriptionId}
          onChange={(e) => update({ [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <div className="cms-block-fields cms-game-editor">
      {input("text", "Game name", 300, "text", "Game title")}
      {input("publisher", "Publisher", 150, "text", "Developer or publisher")}
      <div className="cms-game-pair">
        {input("version", "Game version", 80)}
        {input(
          "android",
          "Android requirement",
          120,
          "text",
          "e.g. Android 12+"
        )}
      </div>
      {input(
        "storeUrl",
        "Official store or download URL",
        2048,
        "url",
        "https://…"
      )}
      <Details title="App information">
        <label className="cms-label">
          Software type
          <Dropdown
            className="cms-select"
            aria-label="Software type"
            value={block.softwareType ?? ""}
            onValueChange={(value) =>
              update({ softwareType: (value || undefined) as Block["softwareType"] })
            }
            options={[
              { value: "", label: "Automatic · use category" },
              { value: "game", label: "Android game" },
              { value: "application", label: "Android app" },
            ]}
          />
        </label>
        <div className="cms-game-pair">
          {input("size", "File size", 80, "text", "e.g. 150 MB")}
          {input("price", "Price", 80)}
          {input("releaseDate", "Release date", 10, "date")}
          {input("updatedDate", "App update date", 10, "date")}
          {input("installs", "Installs", 80)}
          <label className="cms-label">
            Rating
            <input
              className="cms-input"
              type="number"
              min={0}
              max={5}
              step="0.1"
              value={block.rating ?? ""}
              onChange={(e) =>
                update({
                  rating: Number.isFinite(e.target.valueAsNumber)
                    ? e.target.valueAsNumber
                    : undefined,
                })
              }
            />
          </label>
          <label className="cms-label">
            Rating count
            <input
              className="cms-input"
              type="number"
              min={0}
              step="1"
              value={block.ratingCount ?? ""}
              onChange={(e) =>
                update({
                  ratingCount: Number.isFinite(e.target.valueAsNumber)
                    ? e.target.valueAsNumber
                    : undefined,
                })
              }
            />
          </label>
        </div>
        <label className="cms-checkbox">
          <input
            type="checkbox"
            checked={Boolean(block.mod)}
            onChange={(e) => update({ mod: e.target.checked })}
          />{" "}
          Mark as a MOD app
        </label>
      </Details>
      <Details title="Release notes and video">
        <label className="cms-label">
          What's new
          <textarea
            className="cms-input"
            rows={3}
            value={block.news ?? ""}
            onChange={(e) => update({ news: e.target.value })}
          />
        </label>
        {input("videoUrl", "Video URL", 2048, "url", "https://…")}
      </Details>
      <Details title="Screenshots" count={screenshots.length}>
        {screenshots.map((shot, index) => (
          <div className="cms-game-shot" key={index}>
            <img alt={shot.alt} src={shot.url} />
            <label className="cms-label">
              Alt text
              <input
                className="cms-input"
                value={shot.alt}
                maxLength={500}
                onChange={(e) =>
                  update({
                    screenshots: mapItem(screenshots, index, {
                      alt: e.target.value,
                    }),
                  })
                }
              />
            </label>
            <div>
              <button
                type="button"
                className="cms-icon-btn"
                aria-label="Move screenshot up"
                disabled={index === 0}
                onClick={() =>
                  update({ screenshots: shiftItem(screenshots, index, -1) })
                }
              >
                <ArrowUp size={15} />
              </button>
              <button
                type="button"
                className="cms-icon-btn"
                aria-label="Move screenshot down"
                disabled={index === screenshots.length - 1}
                onClick={() =>
                  update({ screenshots: shiftItem(screenshots, index, 1) })
                }
              >
                <ArrowDown size={15} />
              </button>
              <Remove
                label="Remove screenshot"
                onClick={() =>
                  update({
                    screenshots: screenshots.filter((_, i) => i !== index),
                  })
                }
              />
            </div>
          </div>
        ))}
        {screenshots.length < 30 && (
          <button
            className="cms-btn"
            type="button"
            onClick={() => setPicking(true)}
          >
            <ImagePlus size={15} />
            Add screenshot
          </button>
        )}
      </Details>
      <Details title="Download links">
        <div>
          {input(
            "liveWebsiteUrl",
            "Live game website URL",
            2048,
            "url",
            "https://…",
            websiteHelpId
          )}
          <small id={websiteHelpId}>
            The button opens this webpage in a new tab. Leave it blank to use the official store listing.
          </small>
        </div>
        <div className="cms-game-pair">
          {input("websiteButtonText", "Download button text", 150, "text", "Use site setting", buttonHelpId)}
          <label className="cms-label">
            Redirect timer in seconds
            <input
              className="cms-input"
              type="number"
              min={0}
              max={120}
              step={1}
              placeholder="Use site setting"
              aria-describedby={buttonHelpId}
              value={block.websiteRedirectDelay ?? ""}
              onChange={(e) => update({ websiteRedirectDelay: e.target.value === "" ? undefined : e.target.valueAsNumber })}
            />
          </label>
        </div>
        <small id={buttonHelpId}>
          Leave either field blank to use its site setting. A redirect timer of 0 opens the link immediately after a click.
        </small>
        <div>
          <p className="cms-label">
            Download section content
            <small>Add notes, images, or instructions beneath the game website button.</small>
          </p>
          <BlockEditor
            blocks={block.downloadContent ?? emptyContent}
            label="Download section content"
            media={media}
            onUpload={forEntrySection(onUpload, "downloads")}
            onChange={(downloadContent) => update({ downloadContent })}
            allowGame={false}
          />
        </div>
        <PageShareFields
          page="Download page" title={block.downloadShareTitle} description={block.downloadShareDescription}
          changeTitle={(downloadShareTitle) => update({ downloadShareTitle })}
          changeDescription={(downloadShareDescription) => update({ downloadShareDescription })}
        />
      </Details>
      <Details title="Catalog files" count={downloads.length}>
        {downloads.map((link, index) => (
          <div className="cms-game-record" key={index}>
            <div className="cms-game-record-top">
              <strong>Link {index + 1}</strong>
              <Remove
                label="Remove download link"
                onClick={() =>
                  update({ downloads: downloads.filter((_, i) => i !== index) })
                }
              />
            </div>
            <label className="cms-label">
              Link text
              <input
                className="cms-input"
                maxLength={120}
                value={link.label}
                onChange={(e) =>
                  update({
                    downloads: mapItem(downloads, index, {
                      label: e.target.value,
                    }),
                  })
                }
              />
            </label>
            <label className="cms-label">
              Download URL
              <input
                className="cms-input"
                type="url"
                placeholder="https://…"
                maxLength={2048}
                value={link.url}
                onChange={(e) =>
                  update({
                    downloads: mapItem(downloads, index, {
                      url: e.target.value,
                    }),
                  })
                }
              />
            </label>
          </div>
        ))}
        {downloads.length < 40 && (
          <button
            type="button"
            className="cms-btn"
            onClick={() =>
              update({ downloads: [...downloads, { label: "", url: "" }] })
            }
          >
            <Plus size={15} />
            Add download link
          </button>
        )}
      </Details>
      <Details title="Previous versions" count={versions.length}>
        {versions.map((version, index) => (
          <div className="cms-game-record" key={index}>
            <div className="cms-game-record-top">
              <strong>Release {index + 1}</strong>
              <Remove
                label="Remove release"
                onClick={() =>
                  update({ versions: versions.filter((_, i) => i !== index) })
                }
              />
            </div>
            <div className="cms-game-pair">
              <label className="cms-label">
                Version number
                <input
                  className="cms-input"
                  maxLength={80}
                  value={version.version}
                  onChange={(e) =>
                    update({
                      versions: mapItem(versions, index, {
                        version: e.target.value,
                      }),
                    })
                  }
                />
              </label>
              <label className="cms-label">
                Version date
                <input
                  className="cms-input"
                  type="date"
                  value={version.date}
                  onChange={(e) =>
                    update({
                      versions: mapItem(versions, index, {
                        date: e.target.value,
                      }),
                    })
                  }
                />
              </label>
            </div>
            <div className="cms-field-grid">
              {(["size", "android"] as const).map((field) => (
                <label className="cms-label" key={field}>
                  {field === "size"
                    ? "Release file size"
                    : "Release Android requirement"}
                  <input
                    className="cms-input"
                    maxLength={field === "size" ? 80 : 120}
                    value={version[field] ?? ""}
                    onChange={(e) =>
                      update({
                        versions: mapItem(versions, index, {
                          [field]: e.target.value,
                        }),
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <label className="cms-label">
              Release download URL
              <input
                className="cms-input"
                type="url"
                maxLength={2048}
                placeholder="https://…"
                value={version.url}
                onChange={(e) =>
                  update({
                    versions: mapItem(versions, index, { url: e.target.value }),
                  })
                }
              />
            </label>
            <PageShareFields
              page="Version page" title={version.shareTitle} description={version.shareDescription}
              changeTitle={(shareTitle) => update({ versions: mapItem(versions, index, { shareTitle }) })}
              changeDescription={(shareDescription) => update({ versions: mapItem(versions, index, { shareDescription }) })}
            />
          </div>
        ))}
        {versions.length < 100 && (
          <button
            type="button"
            className="cms-btn"
            onClick={() =>
              update({
                versions: [...versions, { version: "", date: "", url: "" }],
              })
            }
          >
            <Plus size={15} />
            Add previous version
          </button>
        )}
      </Details>
      {picking && (
        <MediaPicker
          media={media}
          onUpload={forEntrySection(onUpload, "screenshots")}
          onClose={() => setPicking(false)}
          onPick={(asset) => {
            update({
              screenshots: [...screenshots, { url: asset.url, alt: asset.alt }],
            });
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}
