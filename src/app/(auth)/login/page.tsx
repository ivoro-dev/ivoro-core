import Image from "next/image";
import { Monogram } from "@/components/brand/monogram";
import { LoginForm } from "@/features/auth/login-form";

export const metadata = { title: "Login" };

export default function LoginPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden p-4">
      {/* The one glow on this screen. */}
      <div aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 size-[36rem] -translate-1/2 rounded-full bg-glow blur-3xl" />
      <Monogram className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 text-foreground/[0.03]" />
      <div className="relative w-full max-w-sm rounded-3xl border border-border bg-surface/90 p-8 backdrop-blur">
        <Image src="/brand/ivoro-wordmark-gold.svg" alt="Ivoro" width={96} height={20} className="light:hidden mb-8 h-5 w-auto" priority />
        <Image src="/brand/ivoro-wordmark-deepgold.svg" alt="Ivoro" width={96} height={20} className="dark:hidden mb-8 h-5 w-auto" priority />
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Welcome back</h1>
        <p className="mt-1.5 mb-7 text-sm text-muted">Sign in to run the studio.</p>
        <LoginForm />
      </div>
    </main>
  );
}
