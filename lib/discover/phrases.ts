export function readPhrase(input: string): { view: "people" | "projects" | "events"; q: string; skill: string; note: string } | null {
  const text = input.trim().replace(/\s+/g, " ");
  const people = text.match(/^people who know ([a-z0-9][a-z0-9 ]*)$/i);
  if (people?.[1]) {
    const name = people[1].trim();
    const skill = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (!skill) return null;
    return {
      view: "people",
      q: "",
      skill,
      note: `Read as people who know ${name}. Other searches stay a word search. There is no language model.`,
    };
  }
  const projects = text.match(/^projects about ([a-z0-9][a-z0-9 ]*)$/i);
  if (projects?.[1]) {
    const topic = projects[1].trim();
    return {
      view: "projects",
      q: topic,
      skill: "",
      note: `Read as projects about ${topic}. There is no language model.`,
    };
  }
  const events = text.match(/^events about ([a-z0-9][a-z0-9 ]*)$/i);
  if (events?.[1]) {
    const topic = events[1].trim();
    return {
      view: "events",
      q: topic,
      skill: "",
      note: `Read as events about ${topic}. There is no language model.`,
    };
  }
  return null;
}
