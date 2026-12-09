import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function BaseIcon({ size = 18, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconDashboard = (p: IconProps) => (
  <BaseIcon {...p}>
    <rect x="3" y="3" width="7" height="9" rx="2" />
    <rect x="14" y="3" width="7" height="5" rx="2" />
    <rect x="14" y="12" width="7" height="9" rx="2" />
    <rect x="3" y="16" width="7" height="5" rx="2" />
  </BaseIcon>
);

export const IconSpark = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z" />
  </BaseIcon>
);

export const IconRadar = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4" />
    <path d="M12 12l6-6" />
  </BaseIcon>
);

export const IconPipeline = (p: IconProps) => (
  <BaseIcon {...p}>
    <rect x="3" y="4" width="5" height="16" rx="1.5" />
    <rect x="10" y="4" width="5" height="11" rx="1.5" />
    <rect x="17" y="4" width="4" height="14" rx="1.5" />
  </BaseIcon>
);

export const IconUsers = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M3 19c0-3 2.7-5 6-5s6 2 6 5" />
    <circle cx="17" cy="9" r="2.5" />
    <path d="M17 14c2.2 0 4 1.4 4 4" />
  </BaseIcon>
);

export const IconShield = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
    <path d="M9.5 12l2 2 3.5-4" />
  </BaseIcon>
);

export const IconMessage = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H8l-4 4V6a1 1 0 0 1 1-1z" />
  </BaseIcon>
);

export const IconCoins = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="10" cy="10" r="6" />
    <path d="M14.5 14.5A6 6 0 1 0 19 9" />
  </BaseIcon>
);

export const IconCube = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
    <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
  </BaseIcon>
);

export const IconClock = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </BaseIcon>
);

export const IconTarget = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
  </BaseIcon>
);

export const IconDocument = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M6 3h8l4 4v14H6V3z" />
    <path d="M14 3v4h4M9 12h6M9 16h4" />
  </BaseIcon>
);

export const IconSearch = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </BaseIcon>
);

export const IconSun = (p: IconProps) => (
  <BaseIcon {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </BaseIcon>
);

export const IconMoon = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
  </BaseIcon>
);

export const IconMenu = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </BaseIcon>
);

export const IconChevronLeft = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M15 18l-6-6 6-6" />
  </BaseIcon>
);

export const IconChevronRight = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M9 18l6-6-6-6" />
  </BaseIcon>
);

export const IconRefresh = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
  </BaseIcon>
);

export const IconAlert = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M12 3L2 20h20L12 3z" />
    <path d="M12 9v4M12 17h.01" />
  </BaseIcon>
);

export const IconInbox = (p: IconProps) => (
  <BaseIcon {...p}>
    <path d="M4 4h16l2 10H2L4 4z" />
    <path d="M2 14v5h20v-5M9 14l1.5 2h3L15 14" />
  </BaseIcon>
);
