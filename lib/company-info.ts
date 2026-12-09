// What the inquiry agent knows about the (fictional) company. The agent may only
// promise what is written here; anything else is escalated to a person.
//
// Prices match the generated sales data in scripts/seed.ts
// (heat pumps 18 000–26 000 kr installed, service 2 500 kr).
// Static text, so it lives here rather than in the seed. To move it to a
// database or a CMS later, only this file changes.

export const COMPANY_TOPICS = [
  "priser",
  "finansiering og enova",
  "installasjon og ventetid",
  "service og serviceavtale",
  "feil og reparasjon",
  "strømsparing",
  "om firmaet",
] as const;

export type CompanyTopic = (typeof COMPANY_TOPICS)[number];

export const COMPANY_INFO: Record<CompanyTopic, string[]> = {
  priser: [
    "Luft-luft varmepumpe: fra 18 000 til 26 000 kr ferdig montert, avhengig av modell og plassering.",
    "Luft-vann og bergvarme: pris etter gratis befaring, fordi anlegget må tilpasses huset. Vi gir fast pris i tilbudet.",
    "Befaring er gratis og uforpliktende i hele serviceområdet.",
    "Vi gir ikke rabatt utover kampanjer som er annonsert. Pågående kampanje: «Vinterklar» (gjelder luft-luft, frem til 31. desember 2026).",
  ],
  "finansiering og enova": [
    "Vi tilbyr delbetaling over 12, 24 eller 36 måneder via vår finansieringspartner (med kredittsjekk).",
    "Enova gir støtte til luft-vann og bergvarme i bolig, ikke til luft-luft. Kunden søker selv på enova.no; vi leverer dokumentasjonen som trengs.",
    "Vi kan ikke love et bestemt støttebeløp; det bestemmer Enova.",
  ],
  "installasjon og ventetid": [
    "Ventetid på montering av luft-luft er for tiden 1–2 uker i Molde, og 2–3 uker i resten av serviceområdet.",
    "Luft-vann og bergvarme: oppstart avtales etter befaring, vanligvis 4–8 uker.",
    "Montering av luft-luft tar normalt én arbeidsdag. Kunden trenger ikke være hjemme hele dagen, men må gi tilgang ved oppstart og avslutning.",
    "Utedelen kan monteres på baksiden av huset hvis rørlengden og underlaget tillater det; montøren vurderer dette på befaring.",
  ],
  "service og serviceavtale": [
    "Enkeltservice: 2 500 kr inkludert kjøring i serviceområdet.",
    "Serviceavtale: 2 200 kr per år. Inkluderer årlig service (rens av filter og varmeveksler, kontroll av kuldemedium og avløp), prioritet ved feil og 10 % rabatt på deler.",
    "Filteret i innedelen bør støvsuges hver 4.–8. uke av kunden selv. Full service anbefales hvert år.",
    "Ledige servicetimer avtales på telefon 71 00 00 00 eller ved å svare på e-post; vi har vanligvis ledig innen 1–2 uker.",
  ],
  "feil og reparasjon": [
    "Ved feil: slå av varmepumpen, vent 5 minutter og slå på igjen. Sjekk at filteret er rent og at utedelen ikke er nediset eller dekket av snø.",
    "Feilkoder og vann som drypper fra innedelen krever en tekniker. Vi prioriterer kunder med serviceavtale.",
    "Garanti: 5 år på varmepumper montert av oss. Feil som dekkes av garantien koster ikke noe.",
    "Lukt av brent, gnister eller røyk: kunden skal slå av strømmen til anlegget straks og ringe oss.",
  ],
  strømsparing: [
    "En luft-luft varmepumpe kan typisk redusere strømmen til oppvarming med 30–50 %, avhengig av hus og bruk. Vi lover ikke et bestemt beløp.",
    "Anbefalt innstilling: jevn temperatur rundt 20–21 °C. Det sparer mer enn å skru av og på.",
  ],
  "om firmaet": [
    "Romsdal Varme AS, Molde. Selger, monterer og servicer varmepumper. Omtrent 8 ansatte.",
    "Serviceområde: Molde, Hustadvika, Aukra, Gjemnes, Vestnes og Rauma.",
    "Åpningstider: hverdager 08–16. Telefon 71 00 00 00 (fiktivt nummer).",
    "Faktura kan sendes på e-post; kunden må oppgi e-postadressen sin.",
    "Spørsmål om jobb, klager, erstatning og alt som gjelder penger tilbake håndteres av daglig leder.",
  ],
};
