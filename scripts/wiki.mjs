// Lit les grilles de l'émission dans les pages mensuelles du wiki Fandom NOPLP (CC BY-SA), par l'API et à petit rythme.
const API = "https://n-oubliez-pas-les-paroles.fandom.com/fr/api.php";
const MONTHS = "Janvier Février Mars Avril Mai Juin Juillet Août Septembre Octobre Novembre Décembre".split(" ");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

export async function api(params) {
  const results = [];
  let next = {};
  do {
    const query = new URLSearchParams({ action: "query", format: "json", formatversion: 2, ...params, ...next });
    let res;
    for (let attempt = 1; !res?.ok && attempt <= 3; attempt++) {
      await wait(attempt === 1 ? 1000 : 10000);
      res = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(30000) }).catch(() => null);
    }
    if (!res?.ok) throw new Error(`Wiki indisponible : ${res?.status}`);
    const data = await res.json();
    if (data.error) throw new Error(`Wiki : ${data.error.info}`);
    results.push(data.query ?? {});
    next = data.continue;
  } while (next);
  return results;
}

// Texte des pages, ou seulement leur introduction (sans les paroles) : { titre: texte }.
export async function read(titles, intro = false) {
  const pages = {};
  const params = { prop: "revisions", rvprop: "content", rvslots: "main", ...(intro && { rvsection: 0 }) };
  for (const some of chunks(titles, 20))
    for (const part of await api({ ...params, titles: some.join("|") }))
      for (const page of part.pages ?? []) if (page.revisions) pages[page.title] = page.revisions[0].slots.main.content;
  return pages;
}

const upper = (page) => page[0].toUpperCase() + page.slice(1);

// Titre actuel de chaque page, redirections suivies, ou null si elle n'existe pas : fonction titre → titre.
export async function resolver(links) {
  const moved = {};
  const exists = new Set();
  for (const some of chunks([...new Set(links.map(upper))], 50))
    for (const part of await api({ titles: some.join("|"), redirects: 1 })) {
      for (const { from, to } of [...(part.normalized ?? []), ...(part.redirects ?? [])]) moved[from] = to;
      for (const page of part.pages ?? []) if (!page.missing && !page.invalid) exists.add(page.title);
    }
  return (link) => {
    let page = upper(link);
    for (let i = 0; i < 3 && moved[page]; i++) page = moved[page];
    return exists.has(page) ? page : null;
  };
}

export const plain = (text) =>
  text
    .replace(/\{\{décennie\|(?:les )?(?:années )?(\d+)[^}]*\}\}/gi, "Années $1")
    .replace(/\{\{[^|}]+\|([^|}]+)[^}]*\}\}/g, "$1")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[https?:\S+ ([^\]]*)\]/g, "$1")
    .replace(/\[\[:?(?:Catégorie:)?(?:[^|\]]*\|)?/g, "")
    .replace(/<[^>]+>|'{2,}/g, "")
    .replace(/^\s*Thème [A-F] ?: ?/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:les )?années (?:19(?=\d0))?(\d+)$/i, "Années $1");
const linksIn = (text) =>
  [...text.matchAll(/\[\[(?!:)([^\]|#]+)[^\]]*\]\]/g)].map((l) => l[1].replace(/_/g, " ").trim());
// Dans le nouveau modèle, une case contient un titre, parfois entre crochets, ou rien.
const cell = (text) => linksIn(text)[0] ?? (/^(xxx|non .*|\?*)$/i.test(plain(text)) ? null : plain(text));

// Manches de depuis (« AAAA-MM ») à aujourd'hui : { date, label, theme, links }.
// label : « 50 points », « 500 € », « Même chanson », « Maestro » ou un autre nom de manche.
export async function rounds(since) {
  const today = new Date().toISOString().slice(0, 10);
  const months = [];
  for (
    let [y, m] = since.split("-").map(Number);
    `${y}-${String(m).padStart(2, "0")}` <= today.slice(0, 7);
    m === 12 ? (y++, (m = 1)) : m++
  )
    months.push([`${MONTHS[m - 1]} ${y}`, `${y}-${String(m).padStart(2, "0")}`]);
  const pages = await read(months.map(([title]) => title));

  const found = [];
  for (const [title, month] of months) {
    let day = null;
    let themes = {};
    let firsts = {};
    const save = (label, theme, links) => {
      const date = day ? `${month}-${String(day).padStart(2, "0")}` : month;
      const kept = links.filter(Boolean);
      if (kept.length && date <= today) found.push({ date, label, theme, links: kept });
    };
    // Certaines pages collent la fin d'un modèle au début du suivant, ou deux champs sur une ligne.
    for (const line of (pages[title] ?? "")
      .replace(/\}\}(?=\{\{émission)/gi, "}}\n")
      .replace(/\|(?=\s*(?:même_)?chanson\w*\s*=)/gi, "\n|")
      .split("\n")) {
      const head = line.match(/^==[^=].*?(\d{1,2})(?:er)?\s/) ?? line.match(/\{\{Jour émission\|(\d+)/i);
      if (head) day = Number(head[1]);
      if (/^\{\{émission/i.test(line)) themes = firsts = {};

      // Depuis mai 2026 : « |thème_50= Thème |50_chanson1= A |50_chanson2= B … |même_chanson= C |finale_1= D |finale_2= E ».
      const field = line.match(/^\s*\|\s*([\p{L}\d_]+)\s*=\s*(.*?)\s*$/iu);
      if (field) {
        const name = field[1];
        const text = field[2].includes("{{") ? field[2] : field[2].replace(/\}\}$/, "");
        const song = name.match(/^(\d+)_chanson([12])$/i) ?? name.match(/^(finale)_([12])$/i);
        if (/^thème_\d+$/i.test(name)) themes = { ...themes, [name.slice(6)]: text };
        else if (/^même_chanson$/i.test(name)) save("Même chanson", "", [cell(text)]);
        else if (/^chanson/i.test(name)) save(name.replace(/_/g, " "), "", [cell(text)]);
        else if (song?.[2] === "1") firsts = { ...firsts, [song[1]]: cell(text) };
        else if (song)
          save(song[1] === "finale" ? "Maestro" : `${song[1]} points`, themes[song[1]] ?? "", [
            firsts[song[1]],
            cell(text),
          ]);
        continue;
      }

      // Avant : « *50 points (Thème) : [[A]] / [[B]] », « *Même chanson : [[C]] », « *Maestro : [[D]] / [[E]] ».
      const round = line.match(/^[*'\s]*(?:<[^>]+>)*([\d ]+?)\s*(points?|€)(.*)$/);
      if (round) {
        const label = `${round[1].replace(/ /g, "")} ${round[2] === "€" ? "€" : "points"}`;
        const theme = round[3].match(/\((.*?)\)(?:<[^>]+>|['\s\])])*:(.*)$/);
        save(label, theme?.[1] ?? "", linksIn(theme?.[2] ?? round[3].replace(/^.*?:/, "")));
        continue;
      }
      const other = line.match(
        /^[*'\s]*(?:<[^>]+>)*((?:presque )?(?:la )?même chanson|maestro|finale|chanson|encore)([^:[]*):(.*)$/i,
      );
      if (other) save(/^même chanson/i.test(other[1]) ? "Même chanson" : other[1], "", linksIn(other[3]));
    }
  }
  return found;
}
