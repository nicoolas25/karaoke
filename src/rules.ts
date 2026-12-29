/** Règles du choix des passages. Tout se modifie dans la page « Choix des passages ». */
export type Rules = {
  askedShare: number;
  askedMargin: number;
  heard: number;
  lineEnd: boolean;
  lineStart: boolean;
  oneLine: number;
  breath: number;
  skipped: number;
  startZone: number;
  startWeight: number;
  endZone: number;
  endWeight: number;
  fillers: boolean;
  replay: boolean;
  nearest: boolean;
  lead: number;
  intro: number;
  shown: number;
  reviewCount: number;
  reviewNew: number;
};

export const RULES: Rules = {
  askedShare: 50,
  askedMargin: 0,
  heard: 50,
  lineEnd: true,
  lineStart: false,
  oneLine: 3,
  breath: 3,
  skipped: 1,
  startZone: 8,
  startWeight: 10,
  endZone: 60,
  endWeight: 30,
  fillers: false,
  replay: false,
  nearest: true,
  lead: 0.25,
  intro: 30,
  shown: 4,
  reviewCount: 10,
  reviewNew: 3,
};

type Numbers = { [K in keyof Rules]: Rules[K] extends number ? K : never }[keyof Rules];
export type Field = { label: string; help: string } & (
  { key: Numbers; min: number; max: number; step?: number; unit: string } | { key: Exclude<keyof Rules, Numbers> }
);

type Section = { title: string; fields: Field[] };

/** Règles du choix des passages. */
export const SECTIONS: Section[] = [
  {
    title: "L'essentiel",
    fields: [
      {
        key: "askedShare",
        label: "Passages déjà demandés dans l'émission",
        help: "Part des tirages qui tombent sur l'un d'eux, quand il y en a. À 0 %, ils ne sont pas favorisés. À 100 %, les autres endroits sont écartés.",
        min: 0,
        max: 100,
        step: 5,
        unit: " %",
      },
      {
        key: "heard",
        label: "Paroles déjà chantées",
        help: "Un passage est écarté dès que cette part de ses mots a déjà été chantée plus tôt. À 0 %, tout doit être nouveau. À 100 %, tout est accepté.",
        min: 0,
        max: 100,
        step: 10,
        unit: " %",
      },
      {
        key: "lineEnd",
        label: "Finir avec une ligne",
        help: "Le dernier mot à trouver est le dernier d'une ligne. Les passages de l'émission font exception.",
      },
      {
        key: "lineStart",
        label: "Commencer avec une ligne",
        help: "Rien n'est chanté de la ligne avant la coupure. Les passages de l'émission font exception.",
      },
    ],
  },
  {
    title: "Préférences",
    fields: [
      {
        key: "oneLine",
        label: "Tenir sur une seule ligne",
        help: "Combien de fois plus de chances pour ces passages. À 1, aucune préférence.",
        min: 1,
        max: 10,
        unit: " ×",
      },
      {
        key: "breath",
        label: "Finir avant une respiration",
        help: "Combien de fois plus de chances quand une pause suit la ligne. À 1, aucune préférence.",
        min: 1,
        max: 10,
        unit: " ×",
      },
      {
        key: "askedMargin",
        label: "Longueur des passages de l'émission",
        help: "Accepte aussi ceux qui ont un peu plus ou un peu moins de mots que demandé.",
        min: 0,
        max: 5,
        unit: " mots d'écart",
      },
      {
        key: "nearest",
        label: "Couper au plus près",
        help: "Quand le moment choisi n'a aucun endroit possible, prendre le plus proche.",
      },
    ],
  },
  {
    title: "Position dans la chanson",
    fields: [
      {
        key: "skipped",
        label: "Premières lignes protégées",
        help: "Jamais de coupure sur ces lignes.",
        min: 0,
        max: 12,
        unit: "",
      },
      {
        key: "startZone",
        label: "Le début s'arrête à",
        help: "Partie de la chanson considérée comme le début.",
        min: 0,
        max: 50,
        unit: " %",
      },
      {
        key: "startWeight",
        label: "Chances au début",
        help: "Par rapport au milieu. À 0 %, jamais de coupure à cet endroit, sauf passage de l'émission.",
        min: 0,
        max: 200,
        step: 10,
        unit: " %",
      },
      {
        key: "endZone",
        label: "La fin commence à",
        help: "Partie de la chanson considérée comme la fin.",
        min: 50,
        max: 100,
        unit: " %",
      },
      {
        key: "endWeight",
        label: "Chances à la fin",
        help: "Par rapport au milieu. À 0 %, jamais de coupure à cet endroit, sauf passage de l'émission.",
        min: 0,
        max: 200,
        step: 10,
        unit: " %",
      },
    ],
  },
  {
    title: "Ce qui est accepté",
    fields: [
      { key: "fillers", label: "« La la la »", help: "Accepte les passages faits d'onomatopées ou d'un mot répété." },
      {
        key: "replay",
        label: "Passages déjà joués",
        help: "Accepte de retomber sur la même ligne d'une partie à l'autre.",
      },
    ],
  },
];

/** Pages de réglages. */
export type Topic = "coupure" | "deroulement" | "revision";
export const TOPICS: Record<Topic, { title: string; sections: Section[] }> = {
  coupure: { title: "Choix des passages", sections: SECTIONS },
  deroulement: {
    title: "Déroulement d'une partie",
    sections: [
  {
    title: "",
    fields: [
      {
        key: "lead",
        label: "Avance de la coupure",
        help: "La musique s'arrête un peu avant le premier mot. Augmentez si vous l'entendez.",
        min: 0,
        max: 2,
        step: 0.05,
        unit: " s",
      },
      {
        key: "intro",
        label: "Départ court",
        help: "Temps d'écoute avant la coupure quand vous ne partez pas du début.",
        min: 5,
        max: 90,
        step: 5,
        unit: " s",
      },
      {
        key: "shown",
        label: "Chanson entière : lignes affichées",
        help: "Lignes montrées avant de tout cacher. Sans changement, elles disparaissent là où l'émission coupe, si le wiki l'indique.",
        min: 0,
        max: 20,
        unit: "",
      },
    ],
  },
    ],
  },
  revision: {
    title: "Révision du jour",
    sections: [
  {
    title: "",
    fields: [
      {
        key: "reviewCount",
        label: "Passages à revoir par jour",
        help: "S'il y en a davantage, les moins sus passent d'abord et les autres attendent le lendemain.",
        min: 1,
        max: 50,
        unit: "",
      },
      {
        key: "reviewNew",
        label: "Nouvelles chansons par jour",
        help: "Des chansons que vous n'avez jamais jouées, les plus demandées dans l'émission depuis 2 ans.",
        min: 0,
        max: 20,
        unit: "",
      },
    ],
  },
    ],
  },
};

const fieldsOf = (topic: Topic) => TOPICS[topic].sections.flatMap((s) => s.fields);
const FIELDS = (Object.keys(TOPICS) as Topic[]).flatMap(fieldsOf);
const KEY = "regles";

/** Ne garde que les valeurs modifiées et valables. */
export function readRules(saved: Record<string, unknown>): Rules {
  const valid = FIELDS.filter((f) => {
    const value = saved[f.key];
    return "min" in f ? typeof value === "number" && value >= f.min && value <= f.max : typeof value === "boolean";
  });
  return { ...RULES, ...Object.fromEntries(valid.map((f) => [f.key, saved[f.key]])) };
}

export const loadRules = (): Rules => {
  try {
    return readRules(JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {});
  } catch {
    return RULES;
  }
};

const differ = (rules: Rules, fields: Field[]) => fields.map((f) => f.key).filter((key) => rules[key] !== RULES[key]);
export const changed = (rules: Rules) => differ(rules, FIELDS);
export const changedIn = (topic: Topic, rules: Rules) => differ(rules, fieldsOf(topic));
/** Remet une seule page à ses valeurs d'origine. */
export const reset = (topic: Topic, rules: Rules): Rules => ({
  ...rules,
  ...Object.fromEntries(fieldsOf(topic).map((f) => [f.key, RULES[f.key]])),
});

export function saveRules(rules: Rules) {
  const own = changed(rules).map((key) => [key, rules[key]]);
  if (own.length) localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(own)));
  else localStorage.removeItem(KEY);
}

/** La règle en vigueur, en français. */
export function summary(r: Rules): string[] {
  const shape =
    r.lineStart && r.lineEnd
      ? "des lignes entières"
      : r.lineEnd
        ? "des passages qui finissent avec une ligne"
        : r.lineStart
          ? "des passages qui commencent avec une ligne"
          : "des passages pris n'importe où";
  const likes = [r.oneLine > 1 && "tenir sur une seule ligne", r.breath > 1 && "finir avant une respiration"].filter(
    Boolean,
  );
  const zones = [
    r.startZone > 0 && r.startWeight !== 100 && `le début (${r.startWeight} % des chances du milieu)`,
    r.endZone < 100 && r.endWeight !== 100 && `la fin (${r.endWeight} %)`,
  ].filter(Boolean);
  return [
    `Je cherche ${shape}${r.skipped ? `, après ${r.skipped > 1 ? `les ${r.skipped} premières lignes` : "la première ligne"}` : ""}.`,
    r.heard === 100
      ? "Les paroles déjà chantées plus tôt sont acceptées."
      : r.heard === 0
        ? "Tous les mots doivent être nouveaux."
        : `J'écarte un passage si ${r.heard} % de ses mots ont déjà été chantés.`,
    r.askedShare === 0
      ? "Les passages de l'émission ne sont pas favorisés."
      : r.askedShare === 100
        ? "Si l'émission a déjà demandé un passage de cette longueur, je ne prends que ceux-là."
        : `Dans ${r.askedShare} % des tirages, je prends un passage déjà demandé dans l'émission, s'il y en a.`,
    ...(likes.length ? [`Je préfère ${likes.join(" et ")}.`] : []),
    ...(zones.length ? [`J'ajuste les chances pour ${zones.join(" et ")}.`] : []),
  ];
}
