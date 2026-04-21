import type { Metadata } from "next";
import { DemoClient } from "@/components/demo/demo-client";

export const metadata: Metadata = {
  title: "Interactive Demo | ShiftPilot",
  description: "Try ShiftPilot's automated schedule generator with a live demo of Sunrise Medical Center's ICU.",
};

export default function DemoPage() {
  return <DemoClient />;
}
