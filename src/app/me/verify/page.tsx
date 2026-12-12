// The candidate uploads their CV and, if they want, their work-life report, and sees each line checked.
// New candidate accounts (no CV on file) land here from /me.
import type { Metadata } from "next";
import { Fuera } from "@/components/fc/brand";
import { CvUpload } from "@/components/fc/CvUpload";
import { SignOut } from "@/components/SignOut";
import { hayCuentas, miPersona } from "@/lib/auth";

export const metadata: Metadata = { title: "Check my CV · Fast check" };

export default async function Verify() {
  // Someone with a verified CV on file can go back to it.
  const persona = await miPersona();
  return (
    <Fuera
      quien={
        <span className="flex items-center gap-3">
          {persona !== null && (
            <a href="/me" className="font-medium text-accent hover:underline">
              My verified CV
            </a>
          )}
          {hayCuentas && <SignOut />}
        </span>
      }
    >
      <CvUpload />
    </Fuera>
  );
}
