import ItemDesk, { type ItemKind } from "./ItemDesk";

export const metadata = { title: "Schedule item" };

const KINDS: ItemKind[] = ["task", "reminder", "block", "event"];

// One schedule item opened up: its details, a checklist, an AI agent scoped to it, and links that help finish it.
// /office/schedule/task/<id>, /reminder/<id>, /block/<id>, /event/<id>?s=…&d=…&st=…&en=…&loc=…&link=…
export default async function Page({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const k = (KINDS as string[]).includes(kind) ? (kind as ItemKind) : "task";
  return <ItemDesk kind={k} id={decodeURIComponent(id)} />;
}
