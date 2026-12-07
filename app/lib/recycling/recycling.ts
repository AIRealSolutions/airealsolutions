// Recycling & scrap industry content used by the onboarding wizard, the template Site Spec and the opportunity snapshot.
// Plain data, safe for the browser.

export type Option = { value: string; label: string; hint?: string };

export const FACILITY_TYPES: Option[] = [
  { value: "scrap_metal", label: "Scrap metal yard", hint: "Ferrous and non-ferrous buying" },
  { value: "auto_salvage", label: "Auto salvage / car buying", hint: "End-of-life vehicles, parts" },
  { value: "cd_recycling", label: "C&D recycling", hint: "Concrete, wood, roofing, mixed debris" },
  { value: "e_waste", label: "E-waste recycler", hint: "Computers, electronics, batteries" },
  { value: "fiber_plastics", label: "Paper & plastics", hint: "OCC, mixed paper, bottles, film" },
  { value: "drop_off", label: "Drop-off / convenience center", hint: "Public or municipal drop-off" },
];

export type Material = {
  key: string;
  label: string;
  group: "Non-ferrous" | "Ferrous" | "Vehicles & appliances" | "Batteries & electronics" | "Paper & plastics" | "Construction";
  unit: "lb" | "ton" | "each";
  demoPrice: string; // placeholder shown in the preview, clearly marked as demo
  prep: string;
};

export const MATERIALS: Material[] = [
  { key: "copper_1", label: "#1 bare bright copper", group: "Non-ferrous", unit: "lb", demoPrice: "$3.40", prep: "Clean, unalloyed, no solder, paint or insulation." },
  { key: "copper_2", label: "#2 copper", group: "Non-ferrous", unit: "lb", demoPrice: "$3.05", prep: "Remove fittings and brass; light solder and paint are fine." },
  { key: "insulated_wire", label: "Insulated copper wire", group: "Non-ferrous", unit: "lb", demoPrice: "$1.10", prep: "Cut off plugs and attachments; no burned wire." },
  { key: "brass", label: "Yellow brass", group: "Non-ferrous", unit: "lb", demoPrice: "$2.10", prep: "Remove steel and plastic parts." },
  { key: "cans", label: "Aluminum cans", group: "Non-ferrous", unit: "lb", demoPrice: "$0.45", prep: "Empty and dry; bags are fine." },
  { key: "aluminum_sheet", label: "Aluminum sheet & extrusion", group: "Non-ferrous", unit: "lb", demoPrice: "$0.55", prep: "No steel, plastic or rubber attached." },
  { key: "cast_aluminum", label: "Cast aluminum", group: "Non-ferrous", unit: "lb", demoPrice: "$0.40", prep: "Drain oil; remove steel bolts where possible." },
  { key: "stainless", label: "Stainless steel", group: "Non-ferrous", unit: "lb", demoPrice: "$0.35", prep: "Non-magnetic 304/316; no attachments." },
  { key: "light_iron", label: "Light iron / sheet", group: "Ferrous", unit: "ton", demoPrice: "$120", prep: "No dirt, wood or large amounts of plastic." },
  { key: "heavy_melt", label: "Heavy melting steel", group: "Ferrous", unit: "ton", demoPrice: "$165", prep: "1/4\" and thicker; cut to under 5 feet." },
  { key: "cast_iron", label: "Cast iron", group: "Ferrous", unit: "ton", demoPrice: "$160", prep: "Tubs, radiators, engine blocks drained of fluids." },
  { key: "cars", label: "Cars & trucks", group: "Vehicles & appliances", unit: "ton", demoPrice: "$140", prep: "Title required. Drain fuel; remove mercury switches; 5 tires max, on rims." },
  { key: "white_goods", label: "Appliances (white goods)", group: "Vehicles & appliances", unit: "ton", demoPrice: "$100", prep: "Refrigerant must be evacuated with certification." },
  { key: "catalytic_converters", label: "Catalytic converters", group: "Vehicles & appliances", unit: "each", demoPrice: "Call", prep: "Sold only with ID and proof of ownership as state law requires." },
  { key: "lead_batteries", label: "Lead-acid batteries", group: "Batteries & electronics", unit: "lb", demoPrice: "$0.20", prep: "Not cracked or leaking; keep upright and separate." },
  { key: "e_scrap", label: "Computers & electronics", group: "Batteries & electronics", unit: "lb", demoPrice: "$0.15", prep: "Towers, laptops, servers. Ask about monitors and TVs." },
  { key: "occ", label: "Cardboard (OCC)", group: "Paper & plastics", unit: "ton", demoPrice: "$60", prep: "Flattened, dry, no wax-coated boxes." },
  { key: "mixed_paper", label: "Mixed paper", group: "Paper & plastics", unit: "ton", demoPrice: "$25", prep: "Dry; no food waste or tissue." },
  { key: "pet_hdpe", label: "Plastic bottles (PET/HDPE)", group: "Paper & plastics", unit: "lb", demoPrice: "$0.05", prep: "Empty; caps on is fine." },
  { key: "concrete", label: "Concrete & block", group: "Construction", unit: "ton", demoPrice: "Fee", prep: "Rebar is fine; no trash or wood." },
  { key: "wood", label: "Clean wood & pallets", group: "Construction", unit: "ton", demoPrice: "Fee", prep: "Unpainted, untreated." },
  { key: "shingles", label: "Asphalt shingles", group: "Construction", unit: "ton", demoPrice: "Fee", prep: "Tear-off shingles only; minimal nails and paper are fine." },
];

export const NEVER_ACCEPTED = [
  "Stolen or unlawfully obtained items",
  "Radioactive material",
  "PCB-containing items (old ballasts, capacitors)",
  "Sealed or pressurized tanks that have not been cut open and cleaned",
  "Free-flowing liquids: oil, fuel, coolant, solvents",
];

export const SERVICES: Option[] = [
  { value: "containers", label: "Roll-off / container service" },
  { value: "pickup", label: "Pickup for large loads" },
  { value: "car_buying", label: "We buy cars" },
  { value: "demolition", label: "Demolition & cleanouts" },
  { value: "tank_removal", label: "Tank removal" },
  { value: "commercial_accounts", label: "Commercial / industrial accounts" },
  { value: "shredding", label: "Document or e-waste destruction" },
  { value: "brokering", label: "Metal brokering" },
];

export const PROCESSED_OUTPUTS: Option[] = [
  { value: "sorted_grades", label: "Sorted non-ferrous grades" },
  { value: "baled", label: "Baled material" },
  { value: "sheared", label: "Sheared / prepared steel" },
  { value: "shredded", label: "Shredded steel" },
  { value: "flattened_cars", label: "Flattened car bodies" },
  { value: "fiber_bales", label: "Fiber or plastic bales" },
  { value: "aggregate", label: "Crushed concrete / aggregate" },
];

export const WEBSITE_STATUS: Option[] = [
  { value: "none", label: "No website" },
  { value: "outdated", label: "Outdated or hard to update" },
  { value: "basic", label: "Basic site, no prices" },
  { value: "good", label: "Good site, prices posted" },
];

export const ACCOUNTING_TOOLS: Option[] = [
  { value: "paper", label: "Paper / spreadsheet" },
  { value: "quickbooks", label: "QuickBooks" },
  { value: "scrap_software", label: "Scrap-yard software (scale + books)" },
  { value: "accountant", label: "Outside accountant handles it" },
  { value: "other", label: "Something else" },
];

export const CRM_TOOLS: Option[] = [
  { value: "none", label: "Nothing — it's in our heads" },
  { value: "spreadsheet", label: "Spreadsheet or notebook" },
  { value: "scale_software", label: "Customer list in scale software" },
  { value: "crm", label: "A CRM (HubSpot, Salesforce, etc.)" },
];

export const SOCIAL_CHANNELS: Option[] = [
  { value: "facebook", label: "Facebook" },
  { value: "google_business", label: "Google Business Profile" },
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "nextdoor", label: "Nextdoor" },
];

export const HEADACHES: Option[] = [
  { value: "phone_calls", label: "Phones ring all day with \"what's copper today?\"" },
  { value: "turned_away", label: "Customers show up with loads we can't take" },
  { value: "scale_lines", label: "Long lines at the scale house" },
  { value: "paperwork", label: "Seller ID and record-keeping paperwork" },
  { value: "container_tracking", label: "Losing track of containers and pickups" },
  { value: "buyer_prices", label: "Not sure we get the best price from buyers" },
  { value: "margins", label: "Margins squeezed when markets move" },
  { value: "slow_season", label: "Slow walk-in traffic" },
  { value: "books", label: "Books are behind" },
];

export const GOALS: Option[] = [
  { value: "more_walk_ins", label: "More walk-in sellers" },
  { value: "commercial_accounts", label: "More commercial & contractor accounts" },
  { value: "container_growth", label: "Grow container service" },
  { value: "better_buyers", label: "Better prices for what we ship" },
  { value: "faster_scale", label: "Faster scale house" },
  { value: "fewer_calls", label: "Fewer repetitive phone calls" },
  { value: "clean_books", label: "Clean, current books" },
  { value: "community", label: "Stronger local reputation" },
];

export const TIMELINES: Option[] = [
  { value: "asap", label: "As soon as possible" },
  { value: "30_days", label: "Within 30 days" },
  { value: "quarter", label: "This quarter" },
  { value: "exploring", label: "Just exploring" },
];

export const MODEL_PREFERENCES: Option[] = [
  { value: "economy", label: "Economy", hint: "Fastest, lowest credit use (Claude Haiku / GPT-6 Luna)" },
  { value: "balanced", label: "Balanced", hint: "Recommended (Claude Sonnet / GPT-6 Sol)" },
  { value: "max", label: "Maximum quality", hint: "Best results on hard work (Claude Opus / GPT-6 Astra)" },
];

export const TONES: Option[] = [
  { value: "friendly", label: "Friendly & local" },
  { value: "professional", label: "Professional" },
  { value: "straight", label: "Straight-talking" },
];

export const labelOf = (list: Option[], value: string) => list.find((o) => o.value === value)?.label ?? value;
export const materialOf = (key: string) => MATERIALS.find((m) => m.key === key);
