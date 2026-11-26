export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Open";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Open";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function formatRwf(amountMinor: number): string {
  return `RWF ${new Intl.NumberFormat("en-RW").format(amountMinor)}`;
}

export function truncateHash(hash: string | null | undefined, edge = 10): string {
  if (!hash) return "—";
  if (hash.length <= edge * 2 + 3) return hash;
  return `${hash.slice(0, edge)}...${hash.slice(-edge)}`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function formatRoleLabel(role: string): string {
  switch (role) {
    case "ADMIN":
      return "Administrator";
    case "BUSINESS_OWNER":
      return "Business Owner";
    case "ISSUER":
      return "Credential Issuer";
    default:
      return "Member";
  }
}
