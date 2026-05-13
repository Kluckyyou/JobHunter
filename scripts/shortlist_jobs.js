#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

const SCORE_WEIGHTS = {
  targetRole: 20,
  skillMatch: 50,
  levelFit: 15,
  locationFit: 5,
  hiringSignals: 5,
  descriptionQuality: 5,
};

const CONTACT_KEY_PATTERN =
  /(email|phone|address|postal|linkedin|github|portfolio|website|first.?name|last.?name|preferred.?name|street|url|resume_path)/i;

const SKILL_CATALOG = [
  ["ai", ["ai", "artificial intelligence"], 1.2],
  ["machine learning", ["machine learning", "ml"], 1.2],
  ["llm", ["llm", "large language model", "genai", "generative ai"], 1.1],
  ["nlp", ["nlp", "natural language processing"], 1],
  ["computer vision", ["computer vision", "opencv"], 1],
  ["python", ["python"], 1.2],
  ["javascript", ["javascript", "js"], 1],
  ["typescript", ["typescript", "ts"], 1],
  ["java", ["java"], 1],
  ["c++", ["c++", "cpp"], 0.9],
  ["c#", ["c#", "c sharp"], 0.9],
  ["sql", ["sql"], 1],
  ["react", ["react", "react.js", "reactjs"], 1],
  ["react native", ["react native"], 1],
  ["expo", ["expo"], 0.8],
  ["node.js", ["node.js", "nodejs", "node"], 1],
  ["express", ["express", "express.js"], 0.9],
  ["next.js", ["next.js", "nextjs"], 0.9],
  ["html", ["html"], 0.7],
  ["css", ["css"], 0.7],
  ["flask", ["flask"], 0.9],
  ["django", ["django"], 0.9],
  ["fastapi", ["fastapi"], 0.9],
  ["spring", ["spring", "spring boot"], 0.9],
  [".net", [".net", "dotnet", "asp.net"], 0.9],
  ["backend", ["backend", "back end", "server side"], 1.1],
  ["frontend", ["frontend", "front end", "ui"], 0.8],
  ["full stack", ["full stack", "full-stack"], 0.9],
  ["api", ["api", "rest", "restful"], 1],
  ["graphql", ["graphql"], 0.8],
  ["microservices", ["microservices", "micro-services"], 0.9],
  ["databases", ["database", "databases", "dbms"], 0.9],
  ["postgresql", ["postgresql", "postgres"], 0.8],
  ["mysql", ["mysql"], 0.8],
  ["mongodb", ["mongodb", "mongo"], 0.8],
  ["redis", ["redis"], 0.7],
  ["pandas", ["pandas"], 0.9],
  ["numpy", ["numpy"], 0.9],
  ["scikit-learn", ["scikit-learn", "sklearn"], 0.9],
  ["pytorch", ["pytorch", "torch"], 1],
  ["tensorflow", ["tensorflow"], 1],
  ["spark", ["spark", "apache spark"], 1],
  ["scala", ["scala"], 0.9],
  ["kafka", ["kafka"], 0.8],
  ["airflow", ["airflow"], 0.8],
  ["etl", ["etl", "elt"], 0.9],
  ["data engineering", ["data engineering", "data engineer"], 1],
  ["aws", ["aws", "amazon web services"], 0.9],
  ["azure", ["azure", "microsoft azure"], 0.9],
  ["gcp", ["gcp", "google cloud"], 0.9],
  ["docker", ["docker"], 0.9],
  ["kubernetes", ["kubernetes", "k8s"], 0.9],
  ["terraform", ["terraform"], 0.8],
  ["linux", ["linux"], 0.8],
  ["git", ["git"], 0.7],
  ["ci/cd", ["ci/cd", "cicd", "continuous integration", "continuous deployment"], 0.8],
  ["azure devops", ["azure devops"], 0.8],
  ["github actions", ["github actions"], 0.8],
  ["testing", ["testing", "unit test", "automated test", "test automation"], 0.8],
  ["playwright", ["playwright"], 0.7],
  ["selenium", ["selenium"], 0.7],
  ["agile", ["agile", "scrum"], 0.6],
].map(([term, aliases, weight]) => ({ term, aliases, weight }));

const TARGET_ROLE_INFERENCES = [
  {
    pattern: /\b(ai|artificial intelligence|machine learning|ml)\b/i,
    terms: ["ai", "machine learning", "llm", "python"],
  },
  {
    pattern: /\bbackend|back end|server\b/i,
    terms: ["backend", "api", "databases", "node.js", "python"],
  },
  {
    pattern: /\bsoftware\b/i,
    terms: ["javascript", "python", "java", "api", "testing"],
  },
  {
    pattern: /\bdata\b/i,
    terms: ["python", "sql", "data engineering", "etl"],
  },
];

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      continue;
    }
    const withoutPrefix = token.slice(2);
    const equalsIndex = withoutPrefix.indexOf("=");
    if (equalsIndex >= 0) {
      args[withoutPrefix.slice(0, equalsIndex)] = withoutPrefix.slice(equalsIndex + 1);
      continue;
    }
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      args[withoutPrefix] = true;
      continue;
    }
    args[withoutPrefix] = next;
    index += 1;
  }
  return args;
}

function usage() {
  return [
    "Usage:",
    "  node scripts/shortlist_jobs.js --jobs <jobs.csv|jobs.json> --profile <profile.json> [options]",
    "",
    "Options:",
    "  --supplemental-profile <profile.json>  Optional additional profile facts.",
    "  --output-json <path>                   Shortlist JSON output path.",
    "  --output-csv <path>                    Shortlist CSV output path.",
    "  --top <number>                         Max shortlisted jobs. Default: 15.",
    "  --min-score <number>                   Minimum score to include. Default: 0.",
  ].join("\n");
}

function readJson(filePath) {
  return JSON.parse(stripBom(fs.readFileSync(filePath, "utf8")));
}

function stripBom(text) {
  return String(text).replace(/^\uFEFF/, "");
}

function ensureDirectory(filePath) {
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });
}

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[^\x00-\x7F]/g, " ")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9#+.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactText(value) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, "");
}

function containsAlias(textNorm, textCompact, alias) {
  const aliasNorm = normalizeText(alias);
  if (!aliasNorm) {
    return false;
  }

  const aliasCompact = compactText(alias);
  if (aliasCompact.length <= 2) {
    return new RegExp(`(^|\\s)${escapeRegExp(aliasNorm)}(\\s|$)`).test(textNorm);
  }

  if (new RegExp(`(^|\\s)${escapeRegExp(aliasNorm)}(\\s|$)`).test(textNorm)) {
    return true;
  }

  return aliasCompact.length >= 3 && textCompact.includes(aliasCompact);
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = normalizeText(value);
  if (["true", "yes", "y", "1", "required", "requires"].includes(normalized)) {
    return true;
  }
  if (["false", "no", "n", "0", "not required", "none"].includes(normalized)) {
    return false;
  }
  return null;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length === 0) {
    return [];
  }

  const headers = rows[0].map((header) => header.trim());
  return rows.slice(1).filter((values) => values.some((value) => value !== "")).map((values) => {
    const record = {};
    headers.forEach((header, index) => {
      record[header] = values[index] ?? "";
    });
    return record;
  });
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function writeCsv(filePath, rows, columns) {
  ensureDirectory(filePath);
  const lines = [columns.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(columns.map((column) => csvEscape(row[column])).join(","));
  }
  fs.writeFileSync(filePath, `${lines.join("\n")}\n`, "utf8");
}

function loadJobs(jobsPath) {
  const raw = stripBom(fs.readFileSync(jobsPath, "utf8"));
  if (jobsPath.toLowerCase().endsWith(".json")) {
    const payload = JSON.parse(raw);
    if (Array.isArray(payload)) {
      return { jobs: payload, metadata: {} };
    }
    return { jobs: Array.isArray(payload.jobs) ? payload.jobs : [], metadata: payload };
  }
  return { jobs: parseCsv(raw), metadata: {} };
}

function collectProfileText(value, pathParts = []) {
  if (value == null) {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => collectProfileText(entry, pathParts.concat(String(index))));
  }
  if (typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => {
      if (CONTACT_KEY_PATTERN.test(key)) {
        return [];
      }
      return collectProfileText(child, pathParts.concat(key));
    });
  }
  if (typeof value === "string" || typeof value === "number") {
    return [String(value)];
  }
  return [];
}

function collectValuesByKey(value, keyPattern) {
  if (value == null || typeof value !== "object") {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry) => collectValuesByKey(entry, keyPattern));
  }

  const values = [];
  for (const [key, child] of Object.entries(value)) {
    if (keyPattern.test(key)) {
      if (Array.isArray(child)) {
        values.push(...child.map((item) => String(item)));
      } else if (child != null && typeof child !== "object") {
        values.push(String(child));
      }
    }
    values.push(...collectValuesByKey(child, keyPattern));
  }
  return values;
}

function profileRequiresSponsorship(profileDocuments) {
  for (const document of profileDocuments) {
    const sponsorshipValues = collectValuesByKey(document, /(needs_sponsorship|requires_sponsorship|sponsorship)/i);
    for (const value of sponsorshipValues) {
      const parsed = toBoolean(value);
      if (parsed === true) {
        return true;
      }
    }
  }
  return false;
}

function buildProfileSignals(profileDocuments) {
  const profileText = normalizeText(profileDocuments.flatMap((document) => collectProfileText(document)).join(" "));
  const profileCompact = compactText(profileText);
  const targetRoles = uniqueStrings(
    profileDocuments.flatMap((document) =>
      collectValuesByKey(document, /(target_roles|target role|desired role|role preference)/i)
    )
  );

  const explicitSkills = [];
  for (const skill of SKILL_CATALOG) {
    if (skill.aliases.some((alias) => containsAlias(profileText, profileCompact, alias))) {
      explicitSkills.push({ ...skill, source: "profile", effectiveWeight: skill.weight });
    }
  }

  const inferredTermNames = new Set();
  for (const role of targetRoles) {
    for (const rule of TARGET_ROLE_INFERENCES) {
      if (rule.pattern.test(role)) {
        for (const term of rule.terms) {
          inferredTermNames.add(term);
        }
      }
    }
  }

  const termsByName = new Map(explicitSkills.map((skill) => [skill.term, skill]));
  for (const termName of inferredTermNames) {
    if (!termsByName.has(termName)) {
      const catalogEntry = SKILL_CATALOG.find((skill) => skill.term === termName);
      if (catalogEntry) {
        termsByName.set(termName, {
          ...catalogEntry,
          source: "target-role",
          effectiveWeight: catalogEntry.weight * 0.65,
        });
      }
    }
  }

  return {
    targetRoles,
    skillTerms: [...termsByName.values()],
    requiresSponsorship: profileRequiresSponsorship(profileDocuments),
  };
}

function uniqueStrings(values) {
  const seen = new Set();
  const results = [];
  for (const value of values) {
    const cleaned = String(value ?? "").trim();
    const key = cleaned.toLowerCase();
    if (!cleaned || seen.has(key)) {
      continue;
    }
    seen.add(key);
    results.push(cleaned);
  }
  return results;
}

function jobText(job) {
  return [
    job.title,
    job.company,
    job.location,
    job.metadata,
    job.salary,
    job.description,
    job.rawText,
  ].join(" ");
}

function scoreTargetRole(job, profileSignals, textNorm, textCompact) {
  const titleNorm = normalizeText(job.title);
  const titleCompact = compactText(job.title);
  let best = { score: 0, role: "", reason: "" };

  for (const role of profileSignals.targetRoles) {
    const roleNorm = normalizeText(role);
    const roleTokens = roleNorm
      .split(" ")
      .filter((token) => token.length > 2 && !["engineer", "developer", "software", "intern"].includes(token));
    let score = 0;
    let reason = "";

    if (/\b(ai|artificial intelligence|machine learning|ml)\b/.test(roleNorm)) {
      if (/\b(ai|ml|machine learning|artificial intelligence|llm|nlp|computer vision)\b/.test(titleNorm)) {
        score = 25;
        reason = "title aligns with AI/ML target";
      } else if (/\b(ai|ml|machine learning|artificial intelligence|llm|nlp|computer vision)\b/.test(textNorm)) {
        score = 18;
        reason = "description contains AI/ML work";
      }
    }

    if (/\bbackend|back end|server\b/.test(roleNorm)) {
      if (/\bbackend|back end|server|api|platform\b/.test(titleNorm)) {
        score = Math.max(score, 24);
        reason = "title aligns with backend target";
      } else if (/\bbackend|back end|server|api|microservices\b/.test(textNorm)) {
        score = Math.max(score, 17);
        reason = "description contains backend work";
      }
    }

    if (/\bintern\b/.test(roleNorm)) {
      if (/\bintern|internship|co op|co-op|new grad|graduate|junior|entry level\b/.test(titleNorm)) {
        score = Math.max(score, 22);
        reason = "level/title aligns with intern or junior target";
      }
    }

    if (/\bsoftware\b/.test(roleNorm)) {
      if (/\bsoftware engineer|software developer|application developer|developer|engineer\b/.test(titleNorm)) {
        score = Math.max(score, 20);
        reason = "title aligns with software engineering target";
      }
    }

    if (roleTokens.length > 0) {
      const matchedTitleTokens = roleTokens.filter((token) => containsAlias(titleNorm, titleCompact, token));
      const matchedTokens = roleTokens.filter((token) => containsAlias(textNorm, textCompact, token));
      const titleOverlapScore = Math.round((matchedTitleTokens.length / roleTokens.length) * SCORE_WEIGHTS.targetRole);
      const bodyOverlapScore = Math.round((matchedTokens.length / roleTokens.length) * 16);
      const overlapScore = Math.max(titleOverlapScore, bodyOverlapScore);
      if (overlapScore > score) {
        score = overlapScore;
        const reasonTokens = matchedTitleTokens.length > 0 ? matchedTitleTokens : matchedTokens;
        reason = `matches target role terms: ${reasonTokens.join(", ")}`;
      }
    }

    if (roleNorm && containsAlias(titleNorm, titleCompact, roleNorm)) {
      score = SCORE_WEIGHTS.targetRole;
      reason = "title directly matches target role";
    }

    if (score > best.score) {
      best = { score, role, reason };
    }
  }

  return { ...best, score: Math.min(SCORE_WEIGHTS.targetRole, best.score) };
}

function scoreSkillMatch(job, profileSignals, titleNorm, textNorm, textCompact) {
  const titleCompact = compactText(job.title);
  const matches = [];
  let weighted = 0;

  for (const skill of profileSignals.skillTerms) {
    const inTitle = skill.aliases.some((alias) => containsAlias(titleNorm, titleCompact, alias));
    const inJob = inTitle || skill.aliases.some((alias) => containsAlias(textNorm, textCompact, alias));
    if (!inJob) {
      continue;
    }
    const contribution = skill.effectiveWeight * (inTitle ? 1.4 : 1);
    weighted += contribution;
    matches.push({
      term: skill.term,
      source: skill.source,
      inTitle,
      weight: Number(contribution.toFixed(2)),
    });
  }

  const score = Math.min(SCORE_WEIGHTS.skillMatch, Math.round(weighted * 6));
  matches.sort((left, right) => right.weight - left.weight || left.term.localeCompare(right.term));
  return { score, matches };
}

function scoreLevelFit(job, textNorm) {
  const titleNorm = normalizeText(job.title);
  const concerns = [];

  if (/\b(senior|sr|staff|principal|lead|manager|director|architect)\b/.test(titleNorm)) {
    concerns.push("senior/leadership title");
    return { score: 0, concerns };
  }

  if (/\b(junior|entry level|entry-level|new grad|graduate|intern|internship|co op|co-op|associate)\b/.test(textNorm)) {
    return { score: 15, concerns };
  }

  const years = [...textNorm.matchAll(/(?:minimum|min\.?|at least)?\s*(\d+)\+?\s*(?:years|yrs)\b/g)]
    .map((match) => Number(match[1]))
    .filter((value) => Number.isFinite(value));
  const maxYears = years.length > 0 ? Math.max(...years) : 0;

  if (maxYears >= 5) {
    concerns.push(`${maxYears}+ years requested`);
    return { score: 3, concerns };
  }
  if (maxYears >= 4) {
    concerns.push(`${maxYears}+ years requested`);
    return { score: 6, concerns };
  }
  if (maxYears >= 3) {
    concerns.push(`${maxYears}+ years requested`);
    return { score: 9, concerns };
  }
  if (maxYears >= 2) {
    return { score: 12, concerns };
  }

  return { score: 12, concerns };
}

function scoreLocationFit(job, profileSignals) {
  const locationNorm = normalizeText(job.location);
  const textNorm = normalizeText(jobText(job));

  if (!locationNorm) {
    return { score: 2, reason: "location not clear" };
  }

  if (/\b(remote|canada|ontario|toronto|waterloo|ottawa|vancouver|british columbia|bc|alberta|calgary|montreal|quebec|nova scotia|manitoba)\b/.test(locationNorm)) {
    return { score: SCORE_WEIGHTS.locationFit, reason: "Canada/remote location fit" };
  }

  if (/\b(united states|usa|u s only|us only)\b/.test(locationNorm) || /\bmust be authorized to work in the united states\b/.test(textNorm)) {
    return { score: 0, reason: "likely outside Canada target" };
  }

  if (/\b(hybrid|on site|onsite)\b/.test(locationNorm)) {
    return { score: 3, reason: "hybrid/onsite location needs review" };
  }

  return { score: 3, reason: "location acceptable but not strongly matched" };
}

function scoreHiringSignals(job) {
  let score = 0;
  const reasons = [];

  if (toBoolean(job.easyApply) === true) {
    score += 3;
    reasons.push("Easy Apply");
  }
  if (toBoolean(job.earlyApplicant) === true) {
    score += 2;
    reasons.push("early applicant");
  }
  if (toBoolean(job.activelyReviewingApplicants) === true) {
    score += 2;
    reasons.push("actively reviewing applicants");
  }
  if (toBoolean(job.verified) === true) {
    score += 1;
    reasons.push("verified posting");
  }

  const postedDate = Date.parse(job.postedDate || job.posted || "");
  if (Number.isFinite(postedDate)) {
    const ageDays = (Date.now() - postedDate) / 86400000;
    if (ageDays <= 3) {
      score += 4;
      reasons.push("posted within 3 days");
    } else if (ageDays <= 7) {
      score += 3;
      reasons.push("posted within 7 days");
    } else if (ageDays <= 14) {
      score += 1;
      reasons.push("posted within 14 days");
    }
  }

  return { score: Math.min(SCORE_WEIGHTS.hiringSignals, score), reasons };
}

function scoreDescriptionQuality(job) {
  const description = String(job.description || "");
  if (description.length >= 600) {
    return { score: 5, concern: "" };
  }
  if (description.length >= 150) {
    return { score: 3, concern: "" };
  }
  return { score: 0, concern: "missing or thin description" };
}

function riskPenalties(job, profileSignals, textNorm) {
  const penalties = [];

  if (profileSignals.requiresSponsorship && /\b(no sponsorship|not sponsor|without sponsorship|must be authorized|legally authorized to work)\b/.test(textNorm)) {
    penalties.push({ points: -15, reason: "possible sponsorship/work authorization mismatch" });
  }
  if (/\b(security clearance|secret clearance|top secret|citizen only|citizenship required)\b/.test(textNorm)) {
    penalties.push({ points: -8, reason: "clearance/citizenship requirement" });
  }
  if (/\bunpaid\b/.test(textNorm)) {
    penalties.push({ points: -15, reason: "unpaid role" });
  }
  if (!/\b(engineer|developer|software|data|ai|machine learning|analyst|programmer|application)\b/.test(normalizeText(job.title))) {
    penalties.push({ points: -8, reason: "title is outside target engineering roles" });
  }

  return penalties;
}

function scoreJob(job, profileSignals, rankInputIndex) {
  const fullText = jobText(job);
  const textNorm = normalizeText(fullText);
  const textCompact = compactText(fullText);
  const titleNorm = normalizeText(job.title);

  const targetRole = scoreTargetRole(job, profileSignals, textNorm, textCompact);
  const skillMatch = scoreSkillMatch(job, profileSignals, titleNorm, textNorm, textCompact);
  const levelFit = scoreLevelFit(job, textNorm);
  const locationFit = scoreLocationFit(job, profileSignals);
  const hiringSignals = scoreHiringSignals(job);
  const descriptionQuality = scoreDescriptionQuality(job);
  const penalties = riskPenalties(job, profileSignals, textNorm);
  if (descriptionQuality.concern) {
    penalties.push({ points: -5, reason: descriptionQuality.concern });
  }

  const positiveScore =
    targetRole.score +
    skillMatch.score +
    levelFit.score +
    locationFit.score +
    hiringSignals.score +
    descriptionQuality.score;
  const penaltyScore = penalties.reduce((sum, penalty) => sum + penalty.points, 0);
  const score = clamp(Math.round(positiveScore + penaltyScore), 0, 100);

  const reasons = [
    targetRole.reason,
    skillMatch.matches.length > 0 ? `matches ${skillMatch.matches.slice(0, 6).map((match) => match.term).join(", ")}` : "",
    locationFit.reason,
    hiringSignals.reasons.join(", "),
  ].filter(Boolean);

  const concerns = [
    ...levelFit.concerns,
    ...penalties.map((penalty) => penalty.reason),
  ];

  return {
    rankInputIndex,
    score,
    fitTier: score >= 75 ? "strong" : score >= 65 ? "good" : score >= 55 ? "possible" : "low",
    jobId: job.jobId || "",
    title: job.title || "",
    company: job.company || "",
    location: job.location || "",
    postedDate: job.postedDate || job.posted || "",
    easyApply: String(job.easyApply ?? ""),
    jobUrl: job.jobUrl || job.detailUrl || "",
    detailUrl: job.detailUrl || "",
    descriptionSource: job.descriptionSource || "",
    scoreBreakdown: {
      targetRole: targetRole.score,
      skillMatch: skillMatch.score,
      levelFit: levelFit.score,
      locationFit: locationFit.score,
      hiringSignals: hiringSignals.score,
      descriptionQuality: descriptionQuality.score,
      penalties: penaltyScore,
    },
    matchedTargetRole: targetRole.role,
    matchedProfileTerms: skillMatch.matches.slice(0, 12).map((match) => match.term),
    reasons,
    concerns: uniqueStrings(concerns),
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function flattenForCsv(result, rank) {
  return {
    rank: result.rank || rank + 1,
    score: result.score,
    fitTier: result.fitTier,
    jobId: result.jobId,
    title: result.title,
    company: result.company,
    location: result.location,
    postedDate: result.postedDate,
    easyApply: result.easyApply,
    jobUrl: result.jobUrl,
    matchedTargetRole: result.matchedTargetRole,
    matchedProfileTerms: result.matchedProfileTerms.join("; "),
    reasons: result.reasons.join(" | "),
    concerns: result.concerns.join(" | "),
    scoreBreakdownJson: JSON.stringify(result.scoreBreakdown),
    descriptionSource: result.descriptionSource,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.h) {
    console.log(usage());
    return;
  }

  if (!args.jobs || !args.profile) {
    console.error(usage());
    process.exit(2);
  }

  const top = Number(args.top || 15);
  const minScore = Number(args["min-score"] || 0);
  const profilePaths = [args.profile, args["supplemental-profile"]].filter(Boolean);
  const profileDocuments = profilePaths.filter((profilePath) => fs.existsSync(profilePath)).map(readJson);

  if (profileDocuments.length === 0) {
    throw new Error("No readable profile files were provided.");
  }

  const { jobs, metadata } = loadJobs(args.jobs);
  if (jobs.length === 0) {
    throw new Error(`No jobs found in ${args.jobs}`);
  }

  const profileSignals = buildProfileSignals(profileDocuments);
  const ranked = jobs
    .map((job, index) => scoreJob(job, profileSignals, index))
    .sort((left, right) => right.score - left.score || left.rankInputIndex - right.rankInputIndex);

  const shortlisted = ranked
    .filter((job) => job.score >= minScore)
    .slice(0, top)
    .map(({ rankInputIndex, ...job }, index) => ({ rank: index + 1, ...job }));
  const output = {
    generatedAt: new Date().toISOString(),
    sourceJobsPath: path.resolve(args.jobs),
    sourceJobCount: jobs.length,
    sourceScrapedAt: metadata.scrapedAt || "",
    scoring: {
      weights: SCORE_WEIGHTS,
      minScore,
      top,
      rule: "transparent heuristic: target-role fit, profile-term overlap, level fit, location fit, hiring signals, description quality, and risk penalties",
    },
    profileSignalSummary: {
      targetRoleCount: profileSignals.targetRoles.length,
      profileTermCount: profileSignals.skillTerms.length,
      usesSupplementalProfile: profilePaths.length > 1 && fs.existsSync(args["supplemental-profile"] || ""),
    },
    shortlistedCount: shortlisted.length,
    jobs: shortlisted,
  };

  if (args["output-json"]) {
    ensureDirectory(args["output-json"]);
    fs.writeFileSync(args["output-json"], `${JSON.stringify(output, null, 2)}\n`, "utf8");
  }

  if (args["output-csv"]) {
    const csvRows = shortlisted.map(flattenForCsv);
    writeCsv(args["output-csv"], csvRows, [
      "rank",
      "score",
      "fitTier",
      "jobId",
      "title",
      "company",
      "location",
      "postedDate",
      "easyApply",
      "jobUrl",
      "matchedTargetRole",
      "matchedProfileTerms",
      "reasons",
      "concerns",
      "scoreBreakdownJson",
      "descriptionSource",
    ]);
  }

  console.log(
    JSON.stringify(
      {
        sourceJobCount: jobs.length,
        shortlistedCount: shortlisted.length,
        topScore: shortlisted[0]?.score ?? ranked[0]?.score ?? 0,
        outputJson: args["output-json"] || "",
        outputCsv: args["output-csv"] || "",
      },
      null,
      2
    )
  );
}

main();
