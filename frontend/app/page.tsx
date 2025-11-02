import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 font-sans">
      <main className="w-full max-w-3xl space-y-8 py-24 px-6">
        <div className="flex flex-col items-center gap-6 text-center">
          <h1 className="max-w-lg text-3xl font-extrabold leading-10 tracking-tight text-sky-800">
            Christian's Food Hub Inventory — lightweight stock & transaction manager
          </h1>
          <p className="max-w-xl text-lg leading-8 text-slate-600">
            Monitor stock levels, record transactions, and view short-term sales forecasts.
            Sign in to continue to the dashboard.
          </p>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:justify-center">
          <Link
            href="/login"
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-sky-700 px-6 text-white text-sm font-semibold shadow-sm hover:bg-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-300"
            aria-label="Sign in to dashboard"
          >
            Login
          </Link>
        </div>
      </main>
    </div>
  );
}
