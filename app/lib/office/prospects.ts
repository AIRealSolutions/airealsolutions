// Server-only helpers for the Prospect Scout: where a photo was taken.
// The phone's GPS position becomes a street address (OpenStreetMap Nominatim) and a short list of named businesses
// within about 80 meters (OpenStreetMap Overpass), so the AI can match a storefront to a real place.
// Both calls are best-effort with short timeouts: if they fail, the scout carries on without them.

export type PlaceGuess = {
  lat: number;
  lng: number;
  accuracy_m: number | null;
  address: { street: string; city: string; state: string; zip: string; display: string } | null;
  nearby: { name: string; kind: string; distance_m: number; phone: string; website: string; street: string }[];
};

const UA = "AIRealSolutionsOffice/1.0 (prospect scout)";
const STATES: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA",
  Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD",
  Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH",
  "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT",
  Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY", "District of Columbia": "DC",
};

export function validCoords(lat: unknown, lng: unknown): lat is number {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

function meters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat), dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

async function reverse(lat: number, lng: number): Promise<PlaceGuess["address"]> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lng}`, {
      headers: { "User-Agent": UA, "Accept-Language": "en-US" },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!r.ok) return null;
    const d = (await r.json()) as { display_name?: string; address?: Record<string, string> };
    const a = d.address ?? {};
    const street = [a.house_number, a.road].filter(Boolean).join(" ");
    return {
      street,
      city: a.city || a.town || a.village || a.hamlet || a.suburb || "",
      state: STATES[a.state ?? ""] || a.state || "",
      zip: (a.postcode || "").slice(0, 10),
      display: (d.display_name || "").slice(0, 300),
    };
  } catch {
    return null;
  }
}

async function nearby(lat: number, lng: number): Promise<PlaceGuess["nearby"]> {
  const q = `[out:json][timeout:6];(nwr(around:80,${lat},${lng})["name"]["shop"];nwr(around:80,${lat},${lng})["name"]["amenity"];nwr(around:80,${lat},${lng})["name"]["office"];nwr(around:80,${lat},${lng})["name"]["craft"];nwr(around:80,${lat},${lng})["name"]["healthcare"];nwr(around:80,${lat},${lng})["name"]["tourism"];nwr(around:80,${lat},${lng})["name"]["leisure"]);out center 25;`;
  try {
    const r = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(q)}`,
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    if (!r.ok) return [];
    const d = (await r.json()) as { elements?: { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
    const seen = new Set<string>();
    return (d.elements ?? [])
      .map((e) => {
        const t = e.tags ?? {};
        const pLat = e.lat ?? e.center?.lat ?? lat, pLng = e.lon ?? e.center?.lon ?? lng;
        return {
          name: (t.name || "").slice(0, 120),
          kind: (t.shop || t.amenity || t.office || t.craft || t.healthcare || t.tourism || t.leisure || "").replace(/_/g, " ").slice(0, 60),
          distance_m: meters(lat, lng, pLat, pLng),
          phone: (t.phone || t["contact:phone"] || "").slice(0, 40),
          website: (t.website || t["contact:website"] || "").slice(0, 200),
          street: [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ").slice(0, 120),
        };
      })
      .filter((p) => p.name && !seen.has(p.name) && seen.add(p.name))
      .sort((a, b) => a.distance_m - b.distance_m)
      .slice(0, 12);
  } catch {
    return [];
  }
}

/** Address and nearby businesses for a GPS fix. Never throws. */
export async function placeFor(lat: number, lng: number, accuracy: number | null): Promise<PlaceGuess> {
  const [address, places] = await Promise.all([reverse(lat, lng), nearby(lat, lng)]);
  return { lat, lng, accuracy_m: accuracy != null && Number.isFinite(accuracy) ? Math.round(accuracy) : null, address, nearby: places };
}
