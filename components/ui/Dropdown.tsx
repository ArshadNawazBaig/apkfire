"use client";

import {
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import "@/styles/dropdown.css";

interface DropdownOption {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
}

interface DropdownProps {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly DropdownOption[];
  className?: string;
  id?: string;
  title?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  disabled?: boolean;
  placeholder?: string;
}

type ChoiceProps = DropdownProps & {
  editable?: false;
  triggerContent?: ReactNode;
  focusAfterSelect?: () => HTMLElement | null;
  ref?: Ref<HTMLButtonElement>;
};

type EditableProps = DropdownProps & { editable: true; maxLength?: number };

function handleOpenChange(
  open: boolean,
  details: { reason: string; event: Event },
) {
  // Let Escape close the list before the browser cancels an enclosing dialog.
  if (!open && details.reason === "escape-key") details.event.preventDefault();
}

const positioner = {
  className: "dropdown-positioner",
  positionMethod: "fixed",
  align: "start",
  sideOffset: 4,
  collisionPadding: 8,
} as const;

function ChoiceList({ options }: { options: readonly DropdownOption[] }) {
  const groups = new Map<string | undefined, DropdownOption[]>();
  for (const option of options) {
    const group = groups.get(option.group);
    if (group) group.push(option);
    else groups.set(option.group, [option]);
  }
  return Array.from(groups, ([group, items]) => {
    const choices = items.map((option) => (
      <Select.Item
        key={option.value}
        value={option.value}
        label={option.label}
        disabled={option.disabled}
        className="dropdown-option"
      >
        <Select.ItemText>{option.label}</Select.ItemText>
        <Select.ItemIndicator className="dropdown-check">
          <Check size={16} aria-hidden />
        </Select.ItemIndicator>
      </Select.Item>
    ));
    return group === undefined ? (
      choices
    ) : (
      <Select.Group key={group}>
        <Select.GroupLabel className="dropdown-group-label">
          {group}
        </Select.GroupLabel>
        {choices}
      </Select.Group>
    );
  });
}

function ChoiceDropdown({
  value,
  onValueChange,
  options,
  disabled,
  placeholder,
  className = "",
  triggerContent,
  ref,
  focusAfterSelect,
  editable: _editable,
  ...controlProps
}: ChoiceProps) {
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const closeReason = useRef("");
  useImperativeHandle(ref, () => button!, [button]);
  return (
    <Select.Root<string>
      value={value}
      items={options}
      disabled={disabled}
      modal={false}
      onOpenChange={(open, details) => {
        closeReason.current = open ? "" : details.reason;
        handleOpenChange(open, details);
      }}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
    >
      <Select.Trigger
        {...controlProps}
        ref={setButton}
        type="button"
        className={`dropdown-trigger ${className}`}
      >
        <Select.Value className="dropdown-value" placeholder={placeholder}>
          {triggerContent}
        </Select.Value>
        <ChevronDown className="dropdown-chevron" size={16} aria-hidden />
      </Select.Trigger>
      <Select.Portal container={button?.closest("dialog") ?? undefined}>
        <Select.Positioner {...positioner} alignItemWithTrigger={false}>
          <Select.Popup
            finalFocus={
              focusAfterSelect &&
              (() => {
                if (closeReason.current === "item-press")
                  return focusAfterSelect() ?? true;
                return closeReason.current === "escape-key";
              })
            }
          >
            <Select.List
              className="dropdown-listbox"
            >
              <ChoiceList options={options} />
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

function EditableDropdown({
  value,
  onValueChange,
  options,
  disabled,
  className = "",
  editable: _editable,
  ...inputProps
}: EditableProps) {
  const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null);
  return (
    <Autocomplete.Root
      items={options}
      value={value}
      onValueChange={onValueChange}
      onOpenChange={handleOpenChange}
      itemToStringValue={(option) => option.value}
      disabled={disabled}
      openOnInputClick
    >
      <span
        ref={setAnchor}
        className={`dropdown-trigger ${className}`}
        data-disabled={disabled || undefined}
      >
        <Autocomplete.Input
          {...inputProps}
          className="dropdown-input"
          autoComplete="off"
        />
        <Autocomplete.Trigger
          type="button"
          tabIndex={-1}
          className="dropdown-toggle"
          aria-label="Show suggestions"
        >
          <ChevronDown className="dropdown-chevron" size={16} aria-hidden />
        </Autocomplete.Trigger>
      </span>
      <Autocomplete.Portal container={anchor?.closest("dialog") ?? undefined}>
        <Autocomplete.Positioner {...positioner} anchor={anchor}>
          <Autocomplete.Popup
            className="dropdown-listbox"
          >
            <Autocomplete.Empty className="dropdown-empty">
              No matching suggestions
            </Autocomplete.Empty>
            <Autocomplete.List>
              {(option: DropdownOption) => (
                <Autocomplete.Item
                  key={option.value}
                  value={option}
                  disabled={option.disabled}
                  className="dropdown-option"
                >
                  {option.label}
                  {option.value === value && (
                    <Check className="dropdown-check" size={16} aria-hidden />
                  )}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}

export function Dropdown(props: ChoiceProps | EditableProps) {
  return props.editable ? (
    <EditableDropdown {...props} />
  ) : (
    <ChoiceDropdown {...props} />
  );
}
