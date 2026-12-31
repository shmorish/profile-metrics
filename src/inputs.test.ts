import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { applyInputs } from "./inputs";

test("applyInputs maps inputs and ignores empty ones", () => {
  const env: NodeJS.ProcessEnv = {
    "INPUT_LANGUAGES-EXCLUDE": "CSS",
    INPUT_USER: "octocat",
    INPUT_LANGUAGES: "",
    METRICS_USER: "old",
    METRICS_LANGUAGES: "commits",
  };
  applyInputs(env);
  assert.equal(env.METRICS_LANGUAGES_EXCLUDE, "CSS");
  assert.equal(env.METRICS_USER, "octocat");
  assert.equal(env.METRICS_LANGUAGES, "commits");
});

test("every input declared in action.yml is mapped", () => {
  const yml = readFileSync(new URL("../action.yml", import.meta.url), "utf8");
  const names = [...yml.matchAll(/^  ([a-z-]+):$/gm)].map((m) => m[1]);
  assert.equal(names.length, 9);
  for (const name of names) {
    const env: NodeJS.ProcessEnv = { [`INPUT_${name.toUpperCase()}`]: "x" };
    applyInputs(env);
    assert.equal(Object.keys(env).length, 2, name);
  }
});
