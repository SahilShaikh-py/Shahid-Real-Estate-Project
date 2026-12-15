"use client";
import { initials, stageClass } from "@/lib/model";
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  Globe2,
  Inbox,
  Layers3,
  MessageCircle,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function Avatar({
  name,
  color = "sage",
  size = 34,
  photo = false,
}: {
  name: string;
  color?: string;
  size?: number;
  photo?: boolean;
}) {
  return photo ? (
    <img
      className="avatar photo-avatar"
      src="/images/alex.jpg"
      alt={name}
      width={size}
      height={size}
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`avatar ${color}`}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.32) }}
    >
      {initials(name)}
    </span>
  );
}
export function SourceIcon({
  source,
  size = 18,
}: {
  source: string;
  size?: number;
}) {
  if (source === "Meta Ads")
    return (
      <svg
        width={size + 1}
        height={size}
        viewBox="0 0 26 20"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M13.1 11.2C10.2 6.2 8.8 3.5 6.7 3.5 3.7 3.5 1.5 8.5 1.5 12.6c0 2.8 1.2 4.1 3.2 4.1 2.7 0 4.7-4.1 7.9-9.5 1.8-2.9 3-4.2 5-4.2 3.5 0 6.8 5.7 6.8 10 0 2.4-1.2 3.8-3.1 3.8-2.5 0-4.3-3.6-8.2-9.3"
          stroke="#1877f2"
          strokeWidth="2.7"
          strokeLinecap="round"
        />
      </svg>
    );
  if (source === "Google Ads")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path d="m9.2 3.8 6.2 3.6-8.5 14.2-6.1-3.5z" fill="#fbbc04" />
        <path
          d="M9.1 7.3a3.55 3.55 0 0 1 6.15-3.55l7.7 13.35a3.55 3.55 0 0 1-6.15 3.55z"
          fill="#4285f4"
        />
        <circle cx="4.1" cy="18.7" r="3.55" fill="#34a853" />
      </svg>
    );
  if (source === "Website")
    return <Globe2 size={size} color="#9980cf" strokeWidth={1.8} />;
  if (source === "RERA Maharashtra") return <Building2 size={size} color="#a789bd" strokeWidth={1.8}/>;
  if (source === "Property portal")
    return <Building2 size={size} color="#bd8d38" strokeWidth={1.8} />;
  if (source === "WhatsApp")
    return <MessageCircle size={size} color="#15936b" />;
  return <Layers3 size={size} color="#87a0b3" />;
}
export function Source({ source }: { source: string }) {
  return (
    <span className="source">
      <SourceIcon source={source} size={16} />
      {source}
    </span>
  );
}
export function Stage({ stage }: { stage: string }) {
  return (
    <span className={`stage ${stageClass(stage)}`}>
      <i />
      {stage}
    </span>
  );
}
export function Empty({
  icon: Icon = Inbox,
  title,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span>
        <Icon size={25} />
      </span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}
export function Select({
  value,
  onChange,
  values,
  label,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  values: readonly string[];
  label: string;
  className?: string;
}) {
  return (
    <label className={`select-wrap ${className}`}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <ChevronDown size={13} />
    </label>
  );
}
export function PanelHead({
  title,
  subtitle,
  action,
  onAction,
}: {
  title: string;
  subtitle?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="panel-head">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && (
        <button className="text-action" onClick={onAction}>
          {action}
          <ArrowUpRight size={14} />
        </button>
      )}
    </div>
  );
}
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
  className = "",
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const root = ref.current;
    const timer = setTimeout(() => {
      const input = root?.querySelector<HTMLElement>(
        "[autofocus],input:not([type=checkbox]),textarea,select",
      );
      (input || root)?.focus();
    }, 40);
    const key = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== root) return;
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        closeRef.current();
      }
      if (e.key === "Tab" && root) {
        const els = Array.from(
          root.querySelectorAll<HTMLElement>(
            'button:not(:disabled),[href],input,textarea,select,[tabindex="0"]',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (!els.length) return;
        if (e.shiftKey && document.activeElement === els[0]) {
          e.preventDefault();
          els[els.length - 1].focus();
        } else if (
          !e.shiftKey &&
          document.activeElement === els[els.length - 1]
        ) {
          e.preventDefault();
          els[0].focus();
        }
      }
    };
    document.addEventListener("keydown", key, true);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = old;
      document.removeEventListener("keydown", key, true);
      before?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        tabIndex={-1}
        ref={ref}
        className={`modal ${wide ? "wide" : ""} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
      >
        <div className="modal-heading">
          <div>
            <h2 id={id}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
export const downloadCSV = (filename: string, rows: string[][]) => {
  const csv = rows
    .map((r) =>
      r
        .map(
          (c) =>
            '"' +
            (/^[=+\-@\t\r]/.test(c) ? "'" : "") +
            c.replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
