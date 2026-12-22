import type { Metadata } from "next";
import Planner from "@/components/Planner";

export const metadata: Metadata = { title: "Plan a mission", description: "Configure an illustrative interplanetary mission." };
export default function Page() { return <Planner />; }
