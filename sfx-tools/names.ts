import { writeFileSync } from "node:fs";
import { SKILLS } from "../src/data/skills";
writeFileSync("/tmp/ec_skill_names.json", JSON.stringify(Object.fromEntries(SKILLS.map((s) => [s.id, s.name]))));
