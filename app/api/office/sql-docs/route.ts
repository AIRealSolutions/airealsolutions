// The repository's SQL references (docs/*.sql), so the owner can copy one and paste it into the right database.
//   GET              list: [{ name, about, group, bytes }]
//   GET ?file=x.sql  one file: { name, about, group, sql }
// Owner only. Files are read from the deployment (next.config.ts traces docs/*.sql into this route).
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { errorResponse, HttpError } from "../../../lib/integrations/server";
import { requireOffice } from "../../../lib/office/server";

const DIR = path.join(process.cwd(), "docs");
const NAME = /^[\w.-]+\.sql$/;

/** The opening comment lines of a file: what it does and where it was applied. */
function about(sql: string): string {
  const lines: string[] = [];
  for (const l of sql.split("\n").slice(0, 12)) {
    if (!l.startsWith("--")) break;
    const t = l.replace(/^--\s?/, "").trim();
    if (t) lines.push(t);
  }
  return lines.slice(0, 4).join(" ").slice(0, 400);
}
const group = (name: string) => (name.startsWith("office-") ? "Office" : name.startsWith("factory-") ? "Factory" : name.startsWith("golfbuddy-") ? "Golf Buddy" : "Other");

export async function GET(request: Request) {
  try {
    await requireOffice(request);
    const file = new URL(request.url).searchParams.get("file");
    if (file) {
      if (!NAME.test(file)) throw new HttpError(400, "file must be a .sql file name from docs/.");
      const sql = await readFile(path.join(DIR, file), "utf8").catch(() => null);
      if (sql == null) throw new HttpError(404, `docs/${file} is not in this deployment.`);
      return Response.json({ name: file, about: about(sql), group: group(file), sql });
    }
    const names = (await readdir(DIR).catch(() => [] as string[])).filter((n) => NAME.test(n)).sort();
    const files = await Promise.all(names.map(async (name) => {
      const full = path.join(DIR, name);
      const [text, s] = await Promise.all([readFile(full, "utf8"), stat(full)]);
      return { name, about: about(text), group: group(name), bytes: s.size };
    }));
    return Response.json({ files });
  } catch (e) {
    return errorResponse(e);
  }
}
