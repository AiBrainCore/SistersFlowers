/** Read standard Vietnamese e-invoice fields when the uploaded XML contains them. */
export function readExternalInvoiceXml(xml: string) {
  const clean = xml.replace(/<!--[\s\S]*?-->/g, "");
  const tag = (source: string, name: string) => {
    const match = source.match(
      new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${name}\\s*>`, "i"),
    );
    return match ? match[1].trim() : null;
  };
  const seller = tag(clean, "NBan");
  const totals = tag(clean, "TToan");
  const general = tag(clean, "TTChung");
  const totalRaw = totals ? tag(totals, "TgTTTBSo") : tag(clean, "TgTTTBSo");
  let total: number | null = null;
  if (totalRaw !== null) {
    if (!/^-?\d+(?:\.0+)?$/.test(totalRaw)) {
      return { invalidTotal: true, total: null, sellerTaxCode: null, number: null, series: null, date: null };
    }
    total = Number(totalRaw);
    if (!Number.isSafeInteger(total)) {
      return { invalidTotal: true, total: null, sellerTaxCode: null, number: null, series: null, date: null };
    }
  }
  return {
    invalidTotal: false,
    total,
    sellerTaxCode: seller ? tag(seller, "MST") : null,
    number: general ? tag(general, "SHDon") : null,
    series: general ? tag(general, "KHHDon") : null,
    date: general ? tag(general, "NLap") : null,
  };
}

export function sameInvoiceNumber(a: string, b: string) {
  const x = a.trim();
  const y = b.trim();
  if (/^\d+$/.test(x) && /^\d+$/.test(y)) {
    return x.replace(/^0+(?=\d)/, "") === y.replace(/^0+(?=\d)/, "");
  }
  return x.toUpperCase() === y.toUpperCase();
}
