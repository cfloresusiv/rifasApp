// Piezas de interfaz del módulo de vales, con lenguaje visual tipo Apple:
// fondo gris claro, tarjetas blancas redondeadas, tipografía del sistema, un solo color de acento.
import { Check, ChevronLeft, Copy, Loader2 } from "lucide-react";
import { useCallback, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function Screen({ children, className, footer = true }: { children: ReactNode; className?: string; footer?: boolean }) {
  return (
    <div className={cx("vales flex min-h-screen flex-col bg-[#f5f5f7] text-[#1d1d1f] antialiased", className)}>
      <div className="flex-1">{children}</div>
      {footer && <UsivFooter />}
    </div>
  );
}

/** Firma de USIV, sobria, al pie de todas las pantallas del módulo. */
export function UsivFooter({ dark = false, className }: { dark?: boolean; className?: string }) {
  return (
    <footer className={cx("py-6 text-center print:hidden", className)}>
      <a
        href="https://usiv.cl"
        target="_blank"
        rel="noopener"
        className={cx(
          "inline-flex items-center gap-1.5 text-[12px] transition",
          dark ? "text-white/55 hover:text-white/80" : "text-[#86868b] hover:text-[#1d1d1f]",
        )}
      >
        Desarrollado por
        <span className={cx("font-semibold tracking-[0.18em]", dark ? "text-white/80" : "text-[#1d1d1f]")}>USIV</span>
      </a>
    </footer>
  );
}

export function NavBar({ back, title, right }: { back?: string; title?: string; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-black/5 bg-[#f5f5f7]/80 backdrop-blur-xl backdrop-saturate-150 print:hidden">
      <div className="mx-auto flex h-12 max-w-3xl items-center gap-2 px-4">
        {back ? (
          <Link to={back} className="-ml-2 flex items-center text-[17px] text-[#0071e3] active:opacity-50">
            <ChevronLeft className="h-6 w-6" strokeWidth={2.2} />
            <span>Atrás</span>
          </Link>
        ) : (
          <Link to="/vales" className="text-[15px] font-semibold tracking-tight">
            Canjea <span className="font-normal text-[#6e6e73]">USIV</span>
          </Link>
        )}
        {title && <div className="absolute left-1/2 -translate-x-1/2 text-[17px] font-semibold">{title}</div>}
        <div className="ml-auto flex items-center gap-2">{right}</div>
      </div>
    </header>
  );
}

export function LargeTitle({ eyebrow, title, subtitle }: { eyebrow?: string; title: string; subtitle?: ReactNode }) {
  return (
    <div className="mb-6">
      {eyebrow && <div className="text-[13px] font-semibold uppercase tracking-wide text-[#6e6e73]">{eyebrow}</div>}
      <h1 className="text-balance text-[34px] font-bold leading-[1.1] tracking-tight">{title}</h1>
      {subtitle && <p className="mt-2 text-pretty text-[17px] leading-snug text-[#6e6e73]">{subtitle}</p>}
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-[22px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]", className)}>{children}</section>;
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="mb-2 ml-4 mt-7 text-[13px] uppercase tracking-wide text-[#6e6e73]">{children}</div>;
}

type Variant = "primary" | "secondary" | "plain" | "danger" | "success" | "onColor";

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean }) {
  const styles: Record<Variant, string> = {
    primary: "bg-[#0071e3] text-white hover:bg-[#0077ed]",
    secondary: "bg-[#e8e8ed] text-[#1d1d1f] hover:bg-[#dedee3]",
    plain: "bg-transparent text-[#0071e3] hover:bg-[#0071e3]/5",
    danger: "bg-[#ff3b30]/10 text-[#d70015] hover:bg-[#ff3b30]/15",
    success: "bg-[#34c759] text-white",
    onColor: "bg-white/95 hover:bg-white",
  };
  const sizes = { sm: "h-8 px-3.5 text-[14px]", md: "h-11 px-5 text-[17px]", lg: "h-[52px] px-6 text-[17px]" };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-full font-medium transition active:scale-[0.98] disabled:opacity-40",
        styles[variant],
        sizes[size],
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-[10px] bg-[#767680]/[0.12] p-[2px]" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "flex-1 rounded-[8px] px-3 py-1.5 text-[14px] font-medium transition",
            value === o.value ? "bg-white shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)]" : "text-[#1d1d1f]/80",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Ring({ value, total, size = 76, stroke = 8, color = "#34c759", children }: {
  value: number;
  total: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={0.15} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: "stroke-dashoffset 600ms cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function Pill({ tone = "gray", children }: { tone?: "gray" | "green" | "red" | "orange" | "blue"; children: ReactNode }) {
  const tones = {
    gray: "bg-[#e8e8ed] text-[#6e6e73]",
    green: "bg-[#34c759]/15 text-[#248a3d]",
    red: "bg-[#ff3b30]/12 text-[#d70015]",
    orange: "bg-[#ff9f0a]/15 text-[#c93400]",
    blue: "bg-[#0071e3]/10 text-[#0066cc]",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold", tones[tone])}>{children}</span>;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block px-4 py-3">
      <div className="text-[13px] text-[#6e6e73]">{label}</div>
      <div className="mt-0.5">{children}</div>
      {hint && <div className="mt-1 text-[12px] text-[#86868b]">{hint}</div>}
    </label>
  );
}

export const inputClass =
  "w-full bg-transparent text-[17px] text-[#1d1d1f] placeholder:text-[#c7c7cc] focus:outline-none";

export function Divider() {
  return <div className="ml-4 h-px bg-black/[0.08]" />;
}

export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = useCallback(async (text: string, id = text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(id);
    window.setTimeout(() => setCopied((c) => (c === id ? null : c)), 1600);
  }, []);
  return { copied, copy };
}

export function CopyButton({ text, label = "Copiar", id }: { text: string; label?: string; id?: string }) {
  const { copied, copy } = useCopy();
  const done = copied === (id ?? text);
  return (
    <Button variant="secondary" size="sm" onClick={() => copy(text, id ?? text)}>
      {done ? <Check className="h-4 w-4 text-[#34c759]" /> : <Copy className="h-4 w-4" />}
      {done ? "Copiado" : label}
    </Button>
  );
}

export function Spinner({ label = "Cargando…" }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-[#6e6e73]">
      <Loader2 className="h-6 w-6 animate-spin" />
      <div className="text-[15px]">{label}</div>
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 text-5xl">{icon}</div>
      <div className="text-[22px] font-semibold tracking-tight">{title}</div>
      {body && <div className="mt-2 text-[15px] leading-snug text-[#6e6e73]">{body}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export const timeOf = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "";

export const dateLabel = (d: string | null | undefined) => {
  if (!d) return "";
  const date = new Date(`${d}T12:00:00`);
  return Number.isNaN(date.getTime()) ? d : date.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
};

/** Abre WhatsApp con el mensaje listo; la persona elige el chat o el grupo. */
export function WhatsAppButton({ text, label = "Compartir por WhatsApp", size = "md", className }: { text: string; label?: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const sizes = { sm: "h-8 px-3.5 text-[14px]", md: "h-11 px-5 text-[17px]", lg: "h-[52px] px-6 text-[17px]" };
  return (
    <a
      href={`https://wa.me/?text=${encodeURIComponent(text)}`}
      target="_blank"
      rel="noreferrer"
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-full bg-[#25d366] font-medium text-white transition hover:bg-[#22c35e] active:scale-[0.98]",
        sizes[size],
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.2-.2-.2-.5-.4Z" />
      </svg>
      {label}
    </a>
  );
}

export function Stepper({ value, min = 1, max = 10, onChange, label }: { value: number; min?: number; max?: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center rounded-full bg-[#767680]/[0.12]" role="group" aria-label={label}>
      <button type="button" aria-label="Menos" className="px-3 py-2 text-[20px] leading-none disabled:opacity-30" disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <span className="w-6 text-center text-[17px] font-semibold tabular-nums">{value}</span>
      <button type="button" aria-label="Más" className="px-3 py-2 text-[20px] leading-none disabled:opacity-30" disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  );
}
