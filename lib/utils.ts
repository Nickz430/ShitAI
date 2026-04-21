import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, parseISO } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date, fmt = "MMM d, yyyy") {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, fmt);
}

export function formatTime(time: string) {
  const [h, m] = time.split(":");
  const hour = parseInt(h, 10);
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 || 12;
  return `${h12}:${m} ${ampm}`;
}

export function formatDuration(hours: number) {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function getInitials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function formatCurrency(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function getDayName(dayIndex: number) {
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return days[dayIndex] ?? "Unknown";
}

export function getShiftColor(shiftName: string): string {
  const name = shiftName.toLowerCase();
  if (name.includes("morning") || name.includes("day")) return "#3b82f6";
  if (name.includes("evening") || name.includes("afternoon")) return "#f97316";
  if (name.includes("night")) return "#6366f1";
  return "#10b981";
}

export function calculateStdDev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
  return Math.sqrt(variance);
}

export function planLimits(plan: string) {
  const limits = {
    trial:      { employees: 25, runs: 1,   depts: 1 },
    starter:    { employees: 50, runs: 10,  depts: 3 },
    pro:        { employees: 200, runs: -1, depts: -1 },
    enterprise: { employees: -1, runs: -1,  depts: -1 },
  } as const;
  return limits[plan as keyof typeof limits] ?? limits.trial;
}

export function canGenerate(generationsUsed: number, generationsLimit: number, status: string): boolean {
  if (status === "active") return true;
  if (status === "trialing" && generationsLimit === -1) return true;
  return generationsUsed < generationsLimit;
}
