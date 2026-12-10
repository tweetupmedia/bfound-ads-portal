// Intake schema for the befound ads portal.
// One source of truth: the wizard renders from it and the API validates against it.

export type FieldType =
  | "text"
  | "email"
  | "tel"
  | "url"
  | "number"
  | "date"
  | "textarea"
  | "select"
  | "multiselect";

export interface Field {
  id: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: string[];
  /** Only show this field when another field has one of these values. */
  showIf?: { field: string; oneOf: string[] };
}

export interface Step {
  id: string;
  title: string;
  intro: string;
  fields: Field[];
}

export const INDUSTRIES = [
  "Interior design / architecture",
  "Home services (cleaning, repair, renovation)",
  "Real estate",
  "Healthcare / clinic / dental",
  "Legal / accounting / professional services",
  "Education / coaching / courses",
  "E-commerce / online store",
  "SaaS / B2B software",
  "Restaurant / hospitality / travel",
  "Fitness / beauty / wellness",
  "Automotive",
  "Other",
];

export const STEPS: Step[] = [
  {
    id: "business",
    title: "Your business",
    intro: "Tell us who you are. We scan your website to learn your services and tone.",
    fields: [
      { id: "businessName", label: "Business name", type: "text", required: true },
      {
        id: "website",
        label: "Website",
        type: "url",
        required: true,
        placeholder: "https://example.com",
      },
      { id: "industry", label: "Industry", type: "select", required: true, options: INDUSTRIES },
      {
        id: "industryOther",
        label: "Describe your industry",
        type: "text",
        required: true,
        showIf: { field: "industry", oneOf: ["Other"] },
      },
      {
        id: "description",
        label: "What does your business do?",
        type: "textarea",
        required: true,
        placeholder: "In two or three sentences, what you sell and who you sell it to.",
      },
      { id: "contactName", label: "Your name", type: "text", required: true },
      { id: "contactEmail", label: "Email", type: "email", required: true },
      { id: "contactPhone", label: "Phone / WhatsApp", type: "tel" },
    ],
  },
  {
    id: "audience",
    title: "Customers and area",
    intro: "Who should see your ads, and where.",
    fields: [
      {
        id: "customerType",
        label: "Who are your customers?",
        type: "select",
        required: true,
        options: ["Consumers (B2C)", "Businesses (B2B)", "Both"],
      },
      {
        id: "serviceArea",
        label: "Where do you serve customers?",
        type: "select",
        required: true,
        options: [
          "Local (one city or area)",
          "Regional (several cities / a state)",
          "Nationwide",
          "International",
        ],
      },
      {
        id: "locations",
        label: "Target locations",
        type: "textarea",
        required: true,
        placeholder: "e.g. Dubai Marina, JBR and Palm Jumeirah. Or: UAE and Saudi Arabia.",
      },
      {
        id: "radiusKm",
        label: "Radius around your location (km)",
        type: "number",
        placeholder: "e.g. 20",
        showIf: { field: "serviceArea", oneOf: ["Local (one city or area)"] },
      },
      {
        id: "idealCustomer",
        label: "Describe your ideal customer",
        type: "textarea",
        required: true,
        placeholder:
          "e.g. Homeowners aged 30 to 55 who just bought a villa and want a full interior fit-out.",
        help: "For B2B: job titles, company size and industries you sell to.",
      },
      {
        id: "ageRange",
        label: "Age range",
        type: "select",
        options: ["18-24", "25-34", "35-44", "45-54", "55-64", "65+", "25-54", "All ages"],
      },
      { id: "gender", label: "Gender", type: "select", options: ["All", "Mostly women", "Mostly men"] },
      {
        id: "languages",
        label: "Languages your customers speak",
        type: "text",
        placeholder: "e.g. English, Arabic",
      },
    ],
  },
  {
    id: "offer",
    title: "Offer",
    intro: "What we should advertise, and why people should pick you.",
    fields: [
      {
        id: "services",
        label: "Services or products to promote",
        type: "textarea",
        required: true,
        placeholder: "List the main ones, most important first.",
      },
      {
        id: "usp",
        label: "Why do customers choose you?",
        type: "textarea",
        required: true,
        placeholder: "Awards, years of experience, price, speed, guarantees, reviews...",
      },
      {
        id: "offerPromo",
        label: "Any offer or call to action?",
        type: "text",
        placeholder: "e.g. Free design consultation, 10% off first order",
      },
      {
        id: "avgSaleValue",
        label: "Average value of one customer (in your currency)",
        type: "text",
        placeholder: "e.g. AED 25,000 per project",
      },
      {
        id: "competitors",
        label: "Main competitors (names or websites)",
        type: "textarea",
      },
    ],
  },
  {
    id: "goals",
    title: "Goals and budget",
    intro: "How we will measure success.",
    fields: [
      {
        id: "primaryGoal",
        label: "Main goal",
        type: "select",
        required: true,
        options: [
          "Leads (form fills)",
          "Phone calls / WhatsApp messages",
          "Online sales",
          "Store or showroom visits",
          "App installs",
          "Brand awareness",
        ],
      },
      {
        id: "platforms",
        label: "Platforms",
        type: "select",
        required: true,
        options: ["Recommend for me", "Google Ads and Meta Ads", "Google Ads only", "Meta Ads only"],
      },
      {
        id: "monthlyBudget",
        label: "Monthly ad budget",
        type: "text",
        required: true,
        placeholder: "e.g. USD 3,000",
        help: "Ad spend only, paid directly to Google and Meta.",
      },
      {
        id: "monthlyLeadTarget",
        label: "Leads or sales you want per month",
        type: "number",
      },
      {
        id: "targetCpl",
        label: "Target cost per lead",
        type: "text",
        placeholder: "e.g. USD 40",
        showIf: {
          field: "primaryGoal",
          oneOf: ["Leads (form fills)", "Phone calls / WhatsApp messages", "Store or showroom visits"],
        },
      },
      {
        id: "targetRoas",
        label: "Target ROAS",
        type: "text",
        placeholder: "e.g. 4x",
        showIf: { field: "primaryGoal", oneOf: ["Online sales"] },
      },
      { id: "startDate", label: "When should ads go live?", type: "date" },
    ],
  },
  {
    id: "assets",
    title: "What you already have",
    intro: "Don't worry if you have none of this. We set up whatever is missing.",
    fields: [
      {
        id: "googleAdsAccount",
        label: "Google Ads account",
        type: "select",
        required: true,
        options: ["Yes, running ads now", "Yes, but not running", "No", "Not sure"],
      },
      {
        id: "googleAdsId",
        label: "Google Ads customer ID",
        type: "text",
        placeholder: "123-456-7890",
        showIf: { field: "googleAdsAccount", oneOf: ["Yes, running ads now", "Yes, but not running"] },
      },
      {
        id: "metaAccount",
        label: "Meta (Facebook / Instagram) ad account",
        type: "select",
        required: true,
        options: ["Yes, running ads now", "Yes, but not running", "No", "Not sure"],
      },
      {
        id: "metaAdAccountId",
        label: "Meta ad account ID",
        type: "text",
        placeholder: "act_1234567890",
        showIf: { field: "metaAccount", oneOf: ["Yes, running ads now", "Yes, but not running"] },
      },
      {
        id: "tracking",
        label: "Tracking installed on your website",
        type: "multiselect",
        options: [
          "Google Analytics 4",
          "Google Tag / Tag Manager",
          "Meta Pixel",
          "Call tracking",
          "CRM (HubSpot, Zoho, etc.)",
          "None",
          "Not sure",
        ],
      },
      {
        id: "creatives",
        label: "Creative assets you can share",
        type: "multiselect",
        options: [
          "Logo",
          "Brand guidelines",
          "Photos of work / products",
          "Videos",
          "Existing ad creatives",
          "Customer reviews / testimonials",
          "None yet",
        ],
      },
      {
        id: "landingPage",
        label: "Page ads should send people to (if not your homepage)",
        type: "url",
        placeholder: "https://example.com/contact",
      },
      {
        id: "pastResults",
        label: "Past ad results or lessons learned",
        type: "textarea",
        placeholder: "What worked, what didn't, typical cost per lead...",
      },
    ],
  },
];

export type IntakeData = Record<string, string | string[]>;

export function isVisible(field: Field, data: IntakeData): boolean {
  if (!field.showIf) return true;
  const v = data[field.showIf.field];
  return typeof v === "string" && field.showIf.oneOf.includes(v);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeUrl(v: string): string {
  const t = v.trim();
  if (!t) return t;
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

function fieldError(field: Field, raw: string | string[] | undefined): string | null {
  const empty = raw === undefined || (Array.isArray(raw) ? raw.length === 0 : raw.trim() === "");
  if (empty) return field.required ? "Required" : null;
  if (Array.isArray(raw)) {
    if (field.type !== "multiselect") return "Invalid value";
    return raw.every((r) => field.options?.includes(r)) ? null : "Invalid option";
  }
  const v = raw.trim();
  if (v.length > 4000) return "Too long";
  switch (field.type) {
    case "email":
      return EMAIL_RE.test(v) ? null : "Enter a valid email";
    case "url":
      try {
        const u = new URL(normalizeUrl(v));
        return u.hostname.includes(".") ? null : "Enter a valid web address";
      } catch {
        return "Enter a valid web address";
      }
    case "number":
      return Number.isFinite(Number(v)) && Number(v) >= 0 ? null : "Enter a number";
    case "select":
      return field.options?.includes(v) ? null : "Pick an option";
    case "multiselect":
      return "Invalid value";
    default:
      return null;
  }
}

export function validateStep(step: Step, data: IntakeData): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of step.fields) {
    if (!isVisible(f, data)) continue;
    const e = fieldError(f, data[f.id]);
    if (e) errors[f.id] = e;
  }
  return errors;
}

/** Validate a full submission and return only known, visible fields. */
export function cleanSubmission(input: unknown): { data: IntakeData; errors: Record<string, string> } {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const data: IntakeData = {};
  for (const step of STEPS) {
    for (const f of step.fields) {
      const v = src[f.id];
      if (typeof v === "string") data[f.id] = v.trim();
      else if (Array.isArray(v)) data[f.id] = v.filter((x): x is string => typeof x === "string");
    }
  }
  const errors: Record<string, string> = {};
  for (const step of STEPS) Object.assign(errors, validateStep(step, data));
  // Drop fields hidden by conditions, normalize URLs.
  for (const step of STEPS) {
    for (const f of step.fields) {
      if (!isVisible(f, data)) delete data[f.id];
      else if (f.type === "url" && typeof data[f.id] === "string" && data[f.id])
        data[f.id] = normalizeUrl(data[f.id] as string);
    }
  }
  return { data, errors };
}
