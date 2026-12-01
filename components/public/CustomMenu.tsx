"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MenuItem, Site } from "@/lib/types";
import {
  ContentLink,
  DirectoryLink,
  type LocalNavigation,
} from "./DirectoryLinks";
import {
  resolveMenuLink,
  type DirectoryTarget,
  type EntrySummary,
} from "./paths";
import { ThemeIcon } from "./ThemeIcon";
import { categoryMenuItems } from "./category-menu";

interface NavProps {
  site: Site;
  entries: EntrySummary[];
  navigate?: LocalNavigation;
  icons?: boolean;
  target?: DirectoryTarget;
  onDirection?: () => void;
  rtl?: boolean;
  drawer?: boolean;
}
export function MenuAnchor({
  site,
  item,
  entries,
  navigate,
  icons,
  target,
  onDirection,
  rtl,
}: NavProps & { item: MenuItem }) {
  const link = resolveMenuLink(site, item, entries);
  const fallback =
    link.target?.section === "blog"
      ? "blog"
      : link.target?.section === "games"
        ? "gamepad"
        : item.url === "/"
          ? "house"
          : "link";
  const content = (
    <>
      {(item.icon || icons) && <ThemeIcon name={item.icon || fallback} />}
      <span>{item.url === "?reader=toggle" && rtl ? "LTR" : item.label}</span>
    </>
  );
  if (item.url === "?reader=toggle")
    return (
      <button
        type="button"
        onClick={onDirection}
        aria-label="Toggle reading direction"
        aria-pressed={!!rtl}
      >
        {content}
      </button>
    );
  if (link.entry)
    return (
      <ContentLink site={site} entry={link.entry} navigate={navigate}>
        {content}
      </ContentLink>
    );
  if (link.target)
    return (
      <DirectoryLink
        site={site}
        target={link.target}
        navigate={navigate}
        current={
          !!target &&
          link.target.section === target.section &&
          link.target.category === target.category &&
          link.target.tag === target.tag &&
          link.target.developer === target.developer &&
          link.target.q === target.q
        }
      >
        {content}
      </DirectoryLink>
    );
  return (
    <a
      href={link.href}
      target={item.url.startsWith("https:") ? "_blank" : undefined}
      rel={item.url.startsWith("https:") ? "noopener noreferrer" : undefined}
    >
      {content}
    </a>
  );
}

function Branch({
  item,
  items,
  depth,
  ...props
}: NavProps & { item: MenuItem; items: MenuItem[]; depth: number }) {
  const [open, setOpen] = useState(false),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || props.drawer) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open, props.drawer]);
  useLayoutEffect(() => {
    const branch = ref.current;
    const panel = branch?.querySelector<HTMLElement>(":scope > .ap-menu-panel");
    const frame = branch?.closest(".ap-site");
    if (!open || props.drawer || !branch || !panel || !frame || !branch.closest(".ap-main-nav")) return;
    const fit = () => {
      const anchor = branch.getBoundingClientRect();
      const bounds = frame.getBoundingClientRect();
      const box = panel.getBoundingClientRect();
      const left = (depth ? anchor.left : anchor.right) - bounds.left;
      const right = bounds.right - (depth ? anchor.right : anchor.left);
      const rtl = getComputedStyle(branch).direction === "rtl";
      const forward = rtl ? left : right;
      panel.toggleAttribute("data-flip-inline", box.width > forward && (rtl ? right : left) > forward);
      if (depth === 0) {
        const scale = box.width / panel.offsetWidth || 1;
        const room = Math.max(1, (window.innerHeight - anchor.bottom - 6) / scale);
        panel.style.setProperty("--ap-menu-room", room + "px");
        panel.toggleAttribute("data-scroll", panel.scrollHeight > room + 1);
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    observer.observe(panel);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [open, depth, props.drawer, props.rtl]);
  function key(e: React.KeyboardEvent) {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
      ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
    }
  }
  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    if (
      !props.drawer &&
      event.detail > 0 &&
      window.matchMedia("(hover:hover)").matches
    )
      setOpen(true);
    else setOpen((value) => !value);
  }
  const arrow = (
    <ThemeIcon
      name={depth === 0 || props.drawer ? "caret-down" : "caret-right"}
    />
  );
  return (
    <div
      className={`ap-menu-branch${open ? " is-open" : ""} ${depth ? "is-submenu" : ""}`}
      ref={ref}
      onPointerEnter={(e) => {
        if (!props.drawer && e.pointerType === "mouse") setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (!props.drawer && e.pointerType === "mouse") setOpen(false);
      }}
      onKeyDown={key}
      onBlur={(e) => {
        if (!props.drawer && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <div className="ap-branch-trigger">
        {item.url === "#" ? (
          <button type="button" aria-expanded={open} onClick={toggle}>
            {item.icon && <ThemeIcon name={item.icon} />}
            <span>{item.label}</span>
            {arrow}
          </button>
        ) : (
          <>
            <MenuAnchor {...props} item={item} />
            <button
              className="ap-child-trigger"
              type="button"
              aria-label={`Show ${item.label} submenu`}
              aria-expanded={open}
              onClick={toggle}
            >
              {arrow}
            </button>
          </>
        )}
      </div>
      {open && (
        <div className="ap-menu-panel">
          {items
            .filter((e) => e.parentId === item.id)
            .map((child) =>
              items.some((n) => n.parentId === child.id) && depth < 2 ? (
                <Branch
                  key={child.id}
                  item={child}
                  items={items}
                  depth={depth + 1}
                  {...props}
                />
              ) : (
                <MenuAnchor key={child.id} {...props} item={child} />
              ),
            )}
        </div>
      )}
    </div>
  );
}

export function CustomMenu({
  items: configured,
  collapseHeader = false,
  ...props
}: NavProps & { items: MenuItem[]; collapseHeader?: boolean }) {
  const items = categoryMenuItems(props.site, props.entries, configured);
  const roots = items.filter((i) => !i.parentId),
    shown = collapseHeader && roots.length > 8 ? roots.slice(0, 7) : roots;
  const extra = roots.slice(shown.length),
    more: MenuItem = { id: "__nav-more-root__", label: "More", url: "#" };
  return (
    <>
      {shown.map((item) =>
        items.some((child) => child.parentId === item.id) ? (
          <Branch
            key={item.id}
            {...props}
            item={item}
            items={items}
            depth={0}
          />
        ) : (
          <MenuAnchor {...props} item={item} key={item.id} />
        ),
      )}
      {extra.length > 0 && (
        <Branch
          {...props}
          item={more}
          items={[
            ...extra.map((i) => ({ ...i, parentId: more.id })),
            ...items.filter((i) => i.parentId),
          ]}
          depth={0}
        />
      )}
    </>
  );
}
