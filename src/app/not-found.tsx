// A path that matches no page: a real 404, in the public frame so it reads the same signed in or not.
import Link from "next/link";
import { PaginaPublica, anchoPublico } from "@/components/Publica";
import { btn1 } from "@/components/ui";

export default function NoEncontrada() {
  return (
    <PaginaPublica>
      <section className={`${anchoPublico} pt-16`}>
        <h1 className="text-[30px] font-semibold leading-[1.08] tracking-[-0.022em] sm:text-[40px]">
          This page doesn&apos;t exist. <span className="text-muted">The link may be old or mistyped.</span>
        </h1>
        <Link href="/" className={`${btn1} mt-8`}>
          Go to RefCheck
        </Link>
      </section>
    </PaginaPublica>
  );
}
