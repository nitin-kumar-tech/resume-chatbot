import { ResumeBot } from "./engine.js";
import { loadEmbedder } from "./model.js";

const $ = (id) => document.getElementById(id);
const wide = matchMedia("(min-width: 861px)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// Build elements with textContent only, so neither the resume file nor a
// visitor's question can inject HTML into the page.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}

function link(url, label = url) {
  return /^https?:\/\//.test(url) ? el("a", { href: url, target: "_blank", rel: "noopener", textContent: label }) : label;
}

function withLinks(text) {
  return text.split(/(https?:\/\/\S+)/).map((part) => link(part));
}

function renderResume(r) {
  const section = (id, title, ...content) => el("section", { id }, el("h3", { textContent: title }), ...content);
  const item = (id, title, side, ...content) =>
    el("div", { id, className: "item" }, el("h4", {}, title, side ? el("span", { textContent: side }) : null), ...content);
  const c = r.contact ?? {};

  $("resume").replaceChildren(
    ...[
      r.isSample && el("p", { className: "sample", textContent: "Sample resume. Edit resume.json to add your own." }),
      el("section", { id: "about" },
        el("h2", { textContent: r.name }),
        el("p", { className: "role", textContent: [r.title, r.location].filter(Boolean).join(" · ") }),
        el("p", { textContent: r.summary }),
        r.availability && el("p", { textContent: r.availability })),
      Object.values(c).some(Boolean) && el("section", { id: "contact" },
        el("p", { className: "contact" },
          c.email && el("a", { href: `mailto:${c.email}`, textContent: c.email }),
          ...["github", "linkedin", "website"].filter((k) => c[k]).map((k) => link(c[k], { github: "GitHub", linkedin: "LinkedIn", website: "Website" }[k])))),
      Object.keys(r.skills ?? {}).length > 0 && section("skills", "Skills",
        el("dl", {}, ...Object.entries(r.skills).flatMap(([group, items]) => [
          el("dt", { textContent: group }), el("dd", { textContent: items.join(", ") })]))),
      r.projects?.length && section("projects", "Projects",
        ...r.projects.map((p, i) => item(`project-${i}`, p.name, "",
          el("p", { textContent: p.description }),
          el("p", { className: "tech" }, (p.tech ?? []).join(", "), p.link ? " · " : null, p.link ? link(p.link, "View code") : null)))),
      r.experience?.length && section("experience", "Experience",
        ...r.experience.map((e, i) => item(`experience-${i}`, `${e.role}, ${e.company}`, e.period,
          el("ul", {}, ...(e.points ?? []).map((p) => el("li", { textContent: p })))))),
      r.education?.length && section("education", "Education",
        ...r.education.map((e, i) => item(`education-${i}`, e.degree, e.period,
          el("p", { textContent: [e.school, e.details].filter(Boolean).join(". ") })))),
    ].filter(Boolean)
  );
}

function highlight(id, scroll) {
  document.querySelectorAll(".source").forEach((node) => node.classList.remove("source"));
  const node = id && $(id);
  if (!node) return;
  node.classList.add("source");
  if (scroll) node.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "center" });
}

function addMessage(who, text, source) {
  const message = el("div", { className: `message ${who}` }, el("p", {}, ...withLinks(text)));
  if (source) {
    const button = el("button", { type: "button", className: "show", textContent: "Show on resume" });
    button.addEventListener("click", () => highlight(source, true));
    message.append(button);
  }
  $("log").append(message);
  $("log").scrollTop = $("log").scrollHeight;
}

async function start() {
  const response = await fetch("resume.json");
  if (!response.ok) throw new Error(`resume.json returned ${response.status}`);
  const resume = await response.json();
  const bot = new ResumeBot(resume);

  renderResume(resume);
  document.title = `${resume.name} – resume chatbot`;
  $("chat-title").textContent = `Ask about ${resume.name}`;
  addMessage("bot", "Ask me anything about this resume. I only answer from what's on it, and I mark the part I used.");

  let queue = Promise.resolve();
  const ask = (question) => {
    addMessage("user", question);
    queue = queue.then(async () => {
      const { answer, source } = await bot.ask(question);
      addMessage("bot", answer, source);
      highlight(source, wide.matches);
    }).catch((error) => {
      console.error(error);
      addMessage("bot", "Something went wrong with that question. Please try again.");
    });
  };

  // Only suggest questions this resume can answer.
  const suggestions = [
    [resume.projects?.length, "What projects have you built?"],
    [Object.keys(resume.skills ?? {}).length, "What are your skills?"],
    [resume.education?.length, "What are you studying?"],
    [resume.availability, "Are you available for work?"],
    [Object.values(resume.contact ?? {}).some(Boolean), "How can I contact you?"],
  ];
  for (const [, question] of suggestions.filter(([available]) => available)) {
    const chip = el("button", { type: "button", textContent: question });
    chip.addEventListener("click", () => ask(question));
    $("suggestions").append(chip);
  }
  $("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const question = $("question").value.trim();
    if (!question) return;
    $("question").value = "";
    ask(question);
  });

  $("status").textContent = "Ready with keyword matching. Loading the AI model…";
  try {
    await bot.useModel(await loadEmbedder());
    $("status").textContent = "AI model ready. It runs in your browser, so your questions stay on this device.";
  } catch (error) {
    console.warn("AI model unavailable, using keyword matching.", error);
    $("status").textContent = "Using keyword matching, because the AI model could not load.";
  }
}

start().catch((error) => {
  console.error(error);
  $("status").textContent = location.protocol === "file:"
    ? "Start a local server to run this page. The README shows how."
    : "Could not load resume.json. Check the file for a typo.";
});
