"use client";

import { Monitor, Smartphone } from "lucide-react";
import type { AppfireOptions } from "@/lib/types";
import { gridColumns } from "@/lib/theme-defaults";
import { Dropdown } from "@/components/ui/Dropdown";
import { Setting } from "./PanelFields";

type Columns = Pick<AppfireOptions, "desktopColumns" | "mobileColumns">;

const devices = [
  {
    key: "desktopColumns",
    label: "Desktop columns",
    ...gridColumns.desktopColumns,
    Icon: Monitor,
  },
  {
    key: "mobileColumns",
    label: "Mobile columns",
    ...gridColumns.mobileColumns,
    Icon: Smartphone,
  },
] as const;

export function GridColumns({
  options,
  onChange,
}: {
  options: Columns;
  onChange: (patch: Partial<Columns>) => void;
}) {
  return (
    <Setting
      label="App grid columns"
      help="Choose how many app cards appear in each row on desktop and mobile."
    >
      <div className="wp-grid-column-inputs">
        {devices.map(({ key, label, from, to, Icon }) => (
          <label key={key}>
            <span>
              <Icon size={15} aria-hidden />
              {label}
            </span>
            <Dropdown
              className="cms-select"
              aria-label={label}
              value={String(options[key])}
              onValueChange={(value) => onChange({ [key]: Number(value) })}
              options={Array.from({ length: to - from + 1 }, (_, index) => {
                const value = String(from + index);
                return { value, label: value };
              })}
            />
          </label>
        ))}
      </div>
    </Setting>
  );
}
