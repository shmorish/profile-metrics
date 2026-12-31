/** Action inputs (`with:`) and the environment variables they set. */
const INPUTS: Record<string, string> = {
  token: "GITHUB_TOKEN",
  user: "METRICS_USER",
  order: "METRICS_ORDER",
  terminal: "METRICS_TERMINAL",
  activity: "METRICS_ACTIVITY",
  languages: "METRICS_LANGUAGES",
  "languages-exclude": "METRICS_LANGUAGES_EXCLUDE",
  output: "METRICS_OUTPUT",
  "terminal-output": "METRICS_TERMINAL_OUTPUT",
};

/**
 * Copies action inputs onto the variables the generator reads. The runner passes
 * each input as INPUT_<NAME> (hyphens kept) and omitted ones as "", so empty
 * values leave the variable alone.
 */
export function applyInputs(env: NodeJS.ProcessEnv): void {
  for (const [input, variable] of Object.entries(INPUTS)) {
    const value = env[`INPUT_${input.toUpperCase()}`]?.trim();
    if (value) env[variable] = value;
  }
}
