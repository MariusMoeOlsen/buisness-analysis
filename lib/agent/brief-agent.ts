// The weekly growth brief ("Ukens prioriteringer"): the analysis agent's
// read-only tools with a different job. Instead of answering a question, it
// looks at sales, campaigns, leads and inquiries and picks the three things to
// do this week. Same loop, same tools: only the instructions differ.

import type { AgentConfig } from "./run-agent";
import { BRIEF_PROMPT, ENGLISH_BRIEF } from "./system-prompt";
import { executeTool, toolDefinitions } from "./tools";

export const briefAgent: AgentConfig = { system: BRIEF_PROMPT, english: ENGLISH_BRIEF, toolDefinitions, executeTool };

/** The one message that starts the brief (the instructions are in the prompt). */
export const BRIEF_REQUEST = "Lag ukens vekstbrief.";
