"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X, Gamepad2 } from "lucide-react";
export function StudioBrand() {
  return (
    <div className="studio-brand">
      <img src="/brand.svg" width="33" height="37" alt="" />
      <span>
        Arcade<span>Press</span>
      </span>
    </div>
  );
}
export function SiteIcon({ alt = false }: { alt?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={"site-icon" + (alt ? " alternate" : "")}
    >
      <Gamepad2 size={21} strokeWidth={2.1} />
    </span>
  );
}
export function StatusPill({ status }: { status: "published" | "draft" }) {
  return (
    <span className={"studio-status " + status}>
      <i />
      {status === "published" ? "Published" : "Draft"}
    </span>
  );
}
export function ScreenHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="screen-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function Dialog({
  title,
  children,
  onClose,
  wide = false,
  dismissible = true,
  describedBy,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  dismissible?: boolean;
  describedBy?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      aria-describedby={describedBy}
      className={"studio-dialog" + (wide ? " wide" : "")}
      onCancel={(event) => {
        if (event.currentTarget !== event.target) return;
        event.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) {
          const box = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < box.left ||
            e.clientX > box.right ||
            e.clientY < box.top ||
            e.clientY > box.bottom
          )
            onClose();
        }
      }}
    >
      <div className="dialog-header">
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          disabled={!dismissible}
          aria-label="Close dialog"
        >
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
