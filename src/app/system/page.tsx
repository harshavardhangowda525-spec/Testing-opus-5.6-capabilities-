import type { Metadata } from "next";
import Orrery from "@/components/Orrery";

export const metadata: Metadata = { title: "Solar system", description: "A navigable solar system driven by real orbital elements." };
export default function Page() { return <Orrery />; }
