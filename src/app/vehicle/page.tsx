import type { Metadata } from "next";
import Hangar from "@/components/Hangar";

export const metadata: Metadata = { title: "Vehicle", description: "Rotate, open and reconfigure the Meridian spacecraft." };
export default function Page() { return <Hangar />; }
