"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  Target,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/features/auth/auth-context";
import { useTheme } from "@/components/theme-provider";
import { canAccessNav, ROLE_LABELS, type NavSection } from "@/domain/permissions";
import { getInitials, formatDateTime } from "@/domain/formatters";
import type { Notification } from "@/domain/types";
import { notificationsRepo } from "@/data/repositories/notifications.repo";
import {
  runGlobalSearch,
  type GlobalSearchResult,
} from "@/features/search/global-search.service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AccessDeniedState,
  ErrorState,
  LoadingState,
} from "@/components/shared/page-state";
import { cn } from "@/lib/utils";

interface NavItem {
  section: NavSection;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { section: "dashboard", label: "Dashboard", href: "/", icon: LayoutDashboard },
  { section: "properties", label: "Properties", href: "/properties", icon: Building2 },
  { section: "customers", label: "Customers", href: "/customers", icon: Users },
  { section: "leads", label: "Leads", href: "/leads", icon: Target },
  { section: "agents", label: "Agents", href: "/agents", icon: UserCog },
  { section: "appointments", label: "Appointments", href: "/appointments", icon: Calendar },
  { section: "deals", label: "Deals", href: "/deals", icon: Briefcase },
  { section: "tasks", label: "Tasks", href: "/tasks", icon: CheckSquare },
  { section: "reports", label: "Reports", href: "/reports", icon: BarChart3 },
  { section: "users", label: "Users", href: "/users", icon: UserCog },
  { section: "settings", label: "Settings", href: "/settings", icon: Settings },
];

export function AppShell({
  section,
  title,
  subtitle,
  actions,
  children,
}: {
  section: NavSection;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, dbError, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GlobalSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    if (!user || searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void runGlobalSearch(user, searchQuery).then((res) => {
        if (active) {
          setSearchResults(res);
          setSearchOpen(true);
        }
      });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [user, searchQuery]);

  useEffect(() => {
    if (!isLoading && !user && !dbError) {
      router.replace("/login");
    }
  }, [isLoading, user, dbError, router]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    notificationsRepo
      .listByUser(user.id)
      .then((items) => {
        if (active) setNotifications(items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user, pathname]);

  const visibleNav = useMemo(() => {
    if (!user) return [];
    return NAV_ITEMS.filter((item) => canAccessNav(user.role, item.section));
  }, [user]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleMarkAllRead = async () => {
    if (!user) return;
    await notificationsRepo.markAllRead(user.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <LoadingState message="Initializing local CRM workspace..." />
      </div>
    );
  }

  if (dbError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md">
          <ErrorState
            title="IndexedDB Initialization Error"
            message={dbError}
          />
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const allowed = canAccessNav(user.role, section);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-5">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-semibold tracking-tight text-white"
          onClick={() => setMobileOpen(false)}
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Nile Crest</div>
            <div className="text-[11px] font-normal text-slate-400">
              Real Estate CRM
            </div>
          </div>
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="text-slate-300 hover:bg-sidebar-accent hover:text-white lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </Button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-primary text-white shadow-xs"
                  : "text-slate-300 hover:bg-sidebar-accent hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <div className="rounded-lg bg-sidebar-accent/70 p-3 text-xs text-slate-300">
          <div className="font-medium text-white">Single-Browser Demo</div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
            Stored locally in IndexedDB. Data is not shared across devices.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b bg-card/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/80 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <div className="relative hidden w-full max-w-sm sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                value={searchQuery}
                onFocus={() => {
                  if (searchResults.length > 0) setSearchOpen(true);
                }}
                onBlur={() => {
                  window.setTimeout(() => setSearchOpen(false), 180);
                }}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search properties, customers, leads..."
                className="pl-8"
                aria-label="Global search"
              />
              {searchOpen && searchQuery.trim().length >= 2 && (
                <div className="absolute left-0 right-0 top-10 z-50 rounded-lg border bg-popover p-1 shadow-md">
                  {searchResults.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-muted-foreground">
                      No matching records found.
                    </div>
                  ) : (
                    searchResults.map((res) => (
                      <Link
                        key={res.id}
                        href={res.href}
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery("");
                        }}
                        className="flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-foreground">
                            {res.title}
                          </div>
                          <div className="truncate text-[11px] text-muted-foreground">
                            {res.subtitle}
                          </div>
                        </div>
                        <Badge variant="outline" className="shrink-0">
                          {res.kind}
                        </Badge>
                      </Link>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-primary" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <div className="flex items-center justify-between px-2.5 py-1.5">
                  <DropdownMenuLabel className="p-0">
                    Notifications ({unreadCount})
                  </DropdownMenuLabel>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <DropdownMenuSeparator />
                {notifications.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                    No notifications yet.
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto">
                    {notifications.slice(0, 6).map((n) => (
                      <DropdownMenuItem
                        key={n.id}
                        className="flex flex-col items-start gap-0.5 py-2"
                        onClick={async () => {
                          if (!n.read) {
                            await notificationsRepo.markRead(n.id);
                            setNotifications((prev) =>
                              prev.map((item) =>
                                item.id === n.id ? { ...item, read: true } : item
                              )
                            );
                          }
                          if (n.actionUrl) router.push(n.actionUrl);
                        }}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span
                            className={cn(
                              "text-xs font-medium",
                              !n.read && "text-primary"
                            )}
                          >
                            {n.title}
                          </span>
                          {!n.read && (
                            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                          )}
                        </div>
                        <span className="line-clamp-2 text-xs text-muted-foreground">
                          {n.message}
                        </span>
                        <span className="text-[10px] text-muted-foreground/80">
                          {formatDateTime(n.createdAt)}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </div>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="flex items-center gap-2 px-2"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                    {getInitials(user.name)}
                  </div>
                  <div className="hidden text-left md:block">
                    <div className="text-xs font-medium leading-none">
                      {user.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {ROLE_LABELS[user.role]}
                    </div>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="font-medium text-foreground">{user.name}</div>
                  <div className="text-xs font-normal text-muted-foreground">
                    {user.email}
                  </div>
                  <Badge variant="secondary" className="mt-1.5">
                    {ROLE_LABELS[user.role]}
                  </Badge>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {canAccessNav(user.role, "settings") && (
                  <DropdownMenuItem onClick={() => router.push("/settings")}>
                    <Settings className="h-4 w-4" />
                    Settings & Backup
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={async () => {
                    await logout();
                    router.replace("/login");
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
              {subtitle && (
                <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
              )}
            </div>
            {actions && <div className="flex items-center gap-2">{actions}</div>}
          </div>

          {allowed ? children : <AccessDeniedState />}
        </main>
      </div>
    </div>
  );
}
