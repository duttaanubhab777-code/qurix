import {
  ChartBarIcon, PlusIcon, ClipboardCheckIcon, BookOpenIcon, LayersIcon, UserIcon, ShieldCheckIcon,
} from "../../components/ui/Icons.jsx";

export const ADMIN_MODULES = [
  {
    to: "/admin/overview",
    label: "Overview",
    shortLabel: "Overview",
    icon: ChartBarIcon,
    perm: "admin:overview",
  },
  {
    to: "/admin/studio",
    label: "Question Studio",
    shortLabel: "Studio",
    icon: PlusIcon,
    perm: "question:create",
  },
  {
    to: "/admin/curriculum",
    label: "Boards & Curriculum",
    shortLabel: "Curriculum",
    icon: BookOpenIcon,
    perm: "test:manage",
  },
  {
    to: "/admin/exams",
    label: "Exams & Blueprints",
    shortLabel: "Exams",
    icon: LayersIcon,
    perm: "test:manage",
  },
  {
    to: "/admin/fun-arenas",
    label: "Fun Arenas",
    shortLabel: "Arenas",
    icon: LayersIcon,
    perm: "test:manage",
  },
  {
    to: "/admin/passages",
    label: "Passages",
    shortLabel: "Passages",
    icon: BookOpenIcon,
    perm: "question:create",
  },
  {
    to: "/admin/users",
    label: "Users",
    shortLabel: "Users",
    icon: UserIcon,
    perm: "user:list",
  },
  {
    to: "/admin/audit",
    label: "Audit Log",
    shortLabel: "Audit",
    icon: ClipboardCheckIcon,
    anyOf: ["audit:view:own", "audit:view:all"],
  },
  {
    to: "/admin/settings",
    label: "Settings",
    shortLabel: "Settings",
    icon: ShieldCheckIcon,
    perm: "settings:manage",
  },
];
