import type { Metadata } from "next";
import { AgentChat } from "@/components/agent-chat";

export const metadata: Metadata = { title: "Analyse · VekstPilot AI" };

export default function AnalysePage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6">
      <h1 className="text-xl font-semibold tracking-tight">Analyseagent</h1>
      <p className="mt-1 text-sm text-zinc-600">
        Still spørsmål om salg, kampanjer, leads og kundehenvendelser. Agenten svarer bare ut fra data den henter, og
        du ser hvert oppslag.
      </p>
      <AgentChat />
    </div>
  );
}
