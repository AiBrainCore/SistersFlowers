import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { normalizeEmail, normalizePhone } from "@/lib/customer-identity";
import {
  customerWhereForCityScope,
  orderWhereForCityScope,
  type CityScope,
  type StaffRole,
} from "@/lib/staff-roles";

export const CUSTOMER_PAGE_SIZE = 25;

export type CrmStaff = {
  id: string;
  role: StaffRole;
  cityScope: CityScope;
  email?: string | null;
  name?: string | null;
};

export class CrmError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export function canManageCustomers(role: StaffRole) {
  return role === "owner" || role === "manager";
}

export function foldCustomerSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[Đđ]/g, "d")
    .toLowerCase()
    .trim();
}

export function parseCustomerPage(value?: string) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : 1;
}

export function customerViewScope(
  staffScope: CityScope,
  view: "all" | "danang" | "dalat",
): CityScope {
  if (staffScope !== "both") return staffScope;
  return view === "all" ? "both" : view;
}

function sqlFold(expression: Prisma.Sql) {
  return Prisma.sql`lower(regexp_replace(translate(normalize(coalesce(${expression}, ''), NFD), 'Đđ', 'Dd'), U&'[\\0300-\\036F]', '', 'g'))`;
}

// Fixed expressions only; user input is always passed as a parameter.
function folded(column: "c.name" | "c.email" | "c.phone" | "c.zaloId" | "o.customerName" | "o.email" | "o.phone" | "o.reference" | "o.saleCode") {
  const [alias, field] = column.split(".");
  return sqlFold(Prisma.raw(`${alias}."${field}"`));
}

async function searchIds(kind: "customer" | "order", q: string): Promise<string[] | null> {
  if (!q) return null;
  const query = foldCustomerSearch(q);
  const columns: Prisma.Sql[] =
    kind === "customer"
      ? [folded("c.name"), folded("c.email"), folded("c.phone"), folded("c.zaloId")]
      : [
          folded("o.customerName"),
          folded("o.email"),
          folded("o.phone"),
          folded("o.reference"),
          folded("o.saleCode"),
        ];
  const conditions = columns.map((c) => Prisma.sql`strpos(${c}, ${query}) > 0`);
  if (/^[+\d\s().-]+$/.test(q)) {
    const digits = q.replace(/\D/g, "");
    if (digits.length >= 3) {
      const phone = kind === "customer" ? Prisma.raw('c."phone"') : Prisma.raw('o."phone"');
      const normalized = Prisma.sql`regexp_replace(coalesce(${phone}, ''), '[^0-9]', '', 'g')`;
      conditions.push(Prisma.sql`strpos(${normalized}, ${digits}) > 0`);
      if (digits.startsWith("0")) {
        conditions.push(Prisma.sql`strpos(${normalized}, ${"84" + digits.slice(1)}) > 0`);
      } else if (digits.startsWith("84") && digits.length > 2) {
        conditions.push(Prisma.sql`strpos(${normalized}, ${"0" + digits.slice(2)}) > 0`);
      }
    }
  }
  const table =
    kind === "customer" ? Prisma.raw('"Customer" c') : Prisma.raw('"Order" o');
  const alias = Prisma.raw(kind === "customer" ? "c" : "o");
  const rows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT ${alias}.id FROM ${table} WHERE ${Prisma.join(conditions, " OR ")}
  `);
  return rows.map((r) => r.id);
}

async function staffCustomerFilter(): Promise<Prisma.CustomerWhereInput> {
  const staffRows = await prisma.staffUser.findMany({
    where: { active: true },
    select: { email: true },
  });
  const emails = staffRows.map((r) => r.email.trim().toLowerCase()).filter(Boolean);
  if (!emails.length) return {};
  return {
    OR: [
      { email: null },
      { email: "" },
      { email: { notIn: emails } },
    ],
  };
}

export async function searchCustomerOptions(
  staff: CrmStaff,
  q: string,
  limit = 20,
) {
  const ids = await searchIds("customer", q.trim().slice(0, 120));
  return prisma.customer.findMany({
    where: {
      AND: [
        customerWhereForCityScope(staff.cityScope),
        ids ? { id: { in: ids } } : {},
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    select: { id: true, name: true, phone: true, email: true, provider: true, authUserId: true },
  });
}

type Contact = { phone?: string | null; email?: string | null };

export type CustomerMatch = {
  customerId: string | null;
  basis: "phone" | "email" | "both" | null;
  conflict: boolean;
};

/** Only exact normalized contact matches are suggested. Names never establish identity. */
export function suggestCustomerMatch(
  order: Contact,
  customers: Array<Contact & { id: string }>,
): CustomerMatch {
  const phone = normalizePhone(order.phone);
  const email = normalizeEmail(order.email);
  const matches = customers.filter(
    (c) =>
      (phone && normalizePhone(c.phone) === phone) ||
      (email && normalizeEmail(c.email) === email),
  );
  if (!matches.length) return { customerId: null, basis: null, conflict: false };
  if (matches.length > 1) return { customerId: null, basis: null, conflict: true };
  const c = matches[0];
  const cp = normalizePhone(c.phone);
  const ce = normalizeEmail(c.email);
  if ((phone && cp && phone !== cp) || (email && ce && email !== ce)) {
    return { customerId: null, basis: null, conflict: true };
  }
  const byPhone = Boolean(phone && cp === phone);
  const byEmail = Boolean(email && ce === email);
  return {
    customerId: c.id,
    basis: byPhone && byEmail ? "both" : byPhone ? "phone" : "email",
    conflict: false,
  };
}

function indexCustomers(customers: Array<Contact & { id: string }>) {
  const phones = new Map<string, Set<number>>();
  const emails = new Map<string, Set<number>>();
  customers.forEach((c, i) => {
    const p = normalizePhone(c.phone);
    const e = normalizeEmail(c.email);
    if (p) {
      if (!phones.has(p)) phones.set(p, new Set());
      phones.get(p)!.add(i);
    }
    if (e) {
      if (!emails.has(e)) emails.set(e, new Set());
      emails.get(e)!.add(i);
    }
  });
  return (order: Contact) => {
    const ids = new Set<number>();
    const p = normalizePhone(order.phone);
    const e = normalizeEmail(order.email);
    if (p) phones.get(p)?.forEach((i) => ids.add(i));
    if (e) emails.get(e)?.forEach((i) => ids.add(i));
    return suggestCustomerMatch(order, [...ids].map((i) => customers[i]));
  };
}

export async function loadCustomerRegistry(
  staff: CrmStaff,
  scope: CityScope,
  input: { view?: string; q?: string; page?: string; staff?: string },
) {
  const view =
    input.view === "unlinked" || (input.view === "suggested" && canManageCustomers(staff.role))
      ? input.view
      : "customers";
  const q = (input.q || "").trim().slice(0, 120);
  const finance = canManageCustomers(staff.role);
  const orderScope = orderWhereForCityScope(scope);
  const customerScope = customerWhereForCityScope(scope);
  const includeStaff = input.staff === "1";
  const staffFilter = await staffCustomerFilter();
  const customerBase: Prisma.CustomerWhereInput = {
    AND: [customerScope, includeStaff ? {} : staffFilter],
  };
  const unlinkedBase: Prisma.OrderWhereInput = {
    AND: [orderScope, { customerId: null }],
  };

  const [customerCount, orderCount, unlinkedCount, hiddenStaffCount] = await Promise.all([
    prisma.customer.count({ where: customerBase }),
    prisma.order.count({ where: orderScope }),
    prisma.order.count({ where: unlinkedBase }),
    prisma.customer.count({ where: { AND: [customerScope, { NOT: staffFilter }] } }),
  ]);

  let suggested: Array<{
    id: string;
    match: CustomerMatch;
  }> = [];
  const matchCustomers = finance
    ? await prisma.customer.findMany({
        select: { id: true, name: true, phone: true, email: true, authUserId: true, provider: true },
      })
    : [];
  const match = indexCustomers(matchCustomers);

  if (finance && unlinkedCount) {
    const unlinked = await prisma.order.findMany({
      where: unlinkedBase,
      select: { id: true, phone: true, email: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    suggested = unlinked
      .map((o) => ({ id: o.id, match: match(o) }))
      .filter((o) => o.match.customerId);

    // Do not disclose customers outside the staff member's city.
    if (staff.cityScope !== "both" && suggested.length) {
      const visible = await prisma.customer.findMany({
        where: {
          AND: [
            customerWhereForCityScope(staff.cityScope),
            { id: { in: suggested.map((s) => s.match.customerId!) } },
          ],
        },
        select: { id: true },
      });
      const visibleIds = new Set(visible.map((c) => c.id));
      suggested = suggested.filter((s) => visibleIds.has(s.match.customerId!));
    }
  }

  const ids = await searchIds(view === "customers" ? "customer" : "order", q);
  const customerWhere: Prisma.CustomerWhereInput = {
    AND: [customerBase, ids && view === "customers" ? { id: { in: ids } } : {}],
  };
  const orderWhere: Prisma.OrderWhereInput = {
    AND: [
      unlinkedBase,
      ids && view !== "customers" ? { id: { in: ids } } : {},
      view === "suggested" ? { id: { in: suggested.map((s) => s.id) } } : {},
    ],
  };
  const total =
    view === "customers"
      ? await prisma.customer.count({ where: customerWhere })
      : await prisma.order.count({ where: orderWhere });
  const pages = Math.max(1, Math.ceil(total / CUSTOMER_PAGE_SIZE));
  const page = Math.min(parseCustomerPage(input.page), pages);
  const skip = (page - 1) * CUSTOMER_PAGE_SIZE;

  const customers =
    view === "customers"
      ? await prisma.customer.findMany({
          where: customerWhere,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip,
          take: CUSTOMER_PAGE_SIZE,
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            provider: true,
            authUserId: true,
            createdAt: true,
            _count: { select: { orders: { where: orderScope } } },
            orders: {
              where: orderScope,
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: 1,
              select: { createdAt: true },
            },
          },
        })
      : [];

  const totals =
    finance && customers.length
      ? await prisma.order.groupBy({
          by: ["customerId"],
          where: {
            AND: [
              orderScope,
              { customerId: { in: customers.map((c) => c.id) } },
              { status: { notIn: ["cancelled", "expired"] } },
            ],
          },
          _sum: { deliveryTotal: true },
        })
      : [];
  const totalMap = new Map(totals.map((r) => [r.customerId, r._sum.deliveryTotal || 0]));

  const orders =
    view !== "customers"
      ? await prisma.order.findMany({
          where: orderWhere,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip,
          take: CUSTOMER_PAGE_SIZE,
          select: {
            id: true,
            reference: true,
            saleCode: true,
            source: true,
            status: true,
            customerName: true,
            phone: true,
            email: true,
            createdAt: true,
            zone: true,
            deliveryTotal: finance,
            branch: { select: { city: { select: { slug: true } } } },
          },
        })
      : [];

  const suggestedMap = new Map(suggested.map((s) => [s.id, s.match]));
  const customerMap = new Map(matchCustomers.map((c) => [c.id, c]));

  return {
    view,
    q,
    page,
    pages,
    total,
    skip,
    includeStaff,
    customerCount,
    orderCount,
    unlinkedCount,
    hiddenStaffCount,
    suggestedCount: suggested.length,
    customers: customers.map((c) => ({ ...c, orderValue: finance ? totalMap.get(c.id) || 0 : null })),
    orders: orders.map((o) => {
      const suggestion = suggestedMap.get(o.id) || null;
      return {
        ...o,
        deliveryTotal: finance ? Number(o.deliveryTotal || 0) : null,
        suggestion,
        suggestedCustomer: suggestion?.customerId
          ? customerMap.get(suggestion.customerId) || null
          : null,
        conflict: finance && !suggestion ? match(o).conflict : false,
      };
    }),
  };
}

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export function newCustomerData(input: {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  locale?: string | null;
}) {
  const name = (input.name || "").trim();
  const rawPhone = (input.phone || "").trim();
  const rawEmail = (input.email || "").trim();
  const phone = rawPhone && rawPhone !== "—" ? normalizePhone(rawPhone) : null;
  const email = rawEmail ? normalizeEmail(rawEmail) : null;
  if (!name || name.length > 160) throw new CrmError("invalid_name");
  if (rawPhone && rawPhone !== "—" && (!phone || phone.length > 15)) {
    throw new CrmError("invalid_phone");
  }
  if (rawEmail && (!email || !validEmail(email))) throw new CrmError("invalid_email");
  return {
    name,
    phone,
    email,
    address: null,
    provider: "guest",
    preferredLocale:
      input.locale && ["vi", "en", "ru", "ko", "zh"].includes(input.locale)
        ? input.locale
        : "vi",
  };
}

export async function createDistinctCustomer(
  tx: Prisma.TransactionClient,
  input: Parameters<typeof newCustomerData>[0],
) {
  const data = newCustomerData(input);
  // Serialize manual creation so simultaneous requests cannot create contact duplicates.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(4652026)`;
  if (data.phone || data.email) {
    const customers = await tx.customer.findMany({
      where: {
        OR: [
          ...(data.phone ? [{ phone: { not: null } }] : []),
          ...(data.email ? [{ email: { equals: data.email, mode: "insensitive" as const } }] : []),
        ],
      },
      select: { id: true, phone: true, email: true },
    });
    const duplicate = customers.some(
      (c) =>
        (data.phone && normalizePhone(c.phone) === data.phone) ||
        (data.email && normalizeEmail(c.email) === data.email),
    );
    if (duplicate) throw new CrmError("duplicate_contact");
  }
  return tx.customer.create({ data });
}

export async function linkCustomerOrder(
  staff: CrmStaff,
  input: {
    orderId: string;
    mode: "existing" | "new" | "suggested";
    customerId?: string;
    name?: string;
    phone?: string;
    email?: string;
  },
) {
  if (!canManageCustomers(staff.role)) throw new CrmError("forbidden");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${input.orderId} FOR UPDATE`;
    const order = await tx.order.findFirst({
      where: { AND: [{ id: input.orderId }, orderWhereForCityScope(staff.cityScope)] },
      select: { id: true, customerId: true, phone: true, email: true, locale: true },
    });
    if (!order) throw new CrmError("not_found");
    if (order.customerId) throw new CrmError("already_linked");

    let customerId: string;
    if (input.mode === "new") {
      const customer = await createDistinctCustomer(tx, {
        name: input.name,
        phone: input.phone,
        email: input.email,
        locale: order.locale,
      });
      customerId = customer.id;
    } else {
      customerId = input.customerId || "";
      if (input.mode === "suggested") {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(4652026)`;
        const customers = await tx.customer.findMany({
          select: { id: true, phone: true, email: true },
        });
        const current = suggestCustomerMatch(order, customers);
        if (!current.customerId || current.customerId !== customerId) {
          throw new CrmError("suggestion_changed");
        }
      }
      const customer = await tx.customer.findFirst({
        where: {
          AND: [{ id: customerId }, customerWhereForCityScope(staff.cityScope)],
        },
        select: { id: true },
      });
      if (!customer) throw new CrmError("not_found");
    }

    await tx.order.update({
      where: { id: order.id },
      data: { customerId, version: { increment: 1 } },
    });
    await tx.staffAuditLog.create({
      data: {
        staffId: staff.id,
        staffEmail: staff.email || null,
        staffName: staff.name || null,
        role: staff.role,
        action: "order.customer.link",
        entityType: "order",
        entityId: order.id,
        summary: "Linked order to customer profile",
        meta: { customerId, mode: input.mode },
      },
    });
    return { orderId: order.id, customerId };
  });
}
