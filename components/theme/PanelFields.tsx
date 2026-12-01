"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ImageIcon, Images, Trash2 } from "lucide-react";
import type { MediaAsset } from "@/lib/types";
import { imageUrl } from "@/lib/appfire-validation";
import { Dropdown } from "@/components/ui/Dropdown";
import {
  MediaPicker,
  type MediaUpload,
} from "@/components/content/MediaPicker";

export interface ThemeMedia {
  media: MediaAsset[];
  onUpload?: MediaUpload;
}

export function Setting({
  label,
  help,
  children,
}: {
  label: string;
  help?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} aria-describedby={help ? id + "-help" : undefined} className="ap-option">
      <div className="ap-option-name">
        <strong id={id}>{label}</strong>
        {help && <p id={id + "-help"}>{help}</p>}
      </div>
      <div className="ap-option-values">{children}</div>
    </div>
  );
}

export function TextInput({
  label,
  value,
  onChange,
  multiline,
  placeholder,
  type = "text",
  maxLength = 2000,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
  type?: "text" | "url";
  maxLength?: number;
}) {
  const props = {
    "aria-label": label,
    className: "cms-input",
    value,
    placeholder,
    maxLength,
  };
  return multiline ? (
    <textarea {...props} rows={3} onChange={(e) => onChange(e.target.value)} />
  ) : (
    <input {...props} type={type} onChange={(e) => onChange(e.target.value)} />
  );
}

export function CheckOption({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="ap-check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

export function Choice<T extends string>({
  label,
  value,
  labels,
  onChange,
}: {
  label: string;
  value: T;
  labels: Record<T, string>;
  onChange: (v: T) => void;
}) {
  return (
    <Dropdown
      aria-label={label}
      className="cms-select"
      value={value}
      onValueChange={(next) => onChange(next as T)}
      options={Object.entries<string>(labels).map(([value, label]) => ({ value, label }))}
    />
  );
}

export function CountInput({
  label,
  value,
  onChange,
  min = 1,
  max = 100,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (n: number) => void;
}) {
  return (
    <input
      className="cms-input ap-count"
      aria-label={label}
      type="number"
      step={1}
      min={min}
      max={max}
      value={value}
      onChange={(e) => {
        if (Number.isFinite(e.target.valueAsNumber))
          onChange(e.target.valueAsNumber);
      }}
    />
  );
}

export function ColorInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const expanded = /^#[a-f0-9]{3}$/i.test(value)
    ? "#" + [...value.slice(1)].map((c) => c + c).join("")
    : value;
  return (
    <div className="ap-color">
      <input
        aria-label={`Pick ${label.toLowerCase()}`}
        type="color"
        value={/^#[a-f0-9]{6}$/i.test(expanded) ? expanded : "#000000"}
        onChange={(e) => onChange(e.target.value)}
      />
      <TextInput
        label={`${label} hex color`}
        maxLength={7}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

export function AssetInput({
  label,
  value,
  onChange,
  media,
  onUpload,
}: ThemeMedia & {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="ap-asset">
      <div className="ap-asset-actions">
        <span className="ap-asset-preview" aria-hidden="true">
          {value && imageUrl.safeParse(value).success
            ? <img src={value} alt="" loading="lazy" />
            : <ImageIcon size={19} />}
        </span>
        <TextInput
          label={`${label} image path`}
          maxLength={2048}
          value={value}
          placeholder="Enter an image URL"
          onChange={onChange}
        />
        <button
          type="button"
          className="btn secondary ap-asset-choose"
          title={`Choose ${label.toLowerCase()}`}
          aria-label={`Choose ${label.toLowerCase()}`}
          onClick={() => setChoosing(true)}
        >
          <Images size={16} aria-hidden="true" /><span>Choose image</span>
        </button>
        {value && (
          <button
            type="button"
            className="icon-button theme-destructive"
            title={`Remove ${label.toLowerCase()}`}
            aria-label={`Remove ${label.toLowerCase()}`}
            onClick={() => onChange("")}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {choosing && (
        <MediaPicker
          media={media}
          onUpload={onUpload}
          onClose={() => setChoosing(false)}
          onPick={(asset) => {
            onChange(asset.url);
            setChoosing(false);
          }}
        />
      )}
    </div>
  );
}

export function OrderedChoices<T extends string>({
  label,
  values,
  items,
  onChange,
  max = Infinity,
  requiredItem,
}: {
  label: string;
  values: T[];
  items: Record<T, string>;
  onChange: (values: T[]) => void;
  max?: number;
  requiredItem?: T;
}) {
  const all = Object.keys(items) as T[];
  const ordered = [...values, ...all.filter((id) => !values.includes(id))];
  function move(index: number, offset: number) {
    const next = [...values];
    const [value] = next.splice(index, 1);
    next.splice(index + offset, 0, value);
    onChange(next);
  }
  return (
    <div className="ap-order" role="group" aria-label={label}>
      {ordered.map((id, index) => {
        const active = values.includes(id);
        return (
          <div key={id}>
            <CheckOption
              label={items[id]}
              checked={active}
              disabled={id === requiredItem || (!active && values.length >= max)}
              onChange={(enabled) =>
                onChange(
                  enabled
                    ? [...values, id]
                    : values.filter((value) => value !== id),
                )
              }
            />
            {active && (
              <span>
                <button
                  type="button"
                  className="cms-icon-btn"
                  aria-label={`Move ${items[id]} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  className="cms-icon-btn"
                  aria-label={`Move ${items[id]} down`}
                  disabled={index === values.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={15} />
                </button>
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Checklist({
  label,
  values,
  items,
  onChange,
  max = Infinity,
  emptyText = "Publish content to populate this list.",
}: {
  label: string;
  values: string[];
  items: { id: string; name: string }[];
  onChange: (values: string[]) => void;
  max?: number;
  emptyText?: string;
}) {
  const stale = values
    .filter((value) => !items.some((item) => item.id === value))
    .map((id) => ({ id, name: id }));
  const choices = [...items, ...stale];
  return choices.length ? (
    <div className="ap-select-order">
      <OrderedChoices
        label={label}
        values={values}
        max={max}
        items={Object.fromEntries(choices.map((item) => [item.id, item.name]))}
        onChange={onChange}
      />
    </div>
  ) : (
    <p className="ap-muted">{emptyText}</p>
  );
}
