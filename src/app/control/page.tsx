import type { Metadata } from "next";
import Control from "@/components/Control";

export const metadata: Metadata = { title: "Mission control", description: "Fly a simulated ascent, rewind it, and change what went wrong." };
export default function Page() { return <Control />; }
