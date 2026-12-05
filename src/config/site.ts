export const siteConfig = {
  name: "Ivoro Core",
  description: "Internal system behind Ivoro: CRM and content.",
  url: "https://core.ivoro.dev",
  mainSite: "https://ivoro.dev",
  /** First name used in the greeting on Today. */
  ownerFirstName: "Danish",
};

export const dashboardNav = [
  { label: "Overview", href: "/" },
  { label: "CRM", href: "/crm" },
  { label: "Clients", href: "/clients" },
  { label: "Blog", href: "/content/blog" },
  { label: "Reels", href: "/content/reels" },
  { label: "Settings", href: "/settings" },
] as const;
