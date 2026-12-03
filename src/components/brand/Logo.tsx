type Variant = "light" | "dark" | "icon";

interface LogoProps {
  size?: number;
  /** Colour behind the mark, used to cut the gap around the line. Ignored for "dark" and "icon". */
  knockout?: string;
  variant?: Variant;
  /** Show "owó" next to the mark. */
  wordmark?: boolean;
}

const LINE = "M26 82 L50 60 L64 72 L100 34 M84 32 L102 32 L102 50";
const BRAND = "#0E6B45";

const COLOURS: Record<Variant, { ring: string; line: string; knockout?: string; text: string }> = {
  light: { ring: "#121714", line: BRAND, text: "#121714" },
  dark: { ring: "#FFFFFF", line: "#7EE0AC", knockout: "#121714", text: "#FFFFFF" },
  icon: { ring: "#FFFFFF", line: "#FFFFFF", knockout: BRAND, text: "#121714" },
};

export function LogoMark({ size = 32, knockout = "#F4F4EF", variant = "light" }: Omit<LogoProps, "wordmark">) {
  const c = COLOURS[variant];
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" focusable="false">
      {variant === "icon" && <rect width="120" height="120" rx="28" fill={BRAND} />}
      <circle cx="60" cy="60" r="38" fill="none" stroke={c.ring} strokeWidth="14" />
      <path d={LINE} fill="none" stroke={c.knockout ?? knockout} strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
      <path d={LINE} fill="none" stroke={c.line} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ wordmark = true, size = 32, ...props }: LogoProps) {
  if (!wordmark) return <LogoMark size={size} {...props} />;
  return (
    <span role="img" aria-label="owó" className="inline-flex items-center gap-2">
      <LogoMark size={size} {...props} />
      <span
        aria-hidden="true"
        className="font-display font-semibold tracking-tight"
        style={{ fontSize: size * 0.75, color: COLOURS[props.variant ?? "light"].text }}
      >
        owó
      </span>
    </span>
  );
}
