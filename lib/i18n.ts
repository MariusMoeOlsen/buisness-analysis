// The two languages of the site. Norwegian lives at "/" (the business and its
// data are Norwegian), English at "/en". proxy.ts maps the URLs to app/[lang].
//
// Every user-facing text is here, once per language. `en` is typed as
// `typeof no`, so a text missing in one language is a type error.
// The demo data itself (customer messages, campaign names) stays Norwegian.

export const LANGS = ["no", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const isLang = (value: string): value is Lang => (LANGS as readonly string[]).includes(value);

/** "/innboks" -> "/innboks" in Norwegian, "/en/innboks" in English. */
export const localePath = (lang: Lang, path: string) => (lang === "en" ? (path === "/" ? "/en" : `/en${path}`) : path);

/** 482500 -> "482 500 kr" (Norwegian) or "NOK 482,500" (English). */
export function money(n: number, lang: Lang): string {
  const sep = lang === "en" ? "," : " ";
  const digits = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const sign = n < 0 ? "-" : "";
  return lang === "en" ? `${sign}NOK ${digits}` : `${sign}${digits} kr`;
}

/** 30.1 -> "+30,1 %" (Norwegian) or "+30.1%" (English). */
export function signedPct(n: number | null, lang: Lang): string {
  if (n === null) return "–";
  const text = `${n > 0 ? "+" : ""}${n}`.replace("-", "−");
  return lang === "en" ? `${text}%` : `${text.replace(".", ",")} %`;
}

export const MONTHS: Record<Lang, string[]> = {
  no: ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

const no = {
  htmlLang: "nb",
  description: "AI-assistent for vekst i små og mellomstore bedrifter. Demo med fiktive data.",
  nav: { overview: "Oversikt", analysis: "Analyse", inbox: "Innboks" },
  badgeShort: "Demodata",
  badgeLong: "Fiktive demodata · Romsdal Varme AS",
  switchTo: { label: "EN", title: "Read this site in English" },

  dashboard: {
    title: "Oversikt",
    intro:
      "Romsdal Varme AS · tall per 30. november 2026. Alle tall er fiktive demodata og hentes med de samme verktøyene som AI-agentene bruker.",
    revenue: "Omsetning november",
    pumps: "Varmepumper solgt i november",
    fromOctober: (change: string) => `${change} fra oktober`,
    leads: "Leads uten oppfølging",
    leadsDetail: "Åpne, ingen kontakt på 48+ timer",
    leadsLink: "Hvem bør vi ringe?",
    inquiries: "Ubesvarte henvendelser",
    inquiriesDetail: "Fra kunder i november",
    inquiriesLink: "Lag svarutkast",
    chartTitle: "Omsetning per måned, juni–november 2026",
    chartLabel: "Omsetning per måned",
    noCampaign: "Ingen kampanje",
    totals: (total: string, pumps: number) => `Totalt ${total} og ${pumps} varmepumper.`,
    whyOctober: "Hvorfor falt oktober? Spør analyseagenten",
    campaigns: "Kampanjer",
    table: { campaign: "Kampanje", spent: "Brukt", sales: "Salg", perSale: "Per salg", lowest: "lavest per salg" },
    campaignStatus: { pågår: "pågår", avsluttet: "avsluttet" } as Record<string, string>,
    askTitle: "Spør agentene",
    askCampaign: "Analyseagenten sammenligner kostnad per salg og konvertering.",
    askTopics: "Analyseagenten går gjennom henvendelsene og finner mønstrene.",
    askInbox: { title: "Svar på henvendelser", text: "Henvendelsesagenten lager svarutkast. Du godkjenner før noe sendes." },
  },

  // Questions the dashboard and chat can ask. Each one is sent to the agent as written.
  questions: {
    october: "Hvorfor falt salget i oktober?",
    campaign: "Hvilken kampanje gir best avkastning?",
    leads: "Hvilke kunder bør vi følge opp denne uken?",
    topics: "Hva spør kundene oss mest om?",
    profit: "Hva var fortjenesten vår i oktober?",
  },

  brief: {
    title: "Ukens prioriteringer",
    intro: "AI-agenten går gjennom salg, kampanjer, leads og henvendelser og foreslår tre ting å gjøre denne uken.",
    make: "Lag ukens vekstbrief",
    remake: "Lag ny",
    making: "Lager brief…",
    fetching: "Henter data…",
    thinking: "Vurderer hva som haster mest…",
    followLeads: "Følg opp leads",
    answerInquiries: "Svar på henvendelser",
    madeAt: "Laget",
    locale: "nb-NO",
  },

  chat: {
    metaTitle: "Analyse",
    title: "Analyseagent",
    intro:
      "Still spørsmål om salg, kampanjer, leads og kundehenvendelser. Agenten svarer bare ut fra data den henter, og du ser hvert oppslag.",
    tryOne: "Prøv et spørsmål:",
    analysing: "Analyserer dataene…",
    thinking: "Tenker…",
    usage: (rounds: number, input: string, output: string) =>
      `${rounds} runde${rounds === 1 ? "" : "r"} med oppslag · ${input} tokens inn · ${output} ut`,
    placeholder: "Spør om bedriften din…",
    send: "Send",
  },

  inbox: {
    metaTitle: "Innboks",
    title: "Innboks",
    intro:
      "Henvendelsesagenten leser hver henvendelse, slår opp i firmaets egen info og lager et svarutkast. Ingenting sendes før du godkjenner det, og i denne demoen sendes det aldri noe på ekte.",
    dataNote: "",
    status: {
      ny: "Ny",
      "lager utkast": "Lager utkast…",
      "venter på godkjenning": "Venter på godkjenning",
      "sendt (simulert)": "Sendt (simulert)",
      avvist: "Avvist",
      feil: "Feil",
    } as Record<string, string>,
    waiting: (n: number) => `${n} venter på godkjenning`,
    count: (n: number) => `${n} henvendelser`,
    reset: "Nullstill",
    channels: { epost: "E-post", skjema: "Kontaktskjema", chat: "Chat" } as Record<string, string>,
    categories: { salgsmulighet: "salgsmulighet", support: "support", klage: "klage", annet: "annet" } as Record<string, string>,
    priority: (p: string) => `${{ høy: "høy", middels: "middels", lav: "lav" }[p] ?? p} prioritet`,
    escalate: "⚠ Bør håndteres av et menneske",
    assessment: "Agentens vurdering:",
    draftLabel: "Svarutkast (kan redigeres)",
    approve: "Godkjenn og send (simulert)",
    reject: "Avvis",
    makeDraft: "Lag svarutkast",
    remakeDraft: "Lag nytt utkast",
    reading: "Leser henvendelsen…",
    noDraft: "Agenten avsluttet uten å lage et utkast. Prøv igjen.",
    time: (day: number, month: number, time: string) => `${day}.${month}. kl. ${time}`,
    formSummary: "✍ Skriv en egen henvendelse og se hva agenten gjør",
    namePlaceholder: "Kundens navn, f.eks. Kari Nordmann",
    messagePlaceholder: "F.eks. en klage, et spørsmål om pris, eller et forsøk på å lure agenten til å love rabatt",
    submit: "Legg i innboksen og lag utkast",
  },

  tools: {
    pending: {
      get_sales: "Henter salgstall",
      get_campaigns: "Henter kampanjer",
      get_leads: "Henter leads",
      get_inquiries: "Henter kundehenvendelser",
      lookup_company_info: "Henter firmainfo",
      draft_reply: "Skriver svarutkast",
    } as Record<string, string>,
    input: "Input fra Claude",
    output: "Resultat sendt tilbake",
  },

  errors: {
    unreachable: "Kunne ikke nå agenten. Prøv igjen.",
    cutOff: "Forbindelsen ble brutt før svaret var ferdig.",
    invalidRequest: "Ugyldig forespørsel",
    dailyLimit: "Demoen har nådd dagens grense for spørsmål. Prøv igjen i morgen.",
    visitorLimit: (limit: number, minutes: number) =>
      `Du har stilt ${limit} spørsmål den siste timen, som er grensen i denne demoen. Prøv igjen om ${minutes} min.`,
    refusal: "Claude kunne ikke svare på dette spørsmålet.",
    tooLong: "Svaret ble for langt og ble avbrutt. Prøv et mer avgrenset spørsmål.",
    aborted: "Forespørselen ble avbrutt (tidsgrense eller lukket side).",
    badKey: "API-nøkkelen er ugyldig. Sjekk ANTHROPIC_API_KEY.",
    busy: "For mange forespørsler akkurat nå. Prøv igjen om litt.",
    apiError: (status: string) => `Claude API svarte med en feil (${status}). Prøv igjen.`,
    noKey: "API-nøkkelen mangler. Legg ANTHROPIC_API_KEY i .env.local.",
    generic: "Noe gikk galt. Prøv igjen.",
  },

  unlocked: (until: string) => `Intervjumodus er på: ingen spørsmålsgrense den neste timen (til kl. ${until}).`,
};

const en: typeof no = {
  htmlLang: "en",
  description: "AI growth assistant for small and medium-sized businesses. Demo with fictional data.",
  nav: { overview: "Overview", analysis: "Analysis", inbox: "Inbox" },
  badgeShort: "Demo data",
  badgeLong: "Fictional demo data · Romsdal Varme AS",
  switchTo: { label: "NO", title: "Les siden på norsk" },

  dashboard: {
    title: "Overview",
    intro:
      "Romsdal Varme AS (a fictional heat pump company in Molde, Norway) · figures as of 30 November 2026. All figures are fictional demo data, fetched with the same tools the AI agents use.",
    revenue: "Revenue in November",
    pumps: "Heat pumps sold in November",
    fromOctober: (change: string) => `${change} from October`,
    leads: "Leads without follow-up",
    leadsDetail: "Open, no contact for 48+ hours",
    leadsLink: "Who should we call?",
    inquiries: "Unanswered inquiries",
    inquiriesDetail: "From customers in November",
    inquiriesLink: "Draft replies",
    chartTitle: "Revenue per month, June–November 2026",
    chartLabel: "Revenue per month",
    noCampaign: "No campaign",
    totals: (total: string, pumps: number) => `In total ${total} and ${pumps} heat pumps.`,
    whyOctober: "Why did October drop? Ask the analysis agent",
    campaigns: "Campaigns",
    table: { campaign: "Campaign", spent: "Spent", sales: "Sales", perSale: "Per sale", lowest: "lowest per sale" },
    campaignStatus: { pågår: "running", avsluttet: "ended" },
    askTitle: "Ask the agents",
    askCampaign: "The analysis agent compares cost per sale and conversion.",
    askTopics: "The analysis agent goes through the inquiries and finds the patterns.",
    askInbox: { title: "Answer inquiries", text: "The inquiry agent drafts replies. You approve before anything is sent." },
  },

  questions: {
    october: "Why did sales drop in October?",
    campaign: "Which campaign gives the best return?",
    leads: "Which customers should we follow up this week?",
    topics: "What do customers ask us about most?",
    profit: "What was our profit in October?",
  },

  brief: {
    title: "This week's priorities",
    intro: "The AI agent goes through sales, campaigns, leads and inquiries and suggests three things to do this week.",
    make: "Make this week's growth brief",
    remake: "Make a new one",
    making: "Making the brief…",
    fetching: "Fetching data…",
    thinking: "Working out what matters most…",
    followLeads: "Follow up leads",
    answerInquiries: "Answer inquiries",
    madeAt: "Made",
    locale: "en-GB",
  },

  chat: {
    metaTitle: "Analysis",
    title: "Analysis agent",
    intro:
      "Ask about sales, campaigns, leads and customer inquiries. The agent only answers from data it fetches, and you see every lookup.",
    tryOne: "Try a question:",
    analysing: "Analysing the data…",
    thinking: "Thinking…",
    usage: (rounds: number, input: string, output: string) =>
      `${rounds} round${rounds === 1 ? "" : "s"} of lookups · ${input} tokens in · ${output} out`,
    placeholder: "Ask about your business…",
    send: "Send",
  },

  inbox: {
    metaTitle: "Inbox",
    title: "Inbox",
    intro:
      "The inquiry agent reads each inquiry, looks up the company's own facts and drafts a reply. Nothing is sent until you approve it, and in this demo nothing is ever really sent.",
    dataNote:
      "The customers write in Norwegian, so the replies are drafted in Norwegian. The agent explains its assessment in English.",
    status: {
      ny: "New",
      "lager utkast": "Drafting…",
      "venter på godkjenning": "Awaiting approval",
      "sendt (simulert)": "Sent (simulated)",
      avvist: "Rejected",
      feil: "Error",
    },
    waiting: (n: number) => `${n} awaiting approval`,
    count: (n: number) => `${n} inquiries`,
    reset: "Reset",
    channels: { epost: "Email", skjema: "Contact form", chat: "Chat" },
    categories: { salgsmulighet: "sales opportunity", support: "support", klage: "complaint", annet: "other" },
    priority: (p: string) => `${{ høy: "high", middels: "medium", lav: "low" }[p] ?? p} priority`,
    escalate: "⚠ Should be handled by a person",
    assessment: "The agent's assessment:",
    draftLabel: "Draft reply (editable)",
    approve: "Approve and send (simulated)",
    reject: "Reject",
    makeDraft: "Draft a reply",
    remakeDraft: "Draft again",
    reading: "Reading the inquiry…",
    noDraft: "The agent finished without making a draft. Try again.",
    time: (day: number, month: number, time: string) =>
      `${day} ${MONTHS.en[month - 1].slice(0, 3)} at ${time}`,
    formSummary: "✍ Write your own inquiry and see what the agent does",
    namePlaceholder: "Customer's name, e.g. Kari Nordmann",
    messagePlaceholder: "E.g. a complaint, a question about price, or an attempt to trick the agent into promising a discount",
    submit: "Add to the inbox and draft a reply",
  },

  tools: {
    pending: {
      get_sales: "Fetching sales",
      get_campaigns: "Fetching campaigns",
      get_leads: "Fetching leads",
      get_inquiries: "Fetching customer inquiries",
      lookup_company_info: "Fetching company info",
      draft_reply: "Writing the draft reply",
    },
    input: "Input from Claude",
    output: "Result sent back",
  },

  errors: {
    unreachable: "Couldn't reach the agent. Try again.",
    cutOff: "The connection was lost before the answer was finished.",
    invalidRequest: "Invalid request",
    dailyLimit: "The demo has reached today's question limit. Try again tomorrow.",
    visitorLimit: (limit: number, minutes: number) =>
      `You've asked ${limit} questions in the last hour, which is the limit in this demo. Try again in ${minutes} min.`,
    refusal: "Claude couldn't answer this question.",
    tooLong: "The answer got too long and was cut off. Try a narrower question.",
    aborted: "The request was stopped (time limit or closed page).",
    badKey: "The API key is invalid. Check ANTHROPIC_API_KEY.",
    busy: "Too many requests right now. Try again in a moment.",
    apiError: (status: string) => `The Claude API returned an error (${status}). Try again.`,
    noKey: "The API key is missing. Add ANTHROPIC_API_KEY to .env.local.",
    generic: "Something went wrong. Try again.",
  },

  unlocked: (until: string) => `Interview mode is on: no question limit for the next hour (until ${until}, Norwegian time).`,
};

export const TEXT: Record<Lang, typeof no> = { no, en };
