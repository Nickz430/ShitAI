"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Calendar, LayoutDashboard, Users, Briefcase, BookOpen,
  Clock, Settings, CreditCard, Wand2, BarChart3, LogOut,
  Menu, X, ChevronDown, Bell, Search
} from "lucide-react";
import { cn, getInitials } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { createClient } from "@/lib/supabase/client";
import type { Subscription } from "@/types";

interface ShellProps {
  user: { id: string; email: string; name: string };
  org: { id: string; name: string; slug: string; onboarding_done: boolean } | null;
  membership: { role: string } | null;
  subscription: Subscription | null;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard",     icon: LayoutDashboard, label: "Dashboard" },
  { href: "/staff",         icon: Users,           label: "Staff" },
  { href: "/roles",         icon: Briefcase,       label: "Roles" },
  { href: "/rules",         icon: BookOpen,        label: "Rules" },
  { href: "/shifts",        icon: Clock,           label: "Shifts" },
  { href: "/availability",  icon: Calendar,        label: "Availability" },
  { href: "/generator",     icon: Wand2,           label: "Generate" },
  { href: "/calendar",      icon: Calendar,        label: "Calendar" },
  { href: "/billing",       icon: CreditCard,      label: "Billing" },
  { href: "/settings",      icon: Settings,        label: "Settings" },
];

export function DashboardShell({ user, org, membership, subscription, children }: ShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  const isActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname.startsWith(href);

  const planBadge = {
    trialing: { label: "Trial", class: "bg-yellow-50 text-yellow-700 border-yellow-200" },
    active:   { label: subscription?.plan ?? "Active", class: "bg-green-50 text-green-700 border-green-200" },
    canceled: { label: "Canceled", class: "bg-red-50 text-red-700 border-red-200" },
    past_due: { label: "Past due", class: "bg-red-50 text-red-700 border-red-200" },
    inactive: { label: "Inactive", class: "bg-gray-100 text-gray-600" },
  }[subscription?.status ?? "inactive"] ?? { label: "Free", class: "bg-gray-100 text-gray-600" };

  const Sidebar = ({ mobile = false }: { mobile?: boolean }) => (
    <aside className={cn(
      "flex flex-col h-full bg-gray-950 text-gray-100",
      mobile ? "w-full" : "w-60"
    )}>
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 py-4 border-b border-gray-800">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600">
          <Calendar className="h-3.5 w-3.5 text-white" />
        </div>
        <span className="font-bold text-white">ShiftPilot</span>
        {mobile && (
          <button onClick={() => setSidebarOpen(false)} className="ml-auto text-gray-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Org selector */}
      {org && (
        <div className="px-3 py-3 border-b border-gray-800">
          <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-gray-800/50">
            <div className="h-6 w-6 rounded bg-blue-600 flex items-center justify-center text-xs font-bold text-white">
              {getInitials(org.name)}
            </div>
            <span className="text-sm font-medium text-gray-200 truncate flex-1">{org.name}</span>
            <Badge className={cn("text-[10px] px-1.5 py-0.5 border", planBadge.class)}>
              {planBadge.label}
            </Badge>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setSidebarOpen(false)}
            className={cn(
              "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
              isActive(item.href)
                ? "bg-blue-600 text-white"
                : "text-gray-400 hover:bg-gray-800 hover:text-gray-100"
            )}
          >
            <item.icon className="h-4 w-4 flex-shrink-0" />
            {item.label}
            {item.href === "/generator" && (
              <span className="ml-auto text-[10px] bg-blue-500/20 text-blue-400 rounded px-1.5 py-0.5">AI</span>
            )}
          </Link>
        ))}
      </nav>

      {/* User */}
      <div className="border-t border-gray-800 p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-2 rounded-lg px-2 py-2 hover:bg-gray-800 transition-colors">
              <Avatar className="h-7 w-7">
                <AvatarFallback className="bg-blue-600 text-white text-xs">
                  {getInitials(user.name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0 text-left">
                <div className="text-xs font-medium text-gray-200 truncate">{user.name}</div>
                <div className="text-[10px] text-gray-500 truncate">{membership?.role ?? "staff"}</div>
              </div>
              <ChevronDown className="h-3 w-3 text-gray-500" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuLabel className="text-xs text-gray-500">{user.email}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/settings"><Settings className="mr-2 h-4 w-4" />Settings</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/billing"><CreditCard className="mr-2 h-4 w-4" />Billing</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} className="text-red-600">
              <LogOut className="mr-2 h-4 w-4" />Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Desktop sidebar */}
      <div className="hidden md:flex flex-shrink-0">
        <Sidebar />
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="flex flex-col w-72">
            <Sidebar mobile />
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex h-14 items-center gap-4 border-b border-gray-200 bg-white px-4 md:px-6">
          <button
            className="md:hidden text-gray-500 hover:text-gray-700"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          <Button variant="ghost" size="icon" className="text-gray-500">
            <Bell className="h-4 w-4" />
          </Button>
        </header>

        {/* Page */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
