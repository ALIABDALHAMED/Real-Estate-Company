import { propertiesRepo } from "@/data/repositories/properties.repo";
import { customersRepo } from "@/data/repositories/customers.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { dealsRepo } from "@/data/repositories/deals.repo";
import {
  canViewCustomer,
  canViewDeal,
  canViewLead,
} from "@/domain/permissions";
import { formatEGP } from "@/domain/formatters";
import type { PublicUser } from "@/domain/types";

export interface GlobalSearchResult {
  id: string;
  kind: "Property" | "Customer" | "Lead" | "Deal";
  title: string;
  subtitle: string;
  href: string;
}

export async function runGlobalSearch(
  user: PublicUser,
  query: string
): Promise<GlobalSearchResult[]> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const [properties, customers, leads, deals] = await Promise.all([
    propertiesRepo.listAll(),
    customersRepo.listAll(),
    leadsRepo.listAll(),
    user.role === "support" ? Promise.resolve([]) : dealsRepo.listAll(),
  ]);

  const results: GlobalSearchResult[] = [];

  for (const p of properties) {
    if (
      p.title.toLowerCase().includes(q) ||
      p.district.toLowerCase().includes(q) ||
      p.city.toLowerCase().includes(q)
    ) {
      results.push({
        id: `prop-${p.id}`,
        kind: "Property",
        title: p.title,
        subtitle: `${p.district}, ${p.city} · ${formatEGP(p.price)}`,
        href: `/properties/view?id=${p.id}`,
      });
    }
  }

  for (const c of customers) {
    if (!canViewCustomer(user, c)) continue;
    if (
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q)
    ) {
      results.push({
        id: `cust-${c.id}`,
        kind: "Customer",
        title: c.name,
        subtitle: `${c.phone} · ${c.email}`,
        href: `/customers/view?id=${c.id}`,
      });
    }
  }

  for (const l of leads) {
    if (!canViewLead(user, l)) continue;
    if (
      l.title.toLowerCase().includes(q) ||
      (l.preferredLocation ?? "").toLowerCase().includes(q)
    ) {
      results.push({
        id: `lead-${l.id}`,
        kind: "Lead",
        title: l.title,
        subtitle: `${l.listingType.toUpperCase()} · ${l.status.replace("_", " ")}`,
        href: `/leads/view?id=${l.id}`,
      });
    }
  }

  for (const d of deals) {
    if (!canViewDeal(user, d)) continue;
    if (d.notes.toLowerCase().includes(q) || d.type.includes(q)) {
      results.push({
        id: `deal-${d.id}`,
        kind: "Deal",
        title: `${d.type.toUpperCase()} Deal · ${formatEGP(d.value)}`,
        subtitle: d.status.replace("_", " "),
        href: `/deals/view?id=${d.id}`,
      });
    }
  }

  return results.slice(0, 8);
}
