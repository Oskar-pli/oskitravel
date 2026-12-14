export interface TrainProvider {
  label: string;
  href?: string;
  actionLabel?: string;
}

function isDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function detectTrainProvider(url: string, carrier = ""): TrainProvider {
  const rawUrl = url.trim();
  let parsedUrl: URL | null = null;
  if (rawUrl) {
    try {
      parsedUrl = new URL(/^[a-z][a-z\d+.-]*:/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
      if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") parsedUrl = null;
    } catch {
      parsedUrl = null;
    }
  }

  if (parsedUrl) {
    const hostname = parsedUrl.hostname.toLowerCase().replace(/^www\./, "");
    const providers: Array<{ domains: string[]; label: string; actionLabel: string }> = [
      { domains: ["koleo.pl"], label: "Koleo", actionLabel: "Otwórz w Koleo ↗" },
      { domains: ["intercity.pl"], label: "PKP Intercity", actionLabel: "Otwórz w Intercity ↗" },
      { domains: ["bahn.de"], label: "Deutsche Bahn (DB)", actionLabel: "Otwórz w DB ↗" },
      { domains: ["dsb.dk", "rejseplanen.dk"], label: "DSB / Dania", actionLabel: "Otwórz w Danii ↗" },
      { domains: ["skanetrafiken.se", "sj.se"], label: "SJ / Skånetrafiken", actionLabel: "Otwórz w Szwecji ↗" },
      { domains: ["cd.cz"], label: "České dráhy (ČD)", actionLabel: "Otwórz w ČD ↗" },
      { domains: ["oebb.at"], label: "ÖBB", actionLabel: "Otwórz w ÖBB ↗" },
    ];
    const provider = providers.find((candidate) => candidate.domains.some((domain) => isDomain(hostname, domain)));
    if (provider) return { label: provider.label, href: parsedUrl.toString(), actionLabel: provider.actionLabel };
    return {
      label: hostname.replace(/^www\./, ""),
      href: parsedUrl.toString(),
      actionLabel: "Otwórz stronę ↗",
    };
  }

  const normalizedCarrier = carrier.toLocaleLowerCase("pl-PL");
  if (normalizedCarrier.includes("polregio") || normalizedCarrier.includes("koleje regionalne")) {
    return { label: "Koleo", href: "https://koleo.pl/", actionLabel: "Otwórz w Koleo ↗" };
  }
  if (normalizedCarrier.includes("intercity")) {
    return { label: "PKP Intercity", href: "https://www.intercity.pl/", actionLabel: "Otwórz w Intercity ↗" };
  }
  return { label: carrier.trim() || "Przewoźnik nieustalony" };
}
