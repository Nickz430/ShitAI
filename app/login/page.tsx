"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Calendar, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const supabase = createClient();

  const redirect = searchParams.get("redirect") ?? "/dashboard";

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.push(redirect);
      router.refresh();
    } catch (err: unknown) {
      toast({
        title: "Sign in failed",
        description: err instanceof Error ? err.message : "Invalid credentials",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?type=recovery`,
      });
      if (error) throw error;
      toast({ title: "Check your email", description: "Password reset link sent." });
      setResetMode(false);
    } catch (err: unknown) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Something went wrong",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* Left: form */}
      <div className="flex flex-1 flex-col justify-center px-6 py-12 lg:px-20">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/" className="flex items-center gap-2 mb-8">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
              <Calendar className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-gray-900">ShiftPilot</span>
          </Link>

          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-900">
              {resetMode ? "Reset your password" : "Welcome back"}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              {resetMode
                ? "Enter your email and we'll send a reset link."
                : "Sign in to your ShiftPilot account."}
            </p>
          </div>

          <form onSubmit={resetMode ? handleReset : handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            {!resetMode && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <button
                    type="button"
                    onClick={() => setResetMode(true)}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </div>
            )}

            <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {resetMode ? "Send reset link" : "Sign in"}
            </Button>

            {resetMode && (
              <button
                type="button"
                onClick={() => setResetMode(false)}
                className="w-full text-sm text-gray-500 hover:text-gray-900"
              >
                Back to sign in
              </button>
            )}
          </form>

          {!resetMode && (
            <p className="mt-6 text-center text-sm text-gray-500">
              Don&apos;t have an account?{" "}
              <Link href="/signup" className="text-blue-600 hover:underline font-medium">
                Start free trial
              </Link>
            </p>
          )}

          {/* Demo credentials hint */}
          <div className="mt-8 rounded-lg bg-blue-50 border border-blue-100 p-4">
            <p className="text-xs font-medium text-blue-700 mb-1">Demo account</p>
            <p className="text-xs text-blue-600">
              Email: <code className="font-mono">demo@shiftpilot.app</code>
              <br />
              Password: <code className="font-mono">ShiftPilot2024!</code>
            </p>
          </div>
        </div>
      </div>

      {/* Right: illustration */}
      <div className="hidden lg:flex flex-1 gradient-brand items-center justify-center p-12">
        <div className="text-white max-w-md">
          <h2 className="text-3xl font-bold mb-4">Smarter scheduling starts here</h2>
          <p className="text-blue-100 leading-relaxed mb-8">
            Generate optimized, fair, constraint-aware staff schedules in minutes — not hours.
          </p>
          <div className="space-y-3">
            {[
              "Constraint-based optimization (OR-Tools)",
              "Hard & soft rule enforcement",
              "Fairness-aware shift distribution",
              "AI assistant for rule translation",
            ].map((f) => (
              <div key={f} className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-300" />
                <span className="text-sm text-blue-100">{f}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
