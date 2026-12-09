// Reads California statutes from the Legislature's official bulk download
// (https://downloads.leginfo.legislature.ca.gov/), the same database leginfo.legislature.ca.gov shows.
// The full-session file pubinfo_<year>.zip (about 1.3 GB, refreshed weekly on Sundays) holds every code section.
// The server accepts byte ranges, so we read only the zip directory, the section table and the few sections we need
// (tens of MB, not the whole file).
import { inflateRawSync } from "node:zlib";

export const BASE = "https://downloads.leginfo.legislature.ca.gov/";
export const UA = "defensible-space-rules/0.1 (+https://github.com/lalunalalol/defensible-space-rules)";

export type Section = {
  law_code: string;
  section_num: string; // without trailing dot, e.g. "4291.3"
  effective_date: string; // YYYY-MM-DD
  history: string; // e.g. "Amended by Stats. 2025, Ch. 731, Sec. 3. (AB 1455) Effective October 13, 2025."
  active: boolean;
  xml: string;
  text: string; // "4291.3. <body> (<history>)", normalized
};

async function get(url: string, range?: [number, number]): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const headers: Record<string, string> = { "User-Agent": UA };
      if (range) headers.Range = `bytes=${range[0]}-${range[1]}`;
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      if (range && res.status !== 206) throw new Error(`${url}: server ignored the byte range`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
}

// The newest full-session file listed on the download index, e.g. pubinfo_2025.zip.
export async function latestSessionZip(): Promise<string> {
  const index = (await get(BASE)).toString("utf8");
  const years = [...index.matchAll(/pubinfo_(\d{4})\.zip/g)].map((m) => Number(m[1]));
  if (!years.length) throw new Error("no pubinfo_<year>.zip on the download index");
  return `${BASE}pubinfo_${Math.max(...years)}.zip`;
}

type Entry = { name: string; method: number; csize: number; offset: number };

// Minimal remote zip reader (supports Zip64, which this file needs: it has over 65,535 entries).
export class RemoteZip {
  private constructor(readonly url: string, readonly size: number, readonly lastModified: string, private entries: Map<string, Entry>) {}

  static async open(url: string): Promise<RemoteZip> {
    const head = await fetch(url, { method: "HEAD", headers: { "User-Agent": UA } });
    if (!head.ok) throw new Error(`${url}: HTTP ${head.status}`);
    const size = Number(head.headers.get("content-length"));
    const lastModified = head.headers.get("last-modified") ?? "";
    const tailLen = Math.min(size, 66_000);
    const tail = await get(url, [size - tailLen, size - 1]);
    const eocd = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (eocd < 0) throw new Error("zip end record not found");
    let cdSize = tail.readUInt32LE(eocd + 12);
    let cdOffset = tail.readUInt32LE(eocd + 16);
    const loc = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x06, 0x07]), eocd);
    if (loc >= 0) {
      const z64At = Number(tail.readBigUInt64LE(loc + 8));
      const z64 = await get(url, [z64At, z64At + 55]);
      if (z64.readUInt32LE(0) !== 0x06064b50) throw new Error("zip64 end record not found");
      cdSize = Number(z64.readBigUInt64LE(40));
      cdOffset = Number(z64.readBigUInt64LE(48));
    }
    const cd = await get(url, [cdOffset, cdOffset + cdSize - 1]);
    const entries = new Map<string, Entry>();
    for (let p = 0; p + 46 <= cd.length && cd.readUInt32LE(p) === 0x02014b50; ) {
      const method = cd.readUInt16LE(p + 10);
      let csize = cd.readUInt32LE(p + 20);
      let usize = cd.readUInt32LE(p + 24);
      const nlen = cd.readUInt16LE(p + 28), xlen = cd.readUInt16LE(p + 30), clen = cd.readUInt16LE(p + 32);
      let offset = cd.readUInt32LE(p + 42);
      const name = cd.toString("utf8", p + 46, p + 46 + nlen);
      // Zip64 extra field: 64-bit values replace those stored as 0xFFFFFFFF, in this order.
      for (let x = p + 46 + nlen; x + 4 <= p + 46 + nlen + xlen; ) {
        const id = cd.readUInt16LE(x), len = cd.readUInt16LE(x + 2);
        if (id === 0x0001) {
          let q = x + 4;
          if (usize === 0xffffffff) { usize = Number(cd.readBigUInt64LE(q)); q += 8; }
          if (csize === 0xffffffff) { csize = Number(cd.readBigUInt64LE(q)); q += 8; }
          if (offset === 0xffffffff) { offset = Number(cd.readBigUInt64LE(q)); }
        }
        x += 4 + len;
      }
      entries.set(name, { name, method, csize, offset });
      p += 46 + nlen + xlen + clen;
    }
    return new RemoteZip(url, size, lastModified, entries);
  }

  async read(name: string): Promise<Buffer> {
    const e = this.entries.get(name);
    if (!e) throw new Error(`${name} not in ${this.url}`);
    const local = await get(this.url, [e.offset, e.offset + 29]);
    const start = e.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
    const data = e.csize ? await get(this.url, [start, start + e.csize - 1]) : Buffer.alloc(0);
    if (e.method === 0) return data;
    if (e.method === 8) return inflateRawSync(data);
    throw new Error(`${name}: unsupported compression method ${e.method}`);
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

// The section body as plain text: tags become spaces, entities are decoded.
export function xmlToText(xml: string): string {
  return xml
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? m,
    );
}

const clean = (v: string) => v.replace(/^`|`$/g, "");

// Fetch the given sections ("PRC 4291", "GOV 51182.4", ...) from the bulk file.
export async function fetchSections(wanted: string[], zipUrl?: string) {
  const zip = await RemoteZip.open(zipUrl ?? (await latestSessionZip()));
  const want = new Set(wanted.map((w) => w.replace(/\.$/, "")));
  const table = (await zip.read("LAW_SECTION_TBL.dat")).toString("utf8");
  const found = new Map<string, Section>();
  for (const line of table.split("\n")) {
    const c = line.replace(/\r$/, "").split("\t");
    if (c.length < 16) continue;
    const key = `${clean(c[1])} ${clean(c[2]).replace(/\.$/, "")}`;
    if (!want.has(key)) continue;
    const active = clean(c[15]) === "Y";
    // Keep the active version if a section has more than one row.
    if (found.get(key)?.active && !active) continue;
    const xml = (await zip.read(clean(c[14]))).toString("utf8");
    const num = key.split(" ")[1];
    const history = clean(c[13]).replace(/\s+/g, " ").trim();
    const text = `${num}. ${xmlToText(xml)} (${history})`.normalize("NFC").replace(/\s+/g, " ").trim();
    found.set(key, { law_code: clean(c[1]), section_num: num, effective_date: clean(c[6]).slice(0, 10), history, active, xml, text });
  }
  return { zipUrl: zip.url, lastModified: zip.lastModified, sections: found };
}
