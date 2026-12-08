// The New profile and Delete profile dialogs under Node: Herdr's modules are stubbed;
// the real filesystem, core.js, host.js and manage.js run.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

register("./stub-loader.mjs", import.meta.url);
const { find, textOf } = await import("./stubs/gpui-kit.mjs");
const { default: AgentProfiles } = await import("../agent-profiles/mods/agent-profiles/main.js");

const AGENTS = [
  { key: "antigravity", name: "Antigravity", run: ["agy"], installed: true },
  { key: "claude", name: "Claude Code", run: ["claude"], installed: true },
  { key: "pi", name: "Pi", run: ["pi"], installed: true },
  { key: "dsh-tui", name: "DeepSeek Harness", run: ["dsh-tui"], installed: true },
  { key: "amp", name: "Amp", run: ["amp"], installed: false },
];

let root;
const dir = (name) => join(root, "agent-profiles", name);
const seed = (name, files) => {
  mkdirSync(dir(name), { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(join(dir(name), file), text);
};

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "ap-manage-")));
  seed("general", { "profile.json": '{"harness":"antigravity","bypass":true}\n', "AGENTS.md": "# Shared\n" });
  seed("klik-agent", { "profile.json": '{"harness":"antigravity","cwd":"~/Klik","include":["general"]}\n' });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function app({ view = "create", profile = null, picked = null, rmFails = false } = {}) {
  const env = {
    execs: [],
    notified: [],
    closed: [],
    runs: [],
    picked,
    appHome: () => root,
    home: () => "/Users/me",
    theme: () => new Proxy({}, { get: () => "#000000" }),
    window: () => ({ platform: "macos" }),
    focused: () => ({ space: "s1", pane: "pA", terminal: "t1" }),
    spaces: () => [{ id: "s1", machine: null }],
    panes: () => [{ pane: "pA", terminal: "t1", cwd: "/work", status: null, zoomed: false, program: { shell: true } }],
    terminals: () => [],
    knownAgents: async () => AGENTS,
    props: () => ({ view, profile, pane: "pA", overlay: `ov-${view}` }),
    closeOverlay: (id) => env.closed.push(id),
    notify: (n) => env.notified.push(n),
    openOverlay: () => "ov",
    pickFolder: async () => env.picked,
    run: (name, args) => (env.runs.push([name, args]), null),
    writeTextFile: async (path, text, expected) => {
      const now = existsSync(path) ? readFileSync(path, "utf8") : null;
      if (now !== expected) throw new Error("the file already exists");
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      return null;
    },
    hc: async () => ({ code: 0, stdout: "", stderr: "" }),
    exec: async (cmd, args) => {
      if (cmd === "rm" && args[0] === "-rf" && args[1] === "--") {
        if (rmFails) return { code: 1, stdout: "", stderr: "permission denied" };
        rmSync(args[2], { recursive: true, force: true });
        return { code: 0, stdout: "", stderr: "" };
      }
      env.execs.push([cmd, ...args]);
      return { code: 0, stdout: "", stderr: "" };
    },
  };
  globalThis.__herdr = env;
  return env;
}

async function openDialog(env = app()) {
  let pending;
  const cx = {
    spawn: (fn) => { pending = fn(cx); },
    timer: { after() {}, every() {} },
    focus_handle: () => ({ focus() {} }),
    notify() {},
    stop_propagation() {},
  };
  const mod = new AgentProfiles();
  mod.init({}, cx);
  await pending;
  const click = async (id) => {
    const el = find(mod.render(cx), id);
    assert.ok(el, `no element ${id}`);
    assert.ok(el.$on.on_click, `${id} is not clickable`);
    el.$on.on_click({}, cx);
    await pending;
  };
  const type = (value) => {
    mod.part.input.value_ = value;
    mod.part.input.handlers.change({}, cx);
  };
  return { env, cx, mod, tree: () => mod.render(cx), click, type, settle: async () => { await pending; } };
}

test("New profile creates a valid profile with chosen harness, folder, bypass and attached instructions", async () => {
  const { env, tree, click, type } = await openDialog(app({ view: "create", picked: "/Users/me/bilibili" }));
  assert.equal(find(tree(), "ap-c-save").$on.on_click, undefined, "disabled until a valid name is entered");

  type("klik-agent");
  assert.match(textOf(tree()), /already exists/);
  assert.equal(find(tree(), "ap-c-save").$on.on_click, undefined);

  type("bili-agent");
  await click("ap-c-harness-pi");
  await click("ap-c-folder");
  await click("ap-c-bypass");
  await click("ap-c-include-general");
  await click("ap-c-save");

  assert.deepEqual(JSON.parse(readFileSync(join(dir("bili-agent"), "profile.json"), "utf8")), {
    harness: "pi",
    cwd: "~/bilibili",
    include: ["general"],
    bypass: true,
  });
  assert.deepEqual(env.closed, ["ov-create"]);
  assert.deepEqual(env.runs, [["agent-profiles.reload", undefined]]);
  assert.deepEqual(env.notified, []);
});

test("Create & edit instructions also creates the harness's native document and opens it", async () => {
  const { env, click, type } = await openDialog(app({ view: "create" }));
  type("bili-general");
  await click("ap-c-save-doc");
  assert.equal(existsSync(join(dir("bili-general"), "profile.json")), true);
  assert.equal(readFileSync(join(dir("bili-general"), "GEMINI.md"), "utf8"), "");
  assert.deepEqual(env.execs, [["open", "-t", join(dir("bili-general"), "GEMINI.md")]]);
  assert.deepEqual(env.closed, ["ov-create"]);
});

test("pressing Enter in Name creates the profile; Escape or Cancel writes nothing", async () => {
  const cancelled = await openDialog(app({ view: "create" }));
  cancelled.type("temp-agent");
  cancelled.tree().$on.on_key_down({ key: "escape" }, cancelled.cx);
  assert.equal(existsSync(dir("temp-agent")), false);
  assert.deepEqual(cancelled.env.closed, ["ov-create"]);

  const submitted = await openDialog(app({ view: "create" }));
  submitted.type("bili-fast");
  submitted.mod.part.input.handlers.submit({}, submitted.cx);
  await submitted.settle();
  assert.deepEqual(JSON.parse(readFileSync(join(dir("bili-fast"), "profile.json"), "utf8")), {
    harness: "antigravity",
  });
  assert.deepEqual(submitted.env.closed, ["ov-create"]);
});

test("Delete profile dialog warns when attached by others, cancels without deleting, and deletes on confirm or Enter", async () => {
  const shared = await openDialog(app({ view: "delete", profile: "general" }));
  assert.match(textOf(shared.tree()), /Attached by klik-agent/);
  await shared.click("ap-d-cancel");
  assert.equal(existsSync(dir("general")), true);
  assert.deepEqual(shared.env.closed, ["ov-delete"]);

  const doomed = await openDialog(app({ view: "delete", profile: "klik-agent" }));
  doomed.tree().$on.on_key_down({ key: "enter" }, doomed.cx);
  await doomed.settle();
  assert.equal(existsSync(dir("klik-agent")), false);
  assert.deepEqual(doomed.env.closed, ["ov-delete"]);
  assert.deepEqual(doomed.env.runs, [["agent-profiles.reload", undefined]]);
});

test("Delete profile dialog surfaces a failure in an error toast and stays open", async () => {
  const failed = await openDialog(app({ view: "delete", profile: "klik-agent", rmFails: true }));
  await failed.click("ap-d-confirm");
  assert.equal(existsSync(dir("klik-agent")), true);
  assert.equal(failed.env.notified.length, 1);
  assert.equal(failed.env.notified[0].level, "error");
  assert.match(failed.env.notified[0].body, /permission denied/);
  assert.deepEqual(failed.env.closed, []);
});
