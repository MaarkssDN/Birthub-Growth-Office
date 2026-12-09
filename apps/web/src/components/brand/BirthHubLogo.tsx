import type React from "react";

export function BirthHubEmblem({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width={size}
      height={size}
      role="img"
      aria-label="Emblema Birth Hub 360"
      className={className}
    >
      <defs>
        <linearGradient id="bh-emb-0" gradientUnits="userSpaceOnUse" x1="127" y1="46" x2="199" y2="87">
          <stop offset="0" stopColor="#00D4FF" />
          <stop offset="1" stopColor="#FF2D9B" />
        </linearGradient>
        <linearGradient id="bh-emb-1" gradientUnits="userSpaceOnUse" x1="198" y1="86" x2="198" y2="170">
          <stop offset="0" stopColor="#FF2D9B" />
          <stop offset="1" stopColor="#FFC107" />
        </linearGradient>
        <linearGradient id="bh-emb-2" gradientUnits="userSpaceOnUse" x1="199" y1="168" x2="127" y2="210">
          <stop offset="0" stopColor="#FFC107" />
          <stop offset="1" stopColor="#00D4FF" />
        </linearGradient>
      </defs>
      <circle
        cx="128"
        cy="128"
        r="116"
        fill="none"
        stroke="#FFC107"
        strokeWidth="10"
        opacity="0.65"
        strokeDasharray="2 10"
      />
      <g fill="none" strokeWidth="16" strokeLinecap="round">
        <path stroke="url(#bh-emb-0)" d="M127 46 A82 82 0 0 1 199 87" />
        <path stroke="url(#bh-emb-1)" d="M198 86 A82 82 0 0 1 198 170" />
        <path stroke="url(#bh-emb-2)" d="M199 168 A82 82 0 0 1 127 210" />
        <path stroke="#00D4FF" d="M127 210 A82 82 0 0 1 127 46" opacity="0.45" />
      </g>
      <circle cx="128" cy="128" r="70" fill="#0D0D0D" />
      <circle cx="128" cy="128" r="58" fill="none" stroke="#FFC107" strokeWidth="4" />
      <text
        x="128"
        y="150"
        textAnchor="middle"
        fontFamily="Sora, sans-serif"
        fontWeight="800"
        fontSize="68"
        fill="#F8F9FF"
      >
        B
      </text>
    </svg>
  );
}

export function BirthHubOfficialLogo({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={className}
      style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0 }}
    >
      <BirthHubEmblem size={32} />
      {!compact && (
        <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.1, minWidth: 0 }}>
          <span
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 800,
              fontSize: 14.5,
              letterSpacing: "-0.02em",
              color: "var(--ink)",
              whiteSpace: "nowrap",
            }}
          >
            Birthub <span style={{ color: "var(--cyan)" }}>Growth</span>{" "}
            <span style={{ color: "var(--iris)" }}>Office</span>
          </span>
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 10,
              letterSpacing: "0.06em",
              color: "var(--ink-2)",
              textTransform: "uppercase",
            }}
          >
            360° Operate
          </span>
        </div>
      )}
    </div>
  );
}

export function OrbitRing({
  children,
  size = 40,
}: {
  children: React.ReactNode;
  size?: number;
}) {
  return (
    <span className="orbit-ring" style={{ width: size, height: size }}>
      <span className="orbit-ring-inner">{children}</span>
    </span>
  );
}
