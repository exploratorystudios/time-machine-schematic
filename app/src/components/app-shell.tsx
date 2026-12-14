import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { type ReactNode, useMemo, useState } from "react";
import { appConfig } from "@/app.config";
import { AppIcon } from "@/components/app-icon";
import { AppearanceButton } from "@/components/appearance-picker";
import { BackendBadge } from "@/components/backend-badge";
import {
  Activity,
  Archive,
  Brain,
  Eye,
  EyeOff,
  FileSearch,
  FileText,
  Gauge,
  ImageIcon,
  LayoutDashboard,
  Lightbulb,
  type LucideIcon,
  MessageSquare,
  NotebookPen,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Settings,
  Shapes,
  Sparkle,
  Sparkles,
  Wrench,
} from "@/components/icons";
import { GlobalShortcuts } from "@/components/shortcuts";
import { IconButton } from "@/components/ui/icon-button";
import { InspectorHost, useInspector } from "@/components/ui/inspector";
import { PageHeader } from "@/components/ui/page-header";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarItem,
  SidebarLabel,
} from "@/components/ui/sidebar";
import { WindowControls } from "@/components/window-controls";
import { shortcutKeys } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { useSettings } from "@/stores/settings";

export type NavItem = { to: string; label: string; icon: LucideIcon };

// Leo's order: Overview, Temporal research, Chat, then the Plot workspace, then the rest.
export const NAV: NavItem[] = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/machine", label: "The Machine", icon: Sparkle },
  { to: "/machine/ledger", label: "Clock ledger", icon: Activity },
  { to: "/investigations", label: "Investigations", icon: Lightbulb },
  { to: "/research", label: "Rules & theory", icon: Brain },
  { to: "/plot", label: "Plot workspace", icon: Gauge },
  { to: "/history", label: "Design history", icon: RotateCcw },
  { to: "/chat", label: "Chat", icon: MessageSquare },
  { to: "/gallery", label: "Gallery", icon: ImageIcon },
  { to: "/research/originals", label: "Original pages", icon: FileText },
  { to: "/research/archive", label: "Research archive", icon: Archive },
  { to: "/papers", label: "Papers", icon: FileSearch },
  { to: "/notes", label: "Notes", icon: NotebookPen },
  { to: "/settings", label: "Settings", icon: Settings },
  // Dev tools, left out of release builds (see routes/ui.tsx, prototype.tsx and plot-lab.tsx).
  ...(import.meta.env.DEV
    ? [
        { to: "/ui", label: "Components", icon: Shapes },
        { to: "/prototype", label: "Prototype", icon: Sparkles },
        { to: "/plot-lab", label: "Engine demo", icon: Wrench },
      ]
    : []),
];

/** Whether a sidebar entry is the current page. Papers also covers the LaTeX editor. */
export function navActive(to: string, pathname: string): boolean {
  if (to === "/") return pathname === "/";
  if (to === "/papers" && pathname.startsWith("/latex")) return true;
  if (to === "/machine" && pathname.startsWith("/machine/ledger")) return false;
  // "Temporal research" is the topic map and its topics, not the two pages that have their own entry.
  if (to === "/research")
    return (
      (pathname === "/research" || pathname.startsWith("/research/")) &&
      !pathname.startsWith("/research/originals") &&
      !pathname.startsWith("/research/archive")
    );
  return pathname === to || pathname.startsWith(`${to}/`);
}

/**
 * The entries the sidebar lists: hidden ones only while "show hidden" is on, except the page you
 * are on, which always stays listed.
 */
export function visibleNav(
  nav: NavItem[],
  hidden: string[],
  showHidden: boolean,
  pathname: string,
): NavItem[] {
  return nav.filter((n) => showHidden || !hidden.includes(n.to) || navActive(n.to, pathname));
}

const chrome = typeof document !== "undefined" ? document.documentElement.dataset.titlebar : undefined;

export function AppShell() {
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const toggleSidebar = useSettings((s) => s.toggleSidebar);
  const inspectorOpen = useSettings((s) => s.inspectorOpen);
  const toggleInspector = useSettings((s) => s.toggleInspector);
  const hasInspector = useInspector((s) => s.count > 0);
  // The Plot workspace's inspector holds formulas and a symbol key, so it gets more room.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const plotPage = pathname === "/plot";
  const hiddenNav = useSettings((s) => s.hiddenNav);
  const toggleNavHidden = useSettings((s) => s.toggleNavHidden);
  const [showHidden, setShowHidden] = useState(false);
  const shown = visibleNav(NAV, hiddenNav, showHidden, pathname);
  // ⌘1-5 go to the first five entries the sidebar shows.
  const routes = useMemo(() => NAV.filter((n) => !hiddenNav.includes(n.to)).map((n) => n.to), [hiddenNav]);

  return (
    <div className="relative flex h-full">
      {/* The title bar band: drag the window from anywhere along the top. */}
      <div
        data-tauri-drag-region
        className="absolute inset-x-0 top-0 z-sticky flex h-(--titlebar-h) justify-end"
      >
        {/* The Plot workspace has both panel toggles in its own toolbar, below this band. */}
        {hasInspector && !plotPage && (
          <IconButton
            size="sm"
            className="my-auto mr-2"
            label={inspectorOpen ? "Hide inspector" : "Show inspector"}
            shortcut={shortcutKeys("toggle-inspector")}
            icon={<PanelRight />}
            onClick={toggleInspector}
          />
        )}
        {chrome === "custom" && <WindowControls />}
      </div>
      <GlobalShortcuts routes={routes} />
      <Sidebar collapsed={collapsed}>
        <SidebarHeader>
          <AppIcon className="size-7 shrink-0" />
          <SidebarLabel className="text-sm font-semibold">{appConfig.name}</SidebarLabel>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            {shown.map(({ to, label, icon: Icon }) => {
              const off = hiddenNav.includes(to);
              return (
                <div key={to} className="group/nav relative">
                  <SidebarItem
                    render={<Link to={to} activeOptions={{ exact: true }} />}
                    active={navActive(to, pathname)}
                    icon={<Icon />}
                    label={label}
                    className={cn(off && "opacity-50", !collapsed && "pr-9")}
                  />
                  <button
                    type="button"
                    aria-label={off ? `Show ${label}` : `Hide ${label}`}
                    title={off ? `Show ${label} in the sidebar` : `Hide ${label} from the sidebar`}
                    aria-pressed={off}
                    onClick={() => toggleNavHidden(to)}
                    className={cn(
                      "absolute grid place-items-center rounded-md text-ink-muted outline-none hover:bg-ink/10 hover:text-ink focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent [&_svg]:size-3.5",
                      collapsed
                        ? "-top-0.5 right-0.5 size-4 bg-surface-raised shadow-sm [&_svg]:size-3"
                        : "top-1/2 right-1.5 size-6 -translate-y-1/2",
                      // Always there in "show hidden"; otherwise only under the pointer or focus.
                      showHidden ? "opacity-100" : "opacity-0 group-hover/nav:opacity-100",
                    )}
                  >
                    {off ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              );
            })}
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <BackendBadge compact={collapsed} />
          <AppearanceButton className={collapsed ? "size-8" : "ml-auto size-8"} />
          <IconButton
            className="size-8"
            label={showHidden ? "Done hiding pages" : "Show hidden pages"}
            aria-pressed={showHidden}
            data-active={showHidden || undefined}
            icon={showHidden ? <Eye /> : <EyeOff />}
            onClick={() => setShowHidden((v) => !v)}
          />
          <IconButton
            className="size-8"
            label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            shortcut={shortcutKeys("toggle-sidebar")}
            icon={<PanelLeft />}
            onClick={toggleSidebar}
          />
        </SidebarFooter>
      </Sidebar>
      <div className="flex min-w-0 flex-1 flex-col pt-(--titlebar-h)">
        <main className={cn("min-h-0 min-w-0 flex-1", plotPage ? "overflow-hidden" : "overflow-y-auto")}>
          <Outlet />
        </main>
      </div>
      <InspectorHost className={plotPage ? "w-[22rem]" : undefined} />
    </div>
  );
}

export function Page({
  title,
  description,
  actions,
  wide,
  children,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Use the full window width (plot pages). */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("mx-auto flex flex-col gap-6 px-8 py-8", wide ? "max-w-none" : "max-w-5xl")}>
      <PageHeader title={title} description={description} actions={actions} />
      {children}
    </div>
  );
}
