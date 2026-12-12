"use client";
// A small rich text box: bold, italic and lists, for what the recruiter writes by hand. It hands back Markdown,
// which is what the rest of the app stores and what Claude reads.
import { useRef, useState } from "react";

type Formato = "bold" | "italic" | "insertUnorderedList" | "insertOrderedList";

const BOTONES: { cmd: Formato; texto: string; nombre: string; clase?: string }[] = [
  { cmd: "bold", texto: "B", nombre: "Bold", clase: "font-bold" },
  { cmd: "italic", texto: "I", nombre: "Italic", clase: "italic font-serif" },
  { cmd: "insertUnorderedList", texto: "• List", nombre: "Bulleted list" },
  { cmd: "insertOrderedList", texto: "1. List", nombre: "Numbered list" },
];

/** The editor's HTML as Markdown: bold, italic, lists, headings and paragraphs; anything else is kept as text. */
export function aMarkdown(raiz: Node): string {
  const hijos = (n: Node) => [...n.childNodes].map(md).join("");
  function md(n: Node): string {
    if (n.nodeType === Node.TEXT_NODE) return (n.textContent ?? "").replace(/ /g, " ");
    if (n.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = (n as Element).tagName.toLowerCase();
    if (tag === "br") return "\n";
    if (tag === "b" || tag === "strong") {
      const t = hijos(n);
      return t.trim() ? `**${t.trim()}**` : t;
    }
    if (tag === "i" || tag === "em") {
      const t = hijos(n);
      return t.trim() ? `*${t.trim()}*` : t;
    }
    if (tag === "ul" || tag === "ol") {
      const items = [...n.childNodes].filter((c) => (c as Element).tagName?.toLowerCase() === "li");
      return `\n${items.map((li, k) => `${tag === "ol" ? `${k + 1}.` : "-"} ${hijos(li).trim()}`).join("\n")}\n`;
    }
    if (/^h[1-6]$/.test(tag)) return `\n## ${hijos(n).trim()}\n`;
    if (tag === "div" || tag === "p" || tag === "li") return `\n${hijos(n)}\n`;
    return hijos(n);
  }
  return md(raiz)
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function RichText({
  id,
  placeholder,
  onChange,
  minAlto = "min-h-40",
}: {
  id: string;
  placeholder?: string;
  onChange: (markdown: string) => void;
  minAlto?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [vacio, setVacio] = useState(true);
  const [activos, setActivos] = useState<Set<Formato>>(new Set());

  function actualizarActivos() {
    setActivos(new Set(BOTONES.map((b) => b.cmd).filter((c) => document.queryCommandState(c))));
  }

  function cambio() {
    const el = caja.current;
    if (!el) return;
    setVacio(!el.textContent?.trim() && !el.querySelector("li"));
    onChange(aMarkdown(el));
    actualizarActivos();
  }

  return (
    <div className="rounded-control border border-control-border bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
      <div role="toolbar" aria-label="Formatting" aria-controls={id} className="flex gap-1 border-b border-rule p-1.5">
        {BOTONES.map((b) => (
          <button
            key={b.cmd}
            type="button"
            title={b.nombre}
            aria-label={b.nombre}
            aria-pressed={activos.has(b.cmd)}
            // Keep the text selection: the command applies to it.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              caja.current?.focus();
              document.execCommand(b.cmd);
              cambio();
            }}
            className={`inline-flex h-9 min-w-9 items-center justify-center rounded-control px-2.5 text-sm transition-colors duration-[120ms] ease-out ${
              activos.has(b.cmd) ? "bg-accent-tint text-accent" : "text-ink hover:bg-none-tint"
            } ${b.clase ?? ""}`}
          >
            {b.texto}
          </button>
        ))}
      </div>
      <div className="relative">
        {vacio && placeholder && (
          <span aria-hidden className="pointer-events-none absolute left-3 top-2.5 text-[15px] text-muted">
            {placeholder}
          </span>
        )}
        <div
          ref={caja}
          id={id}
          role="textbox"
          aria-multiline="true"
          aria-label={placeholder}
          contentEditable
          suppressContentEditableWarning
          onInput={cambio}
          onKeyUp={actualizarActivos}
          onMouseUp={actualizarActivos}
          className={`${minAlto} px-3 py-2.5 text-[15px] leading-relaxed text-ink outline-none [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6`}
        />
      </div>
    </div>
  );
}
