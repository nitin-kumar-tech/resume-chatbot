// The chatbot's "brain". It never writes facts of its own: every answer is
// assembled from resume.json, and the AI model only picks which one fits.

const STOPWORDS = new Set(
  `a an and any about are as at be been being but by can could did do does ever for from
  get give good got had has have hello hey hi how i if in into is it its know list
  me more much my of on or please say see show so some tell than that the their them there
  these they this those to us use used using very was we were what when where which who why
  will with work worked working would you your yours yourself he she his her him
  experience experienced familiar proficient comfortable skilled knowledge background
  resume cv candidate person anything something also`.split(/\s+/)
);

export const MODEL_THRESHOLD = 0.52;
export const KEYWORD_THRESHOLD = 0.5;

export const NOT_FOUND =
  "That's not on the resume, so I won't guess. Try one of the suggested questions.";

const listText = (items) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const sentence = (text) => (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

const stem = (word) =>
  word.length > 4 ? word.replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, "") : word;

export function tokens(text) {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9+#.]*/g) ?? [])
    .map((word) => word.replace(/\.+$/, ""))
    .filter((word) => word && !STOPWORDS.has(word))
    .map(stem);
}

// Whole-word match. One- and two-letter names such as "C" or "Go" must match
// case too, otherwise "where did you go" would count as the Go language.
export function mentions(text, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const flags = name.length <= 2 ? "" : "i";
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9+#])`, flags).test(text);
}

// Turn the resume into a list of possible answers. `phrases` are example
// questions the visitor's question is compared with; `source` is the part of
// the page to highlight; `name` marks entries that can be asked for by name.
export function buildEntries(resume) {
  const entries = [];
  const add = (entry) => entries.push(entry);
  const { skills = {}, projects = [], experience = [], education = [], contact = {}, faq = [] } = resume;

  add({
    source: "about",
    phrases: ["Who are you?", "What is your name?", "Tell me about yourself", "Introduce yourself", "Give me a summary of this person", "What do you do?"],
    answer: `I'm ${resume.name}. ${sentence(resume.summary)}`,
  });
  if (resume.location) {
    add({
      source: "about",
      phrases: ["Where are you located?", "Where do you live?", "Which city are you based in?", "Can you work remotely?"],
      answer: `Location on the resume: ${sentence(resume.location)}`,
    });
  }
  if (resume.availability) {
    add({
      source: "about",
      phrases: ["Are you available for work?", "Are you looking for a job?", "Are you open to freelance projects or internships?", "Can I hire you?"],
      answer: sentence(resume.availability),
    });
  }

  const groups = Object.entries(skills).filter(([, items]) => items.length);
  if (groups.length) {
    add({
      source: "skills",
      phrases: ["What are your skills?", "What is your tech stack?", "Which programming languages do you know?", "What tools and technologies do you use?", "What frameworks have you used?"],
      answer: `Skills on the resume:\n${groups.map(([group, items]) => `• ${group}: ${items.join(", ")}`).join("\n")}`,
    });
  }
  for (const [group, items] of groups) {
    for (const skill of items) {
      const usedIn = projects.filter((p) => (p.tech ?? []).includes(skill)).map((p) => p.name);
      add({
        source: "skills",
        name: skill,
        phrases: [],
        answer: `${skill} is on the resume under ${group}.${usedIn.length ? ` Projects that use it: ${listText(usedIn)}.` : ""}`,
      });
    }
  }

  if (projects.length) {
    add({
      source: "projects",
      phrases: ["What projects have you built?", "Show me your work", "What have you made?", "Tell me about your portfolio", "What is your best project?"],
      answer: `Projects on the resume:\n${projects.map((p) => `• ${p.name}: ${sentence(p.description)}`).join("\n")}`,
    });
  }
  projects.forEach((p, i) =>
    add({
      source: `project-${i}`,
      name: p.name,
      phrases: [`Tell me about the ${p.name} project`, p.description, ...(p.questions ?? [])],
      answer: `${p.name}: ${sentence(p.description)}${p.tech?.length ? ` Built with ${listText(p.tech)}.` : ""}${p.link ? `\n${p.link}` : ""}`,
    })
  );

  // Tools used in a project but missing from the skills list can still be asked for by name.
  const listed = new Set(groups.flatMap(([, items]) => items.map((skill) => skill.toLowerCase())));
  projects.forEach((p, i) => {
    for (const tool of p.tech ?? []) {
      if (listed.has(tool.toLowerCase())) continue;
      listed.add(tool.toLowerCase());
      const usedIn = projects.filter((other) => (other.tech ?? []).includes(tool)).map((other) => other.name);
      add({ source: `project-${i}`, name: tool, phrases: [], answer: `${tool} is on the resume. Projects that use it: ${listText(usedIn)}.` });
    }
  });

  if (experience.length) {
    add({
      source: "experience",
      phrases: ["What is your work experience?", "Where have you worked?", "Have you done any internships?", "What was your last job?", "How many years of experience do you have?"],
      answer: `Experience on the resume:\n${experience.map((e) => `• ${e.role}, ${e.company} (${e.period})`).join("\n")}`,
    });
  }
  experience.forEach((e, i) =>
    add({
      source: `experience-${i}`,
      name: e.company,
      phrases: [`What did you do at ${e.company}?`, `What were your responsibilities as ${e.role}?`, ...(e.points ?? [])],
      answer: `${e.role} at ${e.company} (${e.period}).\n${(e.points ?? []).map((p) => `• ${p}`).join("\n")}`.trim(),
    })
  );

  if (education.length) {
    add({
      source: "education",
      phrases: ["What is your education?", "Where did you study?", "What degree do you have?", "Which college or university did you go to?", "When do you graduate?"],
      answer: `Education on the resume:\n${education.map((e) => `• ${e.degree}, ${e.school} (${e.period})${e.details ? `. ${sentence(e.details)}` : ""}`).join("\n")}`,
    });
  }

  const channels = Object.entries(contact).filter(([, value]) => value);
  if (channels.length) {
    const labels = { email: "Email", phone: "Phone", github: "GitHub", linkedin: "LinkedIn", website: "Website" };
    add({
      source: "contact",
      phrases: ["How can I contact you?", "What is your email address?", "How do I get in touch?", "Do you have a GitHub or LinkedIn profile?"],
      answer: `You can reach me here:\n${channels.map(([key, value]) => `• ${labels[key] ?? key}: ${value}`).join("\n")}`,
    });
  }

  for (const item of faq) add({ source: "about", phrases: item.questions, answer: item.answer });

  // Common questions a resume doesn't answer. Without these, "What is your
  // biggest weakness?" would match the strengths answer. The small penalty lets
  // a faq entry in resume.json win when it covers the same question.
  add({
    source: null,
    penalty: 0.1,
    phrases: [
      "What is your biggest weakness?", "What is your salary expectation?", "How much do you charge?", "How old are you?",
      "Are you married?", "What is your religion?", "What are your hobbies?",
      ...(contact.phone ? [] : ["What is your phone number?"]),
    ],
    answer: NOT_FOUND,
  });
  return entries;
}

const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);

function keywordScore(questionTokens, phrase) {
  const phraseTokens = new Set(tokens(phrase));
  if (!questionTokens.length || !phraseTokens.size) return 0;
  const shared = questionTokens.filter((t) => phraseTokens.has(t)).length;
  return shared / Math.max(1, Math.min(questionTokens.length, phraseTokens.size + 1));
}

export class ResumeBot {
  constructor(resume) {
    this.entries = buildEntries(resume);
    this.phrases = this.entries.flatMap((entry) => entry.phrases.map((text) => ({ text, entry })));
    this.vocabulary = new Set(this.entries.flatMap((e) => [...e.phrases, e.answer, e.name ?? ""].flatMap(tokens)));
    this.embed = null;
  }

  // `embed` turns a list of texts into unit-length vectors. Until it is
  // supplied, the bot matches on shared keywords instead.
  async useModel(embed) {
    const vectors = await embed(this.phrases.map((p) => p.text));
    this.phrases.forEach((p, i) => (p.vector = vectors[i]));
    this.embed = embed;
  }

  async ask(question) {
    const text = question.trim();
    if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b[\s!.,]*(there)?[\s!.,]*$/i.test(text)) {
      return { answer: "Hello! Ask me anything about this resume.", source: null, score: 1 };
    }
    if (/^(thanks|thank you|ok|okay|great|bye|goodbye)\b[\s!.,]*(you|so much|a lot)?[\s!.,]*$/i.test(text)) {
      return { answer: "You're welcome. Ask me more any time.", source: null, score: 1 };
    }

    const unknown = tokens(text).filter((t) => !this.vocabulary.has(t));

    // Something on the resume was asked for by name: no guessing needed.
    const named = this.entries.filter((e) => e.name && mentions(text, e.name));
    if (named.length) {
      let answer = named.map((e) => e.answer).join("\n\n");
      if (unknown.length && /\b(and|or)\b|,/i.test(text)) {
        answer += "\n\nI couldn't find everything else you mentioned on the resume.";
      }
      return { answer, source: named[0].source, score: 1 };
    }

    const { entry, score } = await this.bestMatch(text);
    if (!entry || score < (this.embed ? MODEL_THRESHOLD : KEYWORD_THRESHOLD)) {
      return { answer: NOT_FOUND, source: null, score };
    }

    // "Do you know Rust?" is close to the skills answer, but a bare list could
    // read as a yes. Say plainly that the thing asked about was not found.
    const asksSpecifically = /^(do|does|did|can|could|have|has|is|are|were|was)\b|\b(with|at|in)\b/i.test(text);
    const specific = unknown.length && asksSpecifically && ["skills", "experience", "projects", "education"].includes(entry.source);
    return {
      answer: specific ? `I can't find that exact thing on the resume. This is the closest part.\n\n${entry.answer}` : entry.answer,
      source: entry.source,
      score,
    };
  }

  async bestMatch(text) {
    let score;
    if (this.embed) {
      const [vector] = await this.embed([text]);
      score = (p) => dot(vector, p.vector);
    } else {
      const questionTokens = tokens(text);
      score = (p) => keywordScore(questionTokens, p.text);
    }
    let best = { entry: null, score: 0 };
    for (const p of this.phrases) {
      const value = score(p) - (p.entry.penalty ?? 0);
      if (value > best.score) best = { entry: p.entry, score: value };
    }
    return best;
  }
}
