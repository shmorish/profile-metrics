// src/index.ts
import { promises as fs } from "node:fs";

// src/github.ts
async function* pages(graphql, query, variables, connection) {
  let endCursor = null;
  do {
    const data = await graphql(query, { ...variables, endCursor });
    yield data;
    const info = connection(data).pageInfo;
    endCursor = info.hasNextPage ? info.endCursor : null;
  } while (endCursor);
}
function makeGraphql(token2) {
  return async function graphql(query, variables = {}) {
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `bearer ${token2}`,
        "Content-Type": "application/json",
        "User-Agent": "profile-metrics"
      },
      body: JSON.stringify({ query, variables })
    });
    if (!res.ok) {
      throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    if (json.errors) {
      throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
    }
    return json.data;
  };
}
function makeRest(token2) {
  return async function rest(path) {
    const res = await fetch(`https://api.github.com${path}`, {
      headers: {
        Authorization: `bearer ${token2}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "profile-metrics"
      }
    });
    if (!res.ok) {
      throw new Error(`GitHub REST ${res.status}: ${await res.text()}`);
    }
    return res.json();
  };
}

// src/render/card.ts
var WIDTH = 530;
var PAD = 24;
var GAP = 18;
var TITLE_H = 24;
var COL_GAP = 0;
var CONTENT_WIDTH = WIDTH - PAD * 2;
function layoutColumn(sections) {
  let y = PAD;
  const parts = [];
  for (const section of sections) {
    if (section.title) {
      parts.push(
        `<g transform="translate(${PAD}, ${y})"><text class="title" x="0" y="12">${section.title}</text></g>`
      );
      y += TITLE_H;
    }
    parts.push(`<g transform="translate(${PAD}, ${y})">${section.body}</g>`);
    y += section.height + GAP;
  }
  return { parts, height: Math.round(y - GAP + PAD) };
}
function renderCard(columns2) {
  const laid = columns2.map(layoutColumn);
  const height = Math.max(PAD * 2, ...laid.map((l) => l.height));
  const width = columns2.length * WIDTH + (columns2.length - 1) * COL_GAP;
  const groups = laid.map((l, i) => `<g transform="translate(${i * (WIDTH + COL_GAP)}, 0)">${l.parts.join("\n")}</g>`).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">
  <style>
    /* Transparent background, no border. metrics-style neutral palette:
       a mid-gray that stays legible on both light and dark backgrounds
       without detecting the viewer's theme. */
    text { fill: #777; }
    .name { fill: #0366d6; }
    .title { fill: #0366d6; font-size: 15px; font-weight: 600; }
    .muted { fill: #959da5; font-size: 12px; }
    .value { font-size: 13px; }
    .icon { fill: #777; }
    .error { fill: #cb2431; font-size: 13px; }
  </style>
${groups}
</svg>`;
}

// src/svg.ts
var XML_ESCAPES = {
  "<": "&lt;",
  ">": "&gt;",
  "&": "&amp;",
  "'": "&apos;",
  '"': "&quot;"
};
function escapeXml(value) {
  return value.replace(/[<>&'"]/g, (c) => XML_ESCAPES[c]);
}
async function fetchDataUri(url) {
  const res = await fetch(url, { headers: { "User-Agent": "profile-metrics" } });
  if (!res.ok) throw new Error(`fetch image ${res.status}: ${url}`);
  const type = res.headers.get("content-type") ?? "image/png";
  const base64 = Buffer.from(await res.arrayBuffer()).toString("base64");
  return `data:${type};base64,${base64}`;
}

// src/render/terminal.ts
var MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace";
var FS = 13.5;
var CW = 8.13;
var LINE = 21;
var MARGIN = 34;
var PADX = 18;
var TITLE = 36;
var PAD_TOP = 12;
var PAD_BOTTOM = 16;
var MIN_W = 380;
var PANE_GAP = 28;
var C = {
  bg: "#282a36",
  fg: "#f8f8f2",
  green: "#50fa7b",
  cyan: "#8be9fd",
  orange: "#ffb86c",
  dim: "#6272a4",
  divider: "#44475a"
};
var prompt = (cmd) => `<tspan class="p">\u279C</tspan>  <tspan class="c">~</tspan>  ${escapeXml(cmd)}`;
var visibleLength = (line) => typeof line === "string" ? line.replace(/<[^>]+>/g, "").length : 0;
function renderTerminal(opts) {
  const { user: user2 } = opts;
  const cursor = `${prompt("")}<tspan class="cur">\u258A</tspan>`;
  const panes = opts.panes.map((pane) => [...pane, "", cursor]);
  const paneChars = panes.map((pane) => pane.reduce((max, l) => Math.max(max, visibleLength(l)), 1));
  const maxLines = panes.reduce((max, pane) => Math.max(max, pane.length), 1);
  const paneX = [];
  let x = PADX;
  panes.forEach((_, i) => {
    paneX.push(x);
    x += paneChars[i] * CW + (i < panes.length - 1 ? PANE_GAP : 0);
  });
  const winW = Math.max(MIN_W, x + PADX);
  const winH = TITLE + PAD_TOP + maxLines * LINE + PAD_BOTTOM;
  const svgW = Math.round(winW + MARGIN * 2);
  const svgH = Math.round(winH + MARGIN * 2);
  const body = panes.map(
    (pane, pi) => pane.map((line, li) => {
      const y = TITLE + PAD_TOP + li * LINE + 4;
      if (typeof line === "string") return `<text x="${paneX[pi]}" y="${y}">${line || " "}</text>`;
      return line.raw(paneX[pi], y);
    }).join("\n")
  ).join("\n");
  const dividers = panes.slice(0, -1).map((_, i) => {
    const dx = (paneX[i] + paneChars[i] * CW + paneX[i + 1]) / 2;
    return `<line x1="${dx.toFixed(1)}" y1="${TITLE}" x2="${dx.toFixed(1)}" y2="${winH}" stroke="${C.divider}" stroke-width="1" />`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" font-family="${MONO}">
  <style>
    text { fill: ${C.fg}; font-size: ${FS}px; white-space: pre; }
    .p { fill: ${C.green}; }
    .c { fill: ${C.cyan}; }
    .n { fill: ${C.orange}; }
    .d { fill: ${C.dim}; }
    .cur { fill: ${C.fg}; }
    .title { fill: ${C.dim}; font-size: 12px; }
  </style>
  <g transform="translate(${MARGIN}, ${MARGIN})">
    <rect x="3" y="6" width="${winW}" height="${winH}" rx="10" fill="#000000" opacity="0.22" />
    <rect width="${winW}" height="${winH}" rx="10" fill="${C.bg}" />
    <circle cx="20" cy="${TITLE / 2}" r="6" fill="#ff5f56" />
    <circle cx="40" cy="${TITLE / 2}" r="6" fill="#ffbd2e" />
    <circle cx="60" cy="${TITLE / 2}" r="6" fill="#27c93f" />
    <text x="${winW / 2}" y="${TITLE / 2 + 4}" text-anchor="middle" class="title">${escapeXml(user2)} \u2014 zsh</text>
    ${dividers}
    <g xml:space="preserve">
${body}
    </g>
  </g>
</svg>`;
}

// src/features/header/icons.ts
var CLOCK = `<path fill-rule="evenodd" d="M1.5 8a6.5 6.5 0 1113 0 6.5 6.5 0 01-13 0zM8 0a8 8 0 100 16A8 8 0 008 0zm.5 4.75a.75.75 0 00-1.5 0v3.5a.75.75 0 00.471.696l2.5 1a.75.75 0 00.557-1.392L8.5 7.742V4.75z"/>`;
var PEOPLE = `<path fill-rule="evenodd" d="M5.5 3.5a2 2 0 100 4 2 2 0 000-4zM2 5.5a3.5 3.5 0 115.898 2.549 5.507 5.507 0 013.034 4.084.75.75 0 11-1.482.235 4.001 4.001 0 00-7.9 0 .75.75 0 01-1.482-.236A5.507 5.507 0 013.102 8.05 3.49 3.49 0 012 5.5zM11 4a.75.75 0 100 1.5 1.5 1.5 0 01.666 2.844.75.75 0 00-.416.672v.352a.75.75 0 00.574.73c1.2.289 2.162 1.2 2.522 2.372a.75.75 0 101.434-.44 5.01 5.01 0 00-2.56-3.012A3 3 0 0011 4z"/>`;
var CONTRIB = `<path fill-rule="evenodd" d="M1 2.5A2.5 2.5 0 013.5 0h8.75a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0V1.5h-8a1 1 0 00-1 1v6.708A2.492 2.492 0 013.5 9h3.25a.75.75 0 010 1.5H3.5a1 1 0 100 2h5.75a.75.75 0 010 1.5H3.5A2.5 2.5 0 011 11.5v-9zm13.23 7.79a.75.75 0 001.06-1.06l-2.505-2.505a.75.75 0 00-1.06 0L9.22 9.229a.75.75 0 001.06 1.061l1.225-1.224v6.184a.75.75 0 001.5 0V9.066l1.224 1.224z"/>`;

// src/features/header/fetch.ts
var WEEK_DAYS = 14;
var GREENS = ["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"];
function greenFor(count, max) {
  if (count <= 0) return GREENS[0];
  const level = Math.min(4, Math.max(1, Math.ceil(count / max * 4)));
  return GREENS[level];
}
function joinedAgo(createdAt) {
  const days = (Date.now() - new Date(createdAt).getTime()) / 864e5;
  const years = Math.floor(days / 365);
  if (years >= 1) return `${years} year${years > 1 ? "s" : ""} ago`;
  const months = Math.floor(days / 30);
  if (months >= 1) return `${months} month${months > 1 ? "s" : ""} ago`;
  const d = Math.max(1, Math.floor(days));
  return `${d} day${d > 1 ? "s" : ""} ago`;
}
async function fetchProfile(ctx2) {
  const to = /* @__PURE__ */ new Date();
  const from = new Date(to.getTime() - WEEK_DAYS * 864e5);
  const data = await ctx2.graphql(
    `query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        name
        login
        avatarUrl
        createdAt
        followers { totalCount }
        repositoriesContributedTo(
          includeUserRepositories: true
          contributionTypes: [COMMIT, PULL_REQUEST, ISSUE, REPOSITORY, PULL_REQUEST_REVIEW]
        ) { totalCount }
        contributionsCollection(from: $from, to: $to) {
          contributionCalendar {
            weeks { contributionDays { contributionCount color } }
          }
        }
      }
    }`,
    { login: ctx2.user, from: from.toISOString(), to: to.toISOString() }
  );
  const u = data.user;
  const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays).slice(-WEEK_DAYS);
  const max = Math.max(1, ...days.map((d) => d.contributionCount));
  const week = days.map((d) => ({
    color: greenFor(d.contributionCount, max),
    count: d.contributionCount
  }));
  return {
    name: u.name ?? u.login,
    login: u.login,
    avatarUrl: u.avatarUrl,
    joined: joinedAgo(u.createdAt),
    followers: u.followers.totalCount,
    contributedRepos: u.repositoriesContributedTo.totalCount,
    week
  };
}

// src/features/header/card.ts
var SQ = 11;
var GAP2 = 3;
var PITCH = SQ + GAP2;
var RIGHT_W = 210;
var headerPlugin = {
  name: "header",
  async run(ctx2) {
    const p = await fetchProfile(ctx2);
    const sep = p.avatarUrl.includes("?") ? "&" : "?";
    const avatar = await fetchDataUri(`${p.avatarUrl}${sep}size=96`);
    const row = (icon, iconX, textX, y, text) => `<g class="icon" transform="translate(${iconX}, ${y - 12})">${icon}</g><text x="${textX}" y="${y}" class="value">${escapeXml(text)}</text>`;
    const rx = CONTENT_WIDTH - RIGHT_W;
    const grass = p.week.map((d, i) => `<rect x="${rx + i * PITCH}" y="30" width="${SQ}" height="${SQ}" rx="2" fill="${d.color}" />`).join("");
    return {
      height: 66,
      body: `
        <defs><clipPath id="avatar-clip"><circle cx="28" cy="28" r="28"/></clipPath></defs>
        <image href="${avatar}" x="0" y="0" width="56" height="56" clip-path="url(#avatar-clip)" />
        <text x="72" y="18" class="name" font-size="17" font-weight="600">${escapeXml(p.name)}</text>
        ${row(CLOCK, 72, 94, 40, `Joined GitHub ${p.joined}`)}
        ${row(PEOPLE, 72, 94, 60, `Followed by ${p.followers} users`)}
        ${grass}
        ${row(CONTRIB, rx, rx + 22, 60, `Contributed to ${p.contributedRepos} repositories`)}`
    };
  }
};

// src/features/header/terminal.ts
var SQ2 = 13;
var GAP3 = 3;
var INDENT = 2;
var profileLines = (p) => [
  prompt("cat profile"),
  `  ${escapeXml(p.name)}`,
  `  Joined GitHub ${escapeXml(p.joined)}`,
  `  Followed by ${p.followers} users`,
  `  Contributed to ${p.contributedRepos} repositories`,
  {
    // Draw the grass as uniform rects (crisp + identical size at any color).
    raw: (x, y) => p.week.map(
      (d, i) => `<rect x="${(x + INDENT * CW + i * (SQ2 + GAP3)).toFixed(1)}" y="${y - SQ2}" width="${SQ2}" height="${SQ2}" rx="2" fill="${d.color}" />`
    ).join("")
  }
];

// src/features/languages/fetch.ts
var TOP_N = 8;
async function fetchLanguages(ctx2) {
  const commitWeighted = process.env.METRICS_LANGUAGES === "commits";
  const totals = commitWeighted ? await commitTotals(ctx2) : await byteTotals(ctx2);
  const excluded = excludedLanguages();
  const sorted = [...totals.entries()].filter(([name]) => !excluded.has(name.toLowerCase())).sort((a, b) => b[1].size - a[1].size).slice(0, TOP_N);
  const grand = sorted.reduce((sum, [, v]) => sum + v.size, 0) || 1;
  return sorted.map(([name, v]) => ({
    name,
    color: v.color,
    pct: v.size / grand * 100
  }));
}
function excludedLanguages() {
  return new Set(
    (process.env.METRICS_LANGUAGES_EXCLUDE ?? "").split(",").map((name) => name.trim().toLowerCase()).filter(Boolean)
  );
}
async function byteTotals(ctx2) {
  const query = `query($login: String!, $endCursor: String) {
    user(login: $login) {
      repositories(first: 100, after: $endCursor, ownerAffiliations: OWNER, isFork: false) {
        pageInfo { hasNextPage endCursor }
        nodes {
          languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
            edges { size node { name color } }
          }
        }
      }
    }
  }`;
  const totals = /* @__PURE__ */ new Map();
  for await (const data of pages(ctx2.graphql, query, { login: ctx2.user }, (d) => d.user.repositories)) {
    for (const repo of data.user.repositories.nodes) {
      for (const edge of repo.languages.edges) {
        add(totals, edge.node.name, edge.node.color, edge.size);
      }
    }
  }
  return totals;
}
async function commitTotals(ctx2) {
  const { user: user2 } = await ctx2.graphql(
    `query($login: String!) { user(login: $login) { createdAt } }`,
    { login: ctx2.user }
  );
  const years = yearsSince(user2.createdAt);
  const slices = years.map(
    (year) => `y${year}: contributionsCollection(from: "${year}-01-01T00:00:00Z", to: "${year}-12-31T23:59:59Z") {
        commitContributionsByRepository(maxRepositories: 100) {
          contributions { totalCount }
          repository { primaryLanguage { name color } }
        }
      }`
  ).join("\n");
  const data = await ctx2.graphql(
    `query($login: String!) { user(login: $login) { ${slices} } }`,
    { login: ctx2.user }
  );
  const totals = /* @__PURE__ */ new Map();
  for (const slice of Object.values(data.user)) {
    for (const entry of slice.commitContributionsByRepository) {
      const lang = entry.repository.primaryLanguage;
      if (!lang) continue;
      add(totals, lang.name, lang.color, entry.contributions.totalCount);
    }
  }
  return totals;
}
function yearsSince(createdAt, now = /* @__PURE__ */ new Date()) {
  const first = new Date(createdAt).getUTCFullYear();
  const last = now.getUTCFullYear();
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}
function add(totals, name, color, size) {
  const entry = totals.get(name) ?? { size: 0, color: color ?? "#858585" };
  entry.size += size;
  totals.set(name, entry);
}

// src/features/languages/card.ts
var languagesPlugin = {
  name: "languages",
  async run(ctx2) {
    const langs = await fetchLanguages(ctx2);
    let x = 0;
    const bar = [];
    for (const lang of langs) {
      const w = lang.pct / 100 * CONTENT_WIDTH;
      bar.push(`<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="8" fill="${lang.color}" />`);
      x += w;
    }
    const legend = langs.map((lang, i) => {
      const lx = i % 2 * (CONTENT_WIDTH / 2);
      const ly = 28 + Math.floor(i / 2) * 20;
      return `
        <circle cx="${lx + 6}" cy="${ly - 4}" r="6" fill="${lang.color}" />
        <text x="${lx + 18}" y="${ly}" class="value">${escapeXml(lang.name)} <tspan class="muted">${lang.pct.toFixed(1)}%</tspan></text>`;
    });
    const rows = Math.ceil(langs.length / 2);
    return {
      title: "Most used languages",
      height: 16 + rows * 20,
      body: `
        <clipPath id="bar-clip"><rect x="0" y="0" width="${CONTENT_WIDTH}" height="8" rx="4" /></clipPath>
        <g clip-path="url(#bar-clip)">
          <rect x="0" y="0" width="${CONTENT_WIDTH}" height="8" fill="#eaecef" />
          ${bar.join("")}
        </g>
        ${legend.join("")}`
    };
  }
};

// src/features/languages/terminal.ts
var BAR = 16;
var NAME_W = 12;
var languageLines = (languages) => [
  prompt("cat languages"),
  ...languages.map((lang) => {
    const name = lang.name.length > NAME_W ? `${lang.name.slice(0, NAME_W - 1)}\u2026` : lang.name.padEnd(NAME_W);
    const filled = Math.min(BAR, Math.max(1, Math.round(lang.pct / 100 * BAR)));
    const bar = `<tspan fill="${lang.color}">${"\u2588".repeat(filled)}</tspan><tspan class="d">${"\u2591".repeat(BAR - filled)}</tspan>`;
    const pct = `${lang.pct.toFixed(1)}%`.padStart(6);
    return `  ${escapeXml(name)} ${bar} <tspan class="n">${pct}</tspan>`;
  })
];

// src/features/activity/icons.ts
var ICONS = {
  commit: `<path fill-rule="evenodd" d="M10.5 7.75a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zm1.43.75a4.002 4.002 0 01-7.86 0H.75a.75.75 0 110-1.5h3.32a4.001 4.001 0 017.86 0h3.32a.75.75 0 110 1.5h-3.32z"/>`,
  review: `<path fill-rule="evenodd" d="M2.5 1.75a.25.25 0 01.25-.25h8.5a.25.25 0 01.25.25v7.736a.75.75 0 101.5 0V1.75A1.75 1.75 0 0011.25 0h-8.5A1.75 1.75 0 001 1.75v11.5c0 .966.784 1.75 1.75 1.75h3.17a.75.75 0 000-1.5H2.75a.25.25 0 01-.25-.25V1.75zM4.75 4a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5h-4.5zM4 7.75A.75.75 0 014.75 7h2a.75.75 0 010 1.5h-2A.75.75 0 014 7.75zm11.774 3.537a.75.75 0 00-1.048-1.074L10.7 14.145 9.281 12.72a.75.75 0 00-1.062 1.058l1.943 1.95a.75.75 0 001.055.008l4.557-4.45z"/>`,
  pr: `<path fill-rule="evenodd" d="M7.177 3.073L9.573.677A.25.25 0 0110 .854v4.792a.25.25 0 01-.427.177L7.177 3.427a.25.25 0 010-.354zM3.75 2.5a.75.75 0 100 1.5.75.75 0 000-1.5zm-2.25.75a2.25 2.25 0 113 2.122v5.256a2.251 2.251 0 11-1.5 0V5.372A2.25 2.25 0 011.5 3.25zM11 2.5h-1V4h1a1 1 0 011 1v5.628a2.251 2.251 0 101.5 0V5A2.5 2.5 0 0011 2.5zm1 10.25a.75.75 0 111.5 0 .75.75 0 01-1.5 0zM3.75 12a.75.75 0 100 1.5.75.75 0 000-1.5z"/>`,
  issue: `<path d="M8 9.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z"/><path fill-rule="evenodd" d="M8 0a8 8 0 100 16A8 8 0 008 0zM1.5 8a6.5 6.5 0 1113 0 6.5 6.5 0 01-13 0z"/>`,
  comment: `<path fill-rule="evenodd" d="M2.75 2.5a.25.25 0 00-.25.25v7.5c0 .138.112.25.25.25h2a.75.75 0 01.75.75v2.19l2.72-2.72a.75.75 0 01.53-.22h4.5a.25.25 0 00.25-.25v-7.5a.25.25 0 00-.25-.25H2.75zM1 2.75C1 1.784 1.784 1 2.75 1h10.5c.966 0 1.75.784 1.75 1.75v7.5A1.75 1.75 0 0113.25 12H9.06l-2.573 2.573A1.457 1.457 0 014 13.543V12H2.75A1.75 1.75 0 011 10.25v-7.5z"/>`
};

// src/features/activity/fetch.ts
var DEFAULT_ROWS = "commits,reviews,prs,issues,comments";
async function fetchActivity(ctx2) {
  const data = await ctx2.graphql(
    `query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          totalCommitContributions
          totalPullRequestReviewContributions
        }
        pullRequests { totalCount }
        issues { totalCount }
        issueComments { totalCount }
      }
    }`,
    { login: ctx2.user }
  );
  const user2 = data.user;
  const c = user2.contributionsCollection;
  const enc = encodeURIComponent(ctx2.user);
  const searchCount = async (query, fallback) => {
    try {
      const res = await ctx2.rest(`/search/${query}&per_page=1`);
      return typeof res.total_count === "number" ? res.total_count : fallback;
    } catch (error) {
      console.warn(`activity: search "${query}" failed, using fallback`, error);
      return fallback;
    }
  };
  const commitCount = await searchCount(`commits?q=author:${enc}`, c.totalCommitContributions);
  const reviewCount = await searchCount(
    `issues?q=reviewed-by:${enc}+type:pr`,
    c.totalPullRequestReviewContributions
  );
  const metrics = {
    commits: { icon: "commit", label: "Commits", count: commitCount },
    reviews: { icon: "review", label: "Pull requests reviewed", count: reviewCount },
    prs: { icon: "pr", label: "Pull requests opened", count: user2.pullRequests.totalCount },
    issues: { icon: "issue", label: "Issues opened", count: user2.issues.totalCount },
    comments: { icon: "comment", label: "issue comments", count: user2.issueComments.totalCount }
  };
  return (process.env.METRICS_ACTIVITY ?? DEFAULT_ROWS).split(",").map((key) => key.trim()).filter(Boolean).map((key) => metrics[key]).filter((metric) => Boolean(metric));
}

// src/features/activity/card.ts
var ROW_H = 22;
var activityPlugin = {
  name: "activity",
  async run(ctx2) {
    const rows = await fetchActivity(ctx2);
    const body = rows.map((metric, i) => {
      const ly = 14 + i * ROW_H;
      const icon = ICONS[metric.icon] ?? ICONS.commit;
      return `
        <g class="icon" transform="translate(0, ${ly - 12})">${icon}</g>
        <text x="24" y="${ly}" class="value">${metric.count} ${escapeXml(metric.label)}</text>`;
    }).join("");
    return {
      title: "Activity",
      // Reserve up to the last row's baseline (no extra trailing row height),
      // so the gap below matches the other sections.
      height: rows.length ? 14 + (rows.length - 1) * ROW_H : 20,
      body: body || `<text x="0" y="14" class="muted">No activity</text>`
    };
  }
};

// src/features/activity/terminal.ts
var activityLines = (activity) => [
  prompt("cat activity"),
  ...activity.map(
    (m) => `  <tspan class="n">${String(m.count).padStart(6)}</tspan>  ${escapeXml(m.label)}`
  )
];

// src/features/repositories/icons.ts
var REPO = `<path fill-rule="evenodd" d="M2 2.5A2.5 2.5 0 014.5 0h8.75a.75.75 0 01.75.75v12.5a.75.75 0 01-.75.75h-2.5a.75.75 0 110-1.5h1.75v-2h-8a1 1 0 00-.714 1.7.75.75 0 01-1.072 1.05A2.495 2.495 0 012 11.5v-9zm10.5-1V9h-8c-.356 0-.694.074-1 .208V2.5a1 1 0 011-1h8zM5 12.25v3.25a.25.25 0 00.4.2l1.45-1.087a.25.25 0 01.3 0L8.6 15.7a.25.25 0 00.4-.2v-3.25a.25.25 0 00-.25-.25h-3.5a.25.25 0 00-.25.25z"/>`;
var LICENSE = `<path fill-rule="evenodd" d="M8.75.75a.75.75 0 00-1.5 0V2h-.984c-.305 0-.604.08-.869.23l-1.288.737A.25.25 0 013.984 3H1.75a.75.75 0 000 1.5h.428L.066 9.192a.75.75 0 00.154.838l.53-.53-.53.53v.001l.002.002.002.002.006.006.016.015.045.04a3.514 3.514 0 00.686.45A4.492 4.492 0 003 11c.88 0 1.556-.22 2.023-.454a3.515 3.515 0 00.686-.45l.045-.04.016-.015.006-.006.002-.002.001-.002L5.25 9.5l.53.53a.75.75 0 00.154-.838L3.822 4.5h.162c.305 0 .604-.08.869-.23l1.289-.737a.25.25 0 01.124-.033h.984V13h-2.5a.75.75 0 000 1.5h6.5a.75.75 0 000-1.5h-2.5V3.5h.984a.25.25 0 01.124.033l1.29.736c.264.152.563.231.868.231h.162l-2.112 4.692a.75.75 0 00.154.838l.53-.53-.53.53v.001l.002.002.002.002.006.006.016.015.045.04a3.517 3.517 0 00.686.45A4.492 4.492 0 0013 11c.88 0 1.556-.22 2.023-.454a3.512 3.512 0 00.686-.45l.045-.04.01-.01.006-.005.006-.006.002-.002.001-.002-.529-.531.53.53a.75.75 0 00.154-.838L13.823 4.5h.427a.75.75 0 000-1.5h-2.234a.25.25 0 01-.124-.033l-1.29-.736A1.75 1.75 0 009.735 2H8.75V.75zM1.695 9.227c.285.135.718.273 1.305.273s1.02-.138 1.305-.273L3 6.327l-1.305 2.9zm10 0c.285.135.718.273 1.305.273s1.02-.138 1.305-.273L13 6.327l-1.305 2.9z"/>`;
var RELEASES = `<path fill-rule="evenodd" d="M2.5 7.775V2.75a.25.25 0 01.25-.25h5.025a.25.25 0 01.177.073l6.25 6.25a.25.25 0 010 .354l-5.025 5.025a.25.25 0 01-.354 0l-6.25-6.25a.25.25 0 01-.073-.177zm-1.5 0V2.75C1 1.784 1.784 1 2.75 1h5.025c.464 0 .91.184 1.238.513l6.25 6.25a1.75 1.75 0 010 2.474l-5.026 5.026a1.75 1.75 0 01-2.474 0l-6.25-6.25A1.75 1.75 0 011 7.775zM6 5a1 1 0 100 2 1 1 0 000-2z"/>`;
var PACKAGES = `<path fill-rule="evenodd" d="M8.878.392a1.75 1.75 0 00-1.756 0l-5.25 3.045A1.75 1.75 0 001 4.951v6.098c0 .624.332 1.2.872 1.514l5.25 3.045a1.75 1.75 0 001.756 0l5.25-3.045c.54-.313.872-.89.872-1.514V4.951c0-.624-.332-1.2-.872-1.514L8.878.392zM7.875 1.69a.25.25 0 01.25 0l4.63 2.685L8 7.133 3.245 4.375l4.63-2.685zM2.5 5.677v5.372c0 .09.047.171.125.216l4.625 2.683V8.432L2.5 5.677zm6.25 8.271l4.625-2.683a.25.25 0 00.125-.216V5.677L8.75 8.432v5.516z"/>`;
var DISK = `<path fill-rule="evenodd" d="M2.5 3.5c0-.133.058-.318.282-.55.227-.237.592-.484 1.1-.708C4.899 1.795 6.354 1.5 8 1.5c1.647 0 3.102.295 4.117.742.51.224.874.47 1.101.707.224.233.282.418.282.551 0 .133-.058.318-.282.55-.227.237-.592.484-1.1.708C11.101 5.205 9.646 5.5 8 5.5c-1.647 0-3.102-.295-4.117-.742-.51-.224-.874-.47-1.101-.707-.224-.233-.282-.418-.282-.551zM1 3.5c0-.626.292-1.165.7-1.59.406-.422.956-.767 1.579-1.041C4.525.32 6.195 0 8 0c1.805 0 3.475.32 4.722.869.622.274 1.172.62 1.578 1.04.408.426.7.965.7 1.591v9c0 .626-.292 1.165-.7 1.59-.406.422-.956.767-1.579 1.041C11.476 15.68 9.806 16 8 16c-1.805 0-3.475-.32-4.721-.869-.623-.274-1.173-.62-1.579-1.04-.408-.426-.7-.965-.7-1.591v-9zM2.5 8V5.724c.241.15.503.286.779.407C4.525 6.68 6.195 7 8 7c1.805 0 3.475-.32 4.722-.869.275-.121.537-.257.778-.407V8c0 .133-.058.318-.282.55-.227.237-.592.484-1.1.708C11.101 9.705 9.646 10 8 10c-1.647 0-3.102-.295-4.117-.742-.51-.224-.874-.47-1.101-.707C2.558 8.318 2.5 8.133 2.5 8zm0 2.225V12.5c0 .133.058.318.282.55.227.237.592.484 1.1.708 1.016.447 2.471.742 4.118.742 1.647 0 3.102-.295 4.117-.742.51-.224.874-.47 1.101-.707.224-.233.282-.418.282-.551v-2.275c-.241.15-.503.285-.778.406-1.247.549-2.917.869-4.722.869-1.805 0-3.475-.32-4.721-.869a6.236 6.236 0 01-.779-.406z"/>`;
var LINES = `<path fill-rule="evenodd" d="M2.75 1.5a.25.25 0 00-.25.25v12.5c0 .138.112.25.25.25h10.5a.25.25 0 00.25-.25V4.664a.25.25 0 00-.073-.177l-2.914-2.914a.25.25 0 00-.177-.073H2.75zM1 1.75C1 .784 1.784 0 2.75 0h7.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0113.25 16H2.75A1.75 1.75 0 011 14.25V1.75zm7 1.5a.75.75 0 01.75.75v1.5h1.5a.75.75 0 010 1.5h-1.5v1.5a.75.75 0 01-1.5 0V7h-1.5a.75.75 0 010-1.5h1.5V4A.75.75 0 018 3.25zm-3 8a.75.75 0 01.75-.75h4.5a.75.75 0 010 1.5h-4.5a.75.75 0 01-.75-.75z"/>`;
var SPONSORS = `<path fill-rule="evenodd" d="M4.25 2.5c-1.336 0-2.75 1.164-2.75 3 0 2.15 1.58 4.144 3.365 5.682A20.565 20.565 0 008 13.393a20.561 20.561 0 003.135-2.211C12.92 9.644 14.5 7.65 14.5 5.5c0-1.836-1.414-3-2.75-3-1.373 0-2.609.986-3.029 2.456a.75.75 0 01-1.442 0C6.859 3.486 5.623 2.5 4.25 2.5zM8 14.25l-.345.666-.002-.001-.006-.003-.018-.01a7.643 7.643 0 01-.31-.17 22.075 22.075 0 01-3.434-2.414C2.045 10.731 0 8.35 0 5.5 0 2.836 2.086 1 4.25 1 5.797 1 7.153 1.802 8 3.02 8.847 1.802 10.203 1 11.75 1 13.914 1 16 2.836 16 5.5c0 2.85-2.045 5.231-3.885 6.818a22.08 22.08 0 01-3.744 2.584l-.018.01-.006.003h-.002L8 14.25zm0 0l.345.666a.752.752 0 01-.69 0L8 14.25z"/>`;
var STARGAZERS = `<path fill-rule="evenodd" d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25zm0 2.445L6.615 5.5a.75.75 0 01-.564.41l-3.097.45 2.24 2.184a.75.75 0 01.216.664l-.528 3.084 2.769-1.456a.75.75 0 01.698 0l2.77 1.456-.53-3.084a.75.75 0 01.216-.664l2.24-2.183-3.096-.45a.75.75 0 01-.564-.41L8 2.694v.001z"/>`;
var FORKERS = `<path fill-rule="evenodd" d="M5 3.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm0 2.122a2.25 2.25 0 10-1.5 0v.878A2.25 2.25 0 005.75 8.5h1.5v2.128a2.251 2.251 0 101.5 0V8.5h1.5a2.25 2.25 0 002.25-2.25v-.878a2.25 2.25 0 10-1.5 0v.878a.75.75 0 01-.75.75h-4.5A.75.75 0 015 6.25v-.878zm3.75 7.378a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm3-8.75a.75.75 0 100-1.5.75.75 0 000 1.5z"/>`;
var WATCHERS = `<path fill-rule="evenodd" d="M1.679 7.932c.412-.621 1.242-1.75 2.366-2.717C5.175 4.242 6.527 3.5 8 3.5c1.473 0 2.824.742 3.955 1.715 1.124.967 1.954 2.096 2.366 2.717a.119.119 0 010 .136c-.412.621-1.242 1.75-2.366 2.717C10.825 11.758 9.473 12.5 8 12.5c-1.473 0-2.824-.742-3.955-1.715C2.92 9.818 2.09 8.69 1.679 8.068a.119.119 0 010-.136zM8 2c-1.981 0-3.67.992-4.933 2.078C1.797 5.169.88 6.423.43 7.1a1.619 1.619 0 000 1.798c.45.678 1.367 1.932 2.637 3.024C4.329 13.008 6.019 14 8 14c1.981 0 3.67-.992 4.933-2.078 1.27-1.091 2.187-2.345 2.637-3.023a1.619 1.619 0 000-1.798c-.45-.678-1.367-1.932-2.637-3.023C11.671 2.992 9.981 2 8 2zm0 8a2 2 0 100-4 2 2 0 000 4z"/>`;

// src/features/repositories/fetch.ts
function humanNum(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}m`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}
function humanDisk(kb) {
  const mb = kb / 1024;
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`;
}
async function fetchLines(ctx2, repos) {
  const login = ctx2.user.toLowerCase();
  const results = await Promise.allSettled(
    repos.map((name) => ctx2.rest(`/repos/${ctx2.user}/${name}/stats/contributors`))
  );
  let added = 0;
  let removed = 0;
  for (const result of results) {
    if (result.status !== "fulfilled" || !Array.isArray(result.value)) continue;
    for (const contributor of result.value) {
      if (contributor?.author?.login?.toLowerCase() !== login) continue;
      for (const week of contributor.weeks ?? []) {
        added += week.a ?? 0;
        removed += week.d ?? 0;
      }
    }
  }
  return { added, removed };
}
async function fetchRepositories(ctx2) {
  const query = `query($login: String!, $endCursor: String) {
    user(login: $login) {
      sponsors { totalCount }
      repositories(first: 100, after: $endCursor, ownerAffiliations: OWNER, isFork: false) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes {
          name
          licenseInfo { nickname name }
          releases { totalCount }
          packages { totalCount }
          diskUsage
          stargazerCount
          forkCount
          watchers { totalCount }
          languages(first: 20) { nodes { name } }
        }
      }
    }
  }`;
  const nodes = [];
  let sponsors = 0;
  let totalRepositories = 0;
  for await (const data of pages(ctx2.graphql, query, { login: ctx2.user }, (d) => d.user.repositories)) {
    nodes.push(...data.user.repositories.nodes);
    sponsors = data.user.sponsors.totalCount;
    totalRepositories = data.user.repositories.totalCount;
  }
  const licenses = /* @__PURE__ */ new Map();
  const languages = /* @__PURE__ */ new Set();
  let releases = 0;
  let packages = 0;
  let diskKb = 0;
  let stargazers = 0;
  let forkers = 0;
  let watchers = 0;
  for (const repo of nodes) {
    releases += repo.releases.totalCount;
    packages += repo.packages.totalCount;
    diskKb += repo.diskUsage ?? 0;
    stargazers += repo.stargazerCount;
    forkers += repo.forkCount;
    watchers += repo.watchers.totalCount;
    for (const lang of repo.languages.nodes) languages.add(lang.name);
    if (repo.licenseInfo) {
      const key = repo.licenseInfo.nickname ?? repo.licenseInfo.name;
      licenses.set(key, (licenses.get(key) ?? 0) + 1);
    }
  }
  const topLicense = [...licenses.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const lines = await fetchLines(ctx2, nodes.map((r) => r.name));
  return {
    repositories: totalRepositories,
    license: topLicense ?? "No license preference",
    releases,
    packages,
    disk: humanDisk(diskKb),
    linesAdded: lines.added,
    linesRemoved: lines.removed,
    sponsors,
    stargazers,
    forkers,
    watchers,
    languages: languages.size
  };
}

// src/features/repositories/card.ts
var RX = 250;
var ROW_H2 = 20;
var repositoriesPlugin = {
  name: "repositories",
  async run(ctx2) {
    const s = await fetchRepositories(ctx2);
    const row = (icon, x, y, text) => `<g class="icon" transform="translate(${x}, ${y - 12})">${icon}</g><text x="${x + 22}" y="${y}" class="value">${escapeXml(text)}</text>`;
    const left = [
      row(LICENSE, 0, 40, s.license),
      row(RELEASES, 0, 40 + ROW_H2, `${s.releases} Releases`),
      row(PACKAGES, 0, 40 + ROW_H2 * 2, `${s.packages} Packages`),
      row(DISK, 0, 40 + ROW_H2 * 3, `${s.disk} used`),
      row(LINES, 0, 40 + ROW_H2 * 4, `${humanNum(s.linesAdded)} added, ${humanNum(s.linesRemoved)} removed`)
    ];
    const right = [
      row(SPONSORS, RX, 40, `${s.sponsors} Sponsors`),
      row(STARGAZERS, RX, 40 + ROW_H2, `${s.stargazers} Stargazers`),
      row(FORKERS, RX, 40 + ROW_H2 * 2, `${s.forkers} Forkers`),
      row(WATCHERS, RX, 40 + ROW_H2 * 3, `${s.watchers} Watchers`)
    ];
    return {
      height: 40 + ROW_H2 * 4 + 4,
      body: `
        <g transform="translate(0, 2)" fill="#0366d6">${REPO}</g>
        <text x="22" y="14" class="title">${s.repositories} Repositories</text>
        ${left.join("")}
        ${right.join("")}`
    };
  }
};

// src/features/repositories/terminal.ts
var COL = 28;
var repositoryLines = (s) => {
  const left = [
    s.license,
    `${s.releases} Releases`,
    `${s.packages} Packages`,
    `${s.disk} used`,
    `${humanNum(s.linesAdded)} added, ${humanNum(s.linesRemoved)} removed`
  ];
  const right = [
    `${s.sponsors} Sponsors`,
    `${s.stargazers} Stargazers`,
    `${s.forkers} Forkers`,
    `${s.watchers} Watchers`
  ];
  const rows = left.map((l, i) => `  ${escapeXml(l.padEnd(COL))}${escapeXml(right[i] ?? "")}`);
  return [prompt("cat repositories"), `  ${s.repositories} Repositories`, ...rows];
};

// src/inputs.ts
var INPUTS = {
  token: "GITHUB_TOKEN",
  user: "METRICS_USER",
  order: "METRICS_ORDER",
  terminal: "METRICS_TERMINAL",
  activity: "METRICS_ACTIVITY",
  languages: "METRICS_LANGUAGES",
  "languages-exclude": "METRICS_LANGUAGES_EXCLUDE",
  output: "METRICS_OUTPUT",
  "terminal-output": "METRICS_TERMINAL_OUTPUT"
};
function applyInputs(env) {
  for (const [input, variable] of Object.entries(INPUTS)) {
    const value = env[`INPUT_${input.toUpperCase()}`]?.trim();
    if (value) env[variable] = value;
  }
}

// src/index.ts
applyInputs(process.env);
var user = process.env.METRICS_USER ?? "Ishi-eenn";
var token = process.env.GITHUB_TOKEN ?? process.env.TOKEN ?? "";
var output = process.env.METRICS_OUTPUT ?? "metrics.svg";
var terminalOutput = process.env.METRICS_TERMINAL_OUTPUT ?? "terminal.svg";
if (!token) {
  console.error("Missing token: set GITHUB_TOKEN (or TOKEN).");
  process.exit(1);
}
var ctx = {
  user,
  token,
  graphql: makeGraphql(token),
  rest: makeRest(token)
};
var registry = {
  header: headerPlugin,
  activity: activityPlugin,
  repositories: repositoriesPlugin,
  languages: languagesPlugin
};
var DEFAULT_ORDER = "header,activity | repositories,languages";
var columnSpecs = (process.env.METRICS_ORDER ?? DEFAULT_ORDER).split("|").map((col) => col.split(",").map((name) => name.trim()).filter(Boolean)).filter((col) => col.length);
var columns = [];
for (const spec of columnSpecs) {
  const sections = [];
  for (const name of spec) {
    const plugin = registry[name];
    if (!plugin) {
      console.warn(`unknown plugin in METRICS_ORDER: ${name}`);
      continue;
    }
    try {
      console.log(`plugin ${plugin.name} > started`);
      sections.push(await plugin.run(ctx));
      console.log(`plugin ${plugin.name} > done`);
    } catch (error) {
      console.error(`plugin ${plugin.name} > error:`, error);
      sections.push(errorSection(plugin.name));
    }
  }
  columns.push(sections);
}
var svg = renderCard(columns);
await fs.writeFile(output, svg, "utf8");
console.log(`Wrote ${output} (${svg.length} bytes) for @${user}`);
try {
  const blockLines = async (name) => {
    if (name === "profile") return profileLines(await fetchProfile(ctx));
    if (name === "activity") return activityLines(await fetchActivity(ctx));
    if (name === "repositories") return repositoryLines(await fetchRepositories(ctx));
    if (name === "languages") return languageLines(await fetchLanguages(ctx));
    console.warn(`unknown block in METRICS_TERMINAL: ${name}`);
    return null;
  };
  const paneSpecs = (process.env.METRICS_TERMINAL ?? "profile,activity | repositories,languages").split("|").map((pane) => pane.split(",").map((n) => n.trim()).filter(Boolean)).filter((pane) => pane.length);
  const panes = [];
  for (const spec of paneSpecs) {
    const lines = [];
    for (const name of spec) {
      const block = await blockLines(name);
      if (!block) continue;
      if (lines.length) lines.push("");
      lines.push(...block);
    }
    if (lines.length) panes.push(lines);
  }
  const terminal = renderTerminal({ user, panes });
  await fs.writeFile(terminalOutput, terminal, "utf8");
  console.log(`Wrote ${terminalOutput} (${terminal.length} bytes)`);
} catch (error) {
  console.error("terminal > error:", error);
}
function errorSection(name) {
  return {
    height: 20,
    body: `<text x="0" y="14" class="error">\u26A0 ${name}: Unexpected error</text>`
  };
}
