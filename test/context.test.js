import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { HARNESSES, planLaunch, pickDoc, newDocName, problem } from "../agent-profiles/mods/agent-profiles/core.js";

// Stand in for the interactive executable at the process boundary. Read the actual file
// while the session is alive, then check its lifetime and mode from outside that process.
const inspect = `
  const fs = require('node:fs');
  const args = process.argv.slice(1);
  const dir = args.pop();
  console.log(JSON.stringify({ args, dir, cwd: process.cwd(), mode: fs.statSync(dir).mode & 0o777,
    files: fs.readdirSync(dir), text: fs.readFileSync(dir + '/GEMINI.md', 'utf8') }));
  process.exitCode = 7;
`;
test("Antigravity reports its UTF-8 limit before launch, including separators", () => {
  const profile = { harness: "antigravity", docs: [{ text: "🦉".repeat(5999) }, { text: "ab" }] };
  assert.equal(problem(profile, { installed: true }), null);
  profile.docs[1].text += "c";
  assert.match(problem(profile, { installed: true }), /24,000-byte/);
});
const cases = [
  ["antigravity", "--add-dir", "--dangerously-skip-permissions"],
  ["gemini", "--include-directories", "--yolo"],
];
for (const [harness, flag, bypassFlag] of cases) {
  test(`${harness} launches isolated, ordered context in both folders and cleans it after the CLI exits`, async () => {
    const launch = async (mode, bypass) => {
      const docs = ["- shared $HOME `date`", `# ${mode}\n🦉\n'\"$(false)\n`].map((text) => ({ text }));
      const agent = { installed: true, run: [process.execPath, "-e", inspect, "--", "custom flag"] };
      const profile = { name: "review", harness, docs, bypass, cwd: "/tmp" };
      const plan = planLaunch({ profile, agent, shell: "/bin/bash", mode, home: "/", here: process.cwd() });
      assert.ifError(plan.error);
      assert.equal(plan.folder, mode === "here" ? process.cwd() : "/tmp");
      // Run the planned shell script. true stands in for the shell reopened at exit.
      const child = spawn(plan.argv[0], ["-c", plan.argv[4], "true", ...plan.argv.slice(6)], { cwd: plan.folder });
      let out = "", err = "";
      child.stdout.on("data", (data) => { out += data; });
      child.stderr.on("data", (data) => { err += data; });
      const status = await new Promise((resolve, reject) => child.once("error", reject).once("close", resolve));
      assert.equal(status, 0, err);
      const result = JSON.parse(out);
      assert.deepEqual(result.args, ["custom flag", ...HARNESSES[harness].noSandbox, ...(bypass ? [bypassFlag] : []), flag]);
      assert.equal(result.text, docs.map((d) => d.text).join("\n\n"));
      assert.deepEqual(result.files, ["GEMINI.md"]);
      assert.equal(result.mode, 0o700);
      assert.equal(existsSync(result.dir), false);
      return result.dir;
    };
    const [one, two] = await Promise.all([launch("here", false), launch("own", true)]);
    assert.notEqual(one, two);
  });
  test(`${harness} can edit native instructions and switch an existing profile`, () => {
    assert.equal(newDocName(harness), "GEMINI.md");
    assert.equal(pickDoc(harness, ["AGENTS.md", "CLAUDE.md", "GEMINI.md"]), "GEMINI.md");
    assert.equal(pickDoc(harness, ["CLAUDE.md", "AGENTS.md"]), "AGENTS.md");
    assert.equal(pickDoc(harness, ["CLAUDE.md"]), "CLAUDE.md");
    assert.equal(pickDoc("pi", ["GEMINI.md"]), "GEMINI.md");
  });
}
