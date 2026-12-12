const baseProps = (className = "w-5 h-5") => ({
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.85,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className,
  "aria-hidden": true,
});

export const HomeIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5" />
  </svg>
);

export const BookOpenIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H10a2 2 0 0 1 2 2v15a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 0 2 20.5z" />
    <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H14a2 2 0 0 0-2 2v15a2 2 0 0 1 2-2h5.5a2.5 2.5 0 0 1 2.5 2.5z" />
  </svg>
);

export const ClipboardCheckIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <rect x="4" y="4" width="16" height="17" rx="2" />
    <path d="M9 2h6v4H9z" />
    <path d="m9 13 2 2 4-4" />
  </svg>
);

export const TrophyIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M6 4h12v4a6 6 0 0 1-12 0V4Z" />
    <path d="M6 6H3v2a3 3 0 0 0 3 3" />
    <path d="M18 6h3v2a3 3 0 0 1-3 3" />
    <path d="M12 14v5" />
    <path d="M8 21h8" />
  </svg>
);

export const ChartBarIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M4 20h16" />
    <rect x="6" y="11" width="3" height="9" rx="1" />
    <rect x="11" y="7" width="3" height="13" rx="1" />
    <rect x="16" y="4" width="3" height="16" rx="1" />
  </svg>
);

export const ShieldCheckIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M12 2.5 4.5 5.5v6c0 4.6 3.2 8.7 7.5 10 4.3-1.3 7.5-5.4 7.5-10v-6L12 2.5Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const ClockIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const FlameIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M12 3c.5 3.5-2.5 5-2.5 8a3.5 3.5 0 0 0 7 0c0-2-1-3.5-1.5-4.5 2.5 1.5 4 4 4 7a7 7 0 1 1-14 0c0-4 3-7 7-10.5Z" />
  </svg>
);

export const CheckCircleIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12.2 2.3 2.3 4.7-4.8" />
  </svg>
);

export const CheckIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const XCircleIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="m15 9-6 6M9 9l6 6" />
  </svg>
);

export const AlertTriangleIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M10.3 3.9 2.5 17.5A2 2 0 0 0 4.2 20.5h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </svg>
);

export const CameraIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
    <circle cx="12" cy="12.5" r="3.2" />
  </svg>
);

export const ImageIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="m21 15-5-5-9 9" />
  </svg>
);

export const CropIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M6 2v14a2 2 0 0 0 2 2h14" />
    <path d="M18 22V8a2 2 0 0 0-2-2H2" />
  </svg>
);

export const EyeIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M2.2 12s3.5-6.5 9.8-6.5S21.8 12 21.8 12s-3.5 6.5-9.8 6.5S2.2 12 2.2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const EyeOffIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M10.6 5.7A9.6 9.6 0 0 1 12 5.5c6.3 0 9.8 6.5 9.8 6.5a17 17 0 0 1-3.3 4.2" />
    <path d="M14.1 14.1a3 3 0 0 1-4.2-4.2" />
    <path d="M6.4 6.5A16.5 16.5 0 0 0 2.2 12s3.5 6.5 9.8 6.5c1.6 0 3.1-.4 4.4-1" />
    <path d="m3 3 18 18" />
  </svg>
);

export const DownloadIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M12 4v11" />
    <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
    <path d="M4 19h16" />
  </svg>
);

export const PlusIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const SearchIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const FilterIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M3 5h18l-7 8v6l-4-2v-4L3 5Z" />
  </svg>
);

export const LogOutIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="m16 17 5-5-5-5" />
    <path d="M21 12H9" />
  </svg>
);

export const UserIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20a8 8 0 0 1 16 0" />
  </svg>
);

export const MenuIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const CloseIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

export const SparklesIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="m12 3 1.6 4.8L18.5 9.5l-4.9 1.7L12 16l-1.6-4.8-4.9-1.7 4.9-1.7L12 3Z" />
    <path d="M19 15.5 19.8 18 22 18.8 19.8 19.6 19 22l-.8-2.4-2.2-.8 2.2-.8.8-2.5Z" />
  </svg>
);

export const PlayIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <polygon points="6,4 20,12 6,20" />
  </svg>
);

export const ChevronLeftIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);

export const ChevronRightIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="m9 18 6-6-6-6" />
  </svg>
);

export const ChevronDownIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const ArrowRightIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </svg>
);

export const LayersIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <polygon points="12,3 2,8 12,13 22,8" />
    <path d="m2 13 10 5 10-5" />
    <path d="m2 18 10 5 10-5" />
  </svg>
);

export const FlagIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M5 21V4" />
    <path d="M5 4h11l-1.8 4L16 12H5" />
  </svg>
);

export const TrashIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14" />
  </svg>
);

export const LockIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

export const UnlockIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 7.6-1.6" />
  </svg>
);

export const EditIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

export const UsersIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

export const SlidersIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M4 6h16M4 12h16M4 18h16" />
    <circle cx="8" cy="6" r="2" fill="currentColor" />
    <circle cx="16" cy="12" r="2" fill="currentColor" />
    <circle cx="11" cy="18" r="2" fill="currentColor" />
  </svg>
);

export const InfoIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </svg>
);

export const SunIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);

export const MoonIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
  </svg>
);

export const MonitorIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <path d="M8 21h8M12 17v4" />
  </svg>
);

export const WifiOffIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M2 2l20 20" />
    <path d="M8.5 16.5a5 5 0 0 1 7 0" />
    <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39" />
    <path d="M10.71 5.05A16 16 0 0 1 22.58 9" />
    <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
    <path d="M12 20h.01" />
  </svg>
);

export const RefreshIcon = ({ className }) => (
  <svg {...baseProps(className)}>
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <path d="M21 3v6h-6" />
  </svg>
);
