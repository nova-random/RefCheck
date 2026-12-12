"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { olvidar } from "@/lib/copy";

export function SignOut() {
  const router = useRouter();
  const [saliendo, setSaliendo] = useState(false);
  return (
    <button
      type="button"
      disabled={saliendo}
      onClick={async () => {
        setSaliendo(true);
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        olvidar(); // this browser's copy of candidates belongs to the account that is leaving
        router.replace("/login");
        router.refresh();
      }}
      className="ml-1 rounded-md px-2 py-1.5 text-[13px] font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-60"
    >
      Sign out
    </button>
  );
}
