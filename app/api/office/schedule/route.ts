// Google Calendar for the Office calendar.
// GET ?start=YYYY-MM-DD[&end=YYYY-MM-DD] (end exclusive, default start+7, at most 62 days) as a signed-in admin.
// POST { summary, date, start: "HH:MM", end: "HH:MM", location?, description? } creates an event in the Office time zone.
// PATCH { id, date, start, end, endDate?, notify? } moves a timed event; { id, allDay: true, date, days, notify? } an all-day one.
import { createEvent, listEventsBetween, moveEvent } from "../../../lib/integrations/google";
import { errorResponse, HttpError, readJson } from "../../../lib/integrations/server";
import { addDays, localTime, officeDate, tzOffset, requireOffice, WORK, OFFICE_TZ } from "../../../lib/office/server";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

export async function GET(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const params = new URL(request.url).searchParams;
    const start = params.get("start") || officeDate();
    if (!DATE.test(start)) throw new HttpError(400, "start must look like 2026-11-23.");
    const end = params.get("end") || addDays(start, 7);
    if (!DATE.test(end) || end <= start) throw new HttpError(400, "end must be a date after start.");
    if (end > addDays(start, 62)) throw new HttpError(400, "Ask for at most 62 days at a time.");
    try {
      const raw = await listEventsBetween(user, `${start}T00:00:00${tzOffset(start)}`, `${end}T00:00:00${tzOffset(end)}`, 500);
      const events = raw.map((e) => {
        const allDay = !e.start.includes("T");
        const day = allDay ? e.start.slice(0, 10) : officeDate(new Date(e.start));
        // All-day events end on an exclusive date; timed events end on the day of their end instant.
        const endDay = allDay ? addDays(e.end.slice(0, 10) || day, -1) : officeDate(new Date(e.end || e.start));
        return {
          id: e.id, day, endDay: endDay < day ? day : endDay, summary: e.summary, allDay,
          start: allDay ? "" : localTime(e.start), end: allDay ? "" : localTime(e.end || e.start),
          htmlLink: e.htmlLink, location: e.location || null, guests: e.guests || 0,
        };
      });
      return Response.json({ events, note: null });
    } catch (e) {
      return Response.json({ events: [], note: e instanceof HttpError ? e.message : "Google Calendar could not be read." });
    }
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const body = await readJson<{ summary?: string; date?: string; start?: string; end?: string; location?: string; description?: string }>(request);
    const date = String(body.date || "");
    const start = String(body.start || "");
    const end = String(body.end || "");
    if (!DATE.test(date) || !TIME.test(start) || !TIME.test(end)) throw new HttpError(400, "Give a date (2026-11-23) and start/end times (09:30).");
    const event = await createEvent(user, {
      summary: String(body.summary || ""),
      start: `${date}T${start}`,
      end: `${date}T${end}`,
      timeZone: OFFICE_TZ,
      location: body.location,
      description: body.description,
    });
    return Response.json({ event });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const body = await readJson<{ id?: string; date?: string; start?: string; end?: string; endDate?: string; allDay?: boolean; days?: number; notify?: boolean }>(request);
    const id = String(body.id || "");
    const date = String(body.date || "");
    if (!id) throw new HttpError(400, "Which event? Give its id.");
    if (!DATE.test(date)) throw new HttpError(400, "date must look like 2026-11-23.");
    const notify = body.notify === true;
    if (body.allDay) {
      const days = Math.min(Math.max(Math.round(Number(body.days) || 1), 1), 366);
      return Response.json({ event: await moveEvent(user, id, { startDate: date, endDate: addDays(date, days) }, notify) });
    }
    const start = String(body.start || "");
    const end = String(body.end || "");
    const endDate = body.endDate ? String(body.endDate) : date;
    if (!TIME.test(start) || !TIME.test(end) || !DATE.test(endDate)) throw new HttpError(400, "Give start/end times like 09:30.");
    return Response.json({ event: await moveEvent(user, id, { start: `${date}T${start}`, end: `${endDate}T${end}`, timeZone: OFFICE_TZ }, notify) });
  } catch (e) {
    return errorResponse(e);
  }
}
