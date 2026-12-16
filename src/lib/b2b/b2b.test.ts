import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCsvPreview,
  csvSafeCell,
  parseB2bCsv,
} from "@/lib/b2b/csv";
import { normalizeB2bEmail } from "@/lib/b2b/email";
import { renderHotelIntroVi } from "@/lib/b2b/template-hotel-intro";
import { b2bEmailSendingEnabled, b2bMailAdapter } from "@/lib/b2b/config";
import { canAccessSection } from "@/lib/staff-roles";

describe("b2b email normalize", () => {
  it("trims and lowercases without stripping plus or dots", () => {
    assert.equal(normalizeB2bEmail("  Front.Desk+vip@Hotel.Example.VN "), "front.desk+vip@hotel.example.vn");
    assert.equal(normalizeB2bEmail("not-an-email"), null);
  });
});

describe("b2b csv", () => {
  it("parses BOM, quotes, vietnamese, semicolon, and flags issues", () => {
    const raw =
      "\uFEFFPavadinimas;El. paštas;Tipas;Kontaktas;Šaltinio tipas;Šaltinio nuoroda;Pirmoji atranka\n" +
      '"Khách sạn Biển Xanh";sales@fake-hotel-bien.example;hotel;Lễ tân;website;https://fake-hotel-bien.example;1\n' +
      "Cafe Mơ;bad-email;cafe;Bar;;https://example.com;\n" +
      "Dup One;dup@fake.example;hotel;;;;\n" +
      "Dup Two;dup@fake.example;hotel;;;;\n" +
      "Exists;exists@fake.example;hotel;;;;\n";

    const table = parseB2bCsv(raw);
    assert.equal(table[0]?.[0], "Pavadinimas");
    assert.ok(table.some((r) => r[0]?.includes("Khách sạn")));

    const preview = buildCsvPreview({
      raw,
      existingNormalizedEmails: new Set(["exists@fake.example"]),
    });

    assert.equal(preview.valid.length, 2);
    assert.equal(preview.valid[0]?.companyName, "Khách sạn Biển Xanh");
    assert.ok(preview.issues.some((i) => i.code === "invalid_email"));
    assert.ok(preview.issues.some((i) => i.code === "duplicate_in_file"));
    assert.ok(preview.issues.some((i) => i.code === "exists_in_db"));
  });

  it("neutralizes formula cells on export", () => {
    assert.equal(csvSafeCell("=CMD()"), "'=CMD()");
    assert.equal(csvSafeCell("+123"), "'+123");
  });
});

describe("b2b hotel intro template", () => {
  it("escapes company name and uses cid logo (no data: image)", () => {
    const rendered = renderHotelIntroVi({
      companyName: 'Test <script>Hotel</script> & Co',
      toEmail: "buyer@fake-hotel.example",
      useCidAssets: true,
    });
    assert.match(rendered.html, /Test &lt;script&gt;Hotel&lt;\/script&gt; &amp; Co/);
    assert.match(rendered.html, /cid:sf-wordmark/);
    assert.doesNotMatch(rendered.html, /data:image\//);
    assert.match(rendered.text, /Test <script>Hotel<\/script> & Co/);
    assert.match(rendered.html, /hủy đăng ký|hủy đăng ký tại đây/i);
    assert.equal(rendered.fromEmail, "info@sistersflowers.vn");
    assert.equal(rendered.replyToEmail, "info@sistersflowers.vn");
  });

  it("blocks empty company name", () => {
    assert.throws(() =>
      renderHotelIntroVi({ companyName: "  ", toEmail: "a@b.co" }),
    );
  });
});

describe("b2b config defaults", () => {
  it("keeps production send off and prefers mock adapter in tests", () => {
    const prevEnabled = process.env.B2B_EMAIL_ENABLED;
    const prevAdapter = process.env.B2B_MAIL_ADAPTER;
    delete process.env.B2B_EMAIL_ENABLED;
    delete process.env.B2B_MAIL_ADAPTER;
    assert.equal(b2bEmailSendingEnabled(), false);
    assert.equal(b2bMailAdapter(), "mock");
    process.env.B2B_MAIL_ADAPTER = "smtp";
    process.env.B2B_EMAIL_ENABLED = "0";
    assert.equal(b2bMailAdapter(), "smtp");
    assert.equal(b2bEmailSendingEnabled(), false);
    process.env.B2B_EMAIL_ENABLED = prevEnabled;
    process.env.B2B_MAIL_ADAPTER = prevAdapter;
  });
});

describe("b2b template registry", () => {
  it("lists hotel-intro without hardcoding only in campaign helpers", async () => {
    const { listB2bTemplates, getB2bTemplate } = await import(
      "@/lib/b2b/templates"
    );
    const list = listB2bTemplates();
    assert.ok(list.some((t) => t.key === "hotel-intro-vi" && t.version === 1));
    assert.ok(getB2bTemplate("hotel-intro-vi", 1));
    assert.equal(getB2bTemplate("missing", 1), null);
  });
});

describe("b2b interval safety", () => {
  it("keeps production minimum interval at 30s (tests use clock, not weaker rules)", async () => {
    const { B2B_MIN_INTERVAL_SECONDS, B2B_DEFAULT_INTERVAL_SECONDS } =
      await import("@/lib/b2b/types");
    assert.equal(B2B_MIN_INTERVAL_SECONDS, 30);
    assert.equal(B2B_DEFAULT_INTERVAL_SECONDS, 120);
    assert.ok(B2B_DEFAULT_INTERVAL_SECONDS >= B2B_MIN_INTERVAL_SECONDS);
  });
});

describe("b2b admin access", () => {
  it("is owner-only", () => {
    assert.equal(canAccessSection("owner", "b2bContacts"), true);
    assert.equal(canAccessSection("manager", "b2bContacts"), false);
    assert.equal(canAccessSection("florist", "b2bContacts"), false);
    assert.equal(canAccessSection("viewer", "b2bContacts"), false);
  });
});
