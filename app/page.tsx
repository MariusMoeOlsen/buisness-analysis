import Link from "next/link";

// Placeholder until the dashboard (milestone 1) is built.
export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-16">
      <p className="text-sm font-medium text-emerald-700">VekstPilot AI</p>
      <h1 className="mt-2 max-w-2xl text-4xl font-semibold tracking-tight">
        Spør om salg, kampanjer og kunder, og få svar basert på ekte tall.
      </h1>
      <p className="mt-4 max-w-2xl text-zinc-600">
        En AI-assistent for små og mellomstore bedrifter. Agenten henter data med verktøy før den svarer, og du ser
        hvert oppslag den gjør. Dashbordet kommer her.
      </p>
      <Link
        href="/analyse"
        className="mt-8 w-fit rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
      >
        Åpne analyseagenten →
      </Link>
    </div>
  );
}
