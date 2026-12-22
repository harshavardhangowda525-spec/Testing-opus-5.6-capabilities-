import Link from "next/link";
export default function NotFound() {
  return (
    <main className="grid min-h-svh content-center gap-6 px-6 md:px-14">
      <h1 className="display text-5xl md:text-8xl">Nothing in this orbit</h1>
      <p className="soft max-w-md">The page you were looking for does not exist.</p>
      <Link href="/" className="btn btn-solid justify-self-start">Return to Earth</Link>
    </main>
  );
}
