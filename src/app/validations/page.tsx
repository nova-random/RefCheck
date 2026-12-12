// My validations: the second section of the menu. Still to be designed: for now it says so.
import { tarjeta } from "@/components/ui";

export default function Validaciones() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 pb-14 pt-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-3xl font-bold tracking-tight">My validations</h1>
        <p className="text-[15px] text-zinc-500">Validations your company is asked to give.</p>
      </div>
      <div className={`${tarjeta} flex flex-col items-center gap-2 p-10 text-center`}>
        <p className="text-lg font-semibold">Nothing here yet</p>
        <p className="max-w-md text-sm text-zinc-500">This section is coming next.</p>
      </div>
    </main>
  );
}
