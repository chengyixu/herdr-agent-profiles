// The options menu under Node: Herdr's modules are stubbed (test/stub-loader.mjs); the real
// filesystem, core.js, host.js and menu.js run. writeTextFile is a real compare-and-swap write.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

register("./stub-loader.mjs", import.meta.url);
const { find, textOf } = await import("./stubs/gpui-kit.mjs");
const { default: AgentProfiles } = await import("../agent-profiles/mods/agent-profiles/main.js");
const { menuHeight, menuItems, menuSize } = await import("../agent-profiles/mods/agent-profiles/menu.js");

const AGENTS = [
  { key: "claude", name: "Claude Code", run: ["claude"], installed: true, icon: "icons/claude.svg", tint: false },
  { key: "codex", name: "Codex", run: ["codex", "--no-daemon"], installed: true, icon: "icons/codex.svg", tint: false },
  { key: "pi", name: "Pi", run: ["pi"], installed: true, icon: "icons/pi.svg", tint: true },
  { key: "antigravity", name: "Antigravity", run: ["agy"], installed: true },
  { key: "amp", name: "Amp", run: ["amp"], installed: false, icon: "icons/amp.svg", tint: false },
  { key: "gemini", name: "Gemini", run: ["gemini"], installed: true, icon: "icons/gemini.svg", tint: true },
  { key: "dsh-tui", name: "DeepSeek Harness", run: ["dsh-tui"], installed: true, icon: "icons/dsh-tui.svg", tint: true },
];

let root;
const dir = (name) => join(root, "agent-profiles", name);
const profile = (name, files) => {
  mkdirSync(dir(name), { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(join(dir(name), file), text);
};
const json = (name) => JSON.parse(readFileSync(join(dir(name), "profile.json"), "utf8"));

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "ap-menu-")));
  profile("general", { "profile.json": '{"harness":"pi"}', "AGENTS.md": "# Shared\n" });
  profile("base", { "profile.json": '{"harness":"pi"}', "AGENTS.md": "# Base\n" });
  profile("klik", { "profile.json": '{ "harness": "pi", "cwd": "~/Klik", "include": ["general"] }\n', "AGENTS.md": "# Klik\n" });
  profile("panor", { "profile.json": '{"harness":"claude","include":["general"]}' });
  profile("broken", { "profile.json": "{nope" });
  profile("oddball", { "profile.json": '{"harness":"dsh-tui"}' });
  profile("risky", { "profile.json": '{"harness":"dsh-tui","bypass":true}' });
  profile("dangling", { "profile.json": '{"harness":"pi","include":["nowhere"]}', "AGENTS.md": "# D\n" });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function app({ name = "klik", platform = "macos", picked = null, writeFails = false, agents = AGENTS } = {}) {
  const env = {
    commands: [],
    execs: [],
    notified: [],
    closed: [],
    writes: 0,
    picked,
    appHome: () => root,
    home: () => "/Users/me",
    theme: () => new Proxy({}, { get: () => "#000000" }),
    window: () => ({ platform }),
    focused: () => ({ space: "s1", pane: "pOTHER", terminal: "t-other" }),
    spaces: () => [{ id: "s1", machine: null }],
    panes: () => [
      { pane: "pA", terminal: "t-a", cwd: "/work/a", status: null, zoomed: false, program: { shell: true } },
      { pane: "pOTHER", terminal: "t-other", cwd: "/work/other", status: null, zoomed: false, program: { shell: true } },
    ],
    terminals: () => [],
    knownAgents: async () => agents,
    props: () => ({ view: "menu", profile: name, pane: "pA", overlay: "ov-menu" }),
    closeOverlay: (id) => env.closed.push(id),
    notify: (n) => env.notified.push(n),
    openOverlay: () => "ov",
    pickFolder: async () => env.picked,
    // A real compare-and-swap write, as Herdr's: null creates a new file, else the file must still match.
    writeTextFile: async (path, text, expected) => {
      if (writeFails) throw new Error("the file changed since it was read");
      const now = existsSync(path) ? readFileSync(path, "utf8") : null;
      if (now !== expected) throw new Error("the file changed since it was read");
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      env.writes++;
      return null;
    },
    runs: [],
    run: (name, args) => (env.runs.push([name, args]), null),
    labelled: [],
    hc: async (args) => (env.labelled.push(args), { code: 0, stdout: "", stderr: "" }),
    exec: async (cmd, args) => {
      if (cmd === "sh") return { code: 0, stdout: "/bin/zsh", stderr: "" };
      if (cmd === "rm" && args[0] === "-rf" && args[1] === "--") {
        rmSync(args[2], { recursive: true, force: true });
        return { code: 0, stdout: "", stderr: "" };
      }
      if (cmd === "herdr-app") {
        const [, n, j] = args;
        env.commands.push([n, JSON.parse(j)]);
        return { code: 0, stdout: JSON.stringify(n === "terminal.open" ? { pane: "pNEW", terminal: "t9" } : { ok: true }), stderr: "" };
      }
      env.execs.push([cmd, ...args]);
      return { code: 0, stdout: "", stderr: "" };
    },
  };
  globalThis.__herdr = env;
  return env;
}

async function menu(env = app()) {
  let pending;
  const cx = { spawn: (fn) => { pending = fn(cx); }, timer: { after() {}, every() {} }, focus_handle: () => ({ focus() {} }), notify() {}, stop_propagation() {} };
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
  return { env, cx, mod, tree: () => mod.render(cx), click };
}
const checked = (tree, id) => /✓/.test(textOf(find(tree, id)));

test("the menu shows the profile's settings: harness, folder, attached profiles and its files", async () => {
  const { tree } = await menu();
  const t = tree();
  const text = textOf(t);
  assert.match(text, /klik/);
  assert.match(text, /Pi · general \+ AGENTS\.md/);
  for (const id of ["ap-m-here", "ap-m-own", "ap-m-harness", "ap-m-bypass", "ap-m-folder", "ap-m-nofolder", "ap-m-include-general", "ap-m-include-base", "ap-m-doc", "ap-m-json", "ap-m-reveal"]) {
    assert.ok(find(t, id), id);
  }
  assert.match(textOf(find(t, "ap-m-harness")), /Harness: Pi/);
  assert.equal(find(t, "ap-m-harness-pi"), null, "the harness list is on its own page");
  assert.match(textOf(find(t, "ap-m-folder")), /~\/Klik/);
  assert.ok(checked(t, "ap-m-include-general") && !checked(t, "ap-m-include-base"));
  assert.equal(find(t, "ap-m-include-panor"), null, "a profile without a document cannot be attached");
  assert.equal(find(t, "ap-m-include-klik"), null, "not itself");
});

test("the harness page lists the installed harnesses from the table, and what each can do", async () => {
  const { tree, click } = await menu();
  await click("ap-m-harness");
  const t = tree();
  for (const k of ["claude", "codex", "pi", "gemini"]) assert.ok(find(t, `ap-m-harness-${k}`), k);
  assert.equal(find(t, "ap-m-harness-amp"), null, "not installed");
  assert.equal(find(t, "ap-m-harness-dsh-tui"), null, "not in the table: nothing checked about it");
  assert.ok(checked(t, "ap-m-harness-pi") && !checked(t, "ap-m-harness-claude"));
  assert.match(textOf(find(t, "ap-m-harness-claude")), /instructions · bypass/);
  for (const key of ["antigravity", "gemini"]) {
    assert.match(textOf(find(t, `ap-m-harness-${key}`)), /instructions · bypass/);
  }
  await click("ap-m-back");
  assert.ok(find(tree(), "ap-m-folder"), "back on the main page");
});

for (const [key, binary] of [["antigravity", "agy"], ["gemini", "gemini"]]) {
  test(`choosing ${key} keeps the profile folder and includes and enables Start`, async () => {
    const { env, click } = await menu();
    await click("ap-m-harness");
    await click(`ap-m-harness-${key}`);
    assert.deepEqual(json("klik"), { harness: key, cwd: "~/Klik", include: ["general"] });
    await click("ap-m-own");
    const open = env.commands.find(([cmd]) => cmd === "terminal.open")[1];
    assert.equal(open.folder, "/Users/me/Klik");
    assert.ok(open.argv.includes(binary));
    assert.ok(open.argv.includes("# Shared\n\n\n# Klik\n"));
    assert.deepEqual(env.notified, []);
  });
}

test("choosing a harness rewrites profile.json, keeps the rest, and goes back to the main page", async () => {
  const { env, tree, click } = await menu();
  await click("ap-m-harness");
  await click("ap-m-harness-claude");
  assert.deepEqual(json("klik"), { harness: "claude", cwd: "~/Klik", include: ["general"] });
  assert.match(textOf(find(tree(), "ap-m-harness")), /Harness: Claude Code/);
  assert.deepEqual(env.closed, [], "the menu stays open for more changes");
  assert.deepEqual(env.notified, []);
});

test("a profile on a harness outside the table still shows it, checked, and can move to one in it", async () => {
  const { tree, click } = await menu(app({ name: "oddball" }));
  await click("ap-m-harness");
  assert.ok(checked(tree(), "ap-m-harness-dsh-tui"));
  await click("ap-m-harness-pi");
  assert.equal(json("oddball").harness, "pi");
  await click("ap-m-harness");
  assert.equal(find(tree(), "ap-m-harness-dsh-tui"), null);
});

test("the bypass toggle writes bypass: true, shows the harness's own flag, and turns off again", async () => {
  const { tree, click } = await menu();
  assert.ok(!checked(tree(), "ap-m-bypass"));
  assert.match(textOf(find(tree(), "ap-m-bypass")), /--approve/);
  await click("ap-m-bypass");
  assert.equal(json("klik").bypass, true);
  assert.ok(checked(tree(), "ap-m-bypass"));
  assert.match(textOf(tree()), /Pi · general \+ AGENTS\.md · bypass/);
  await click("ap-m-bypass");
  assert.equal("bypass" in json("klik"), false);
});

test("switching harness keeps bypass and shows the new harness's flag", async () => {
  const { tree, click } = await menu();
  await click("ap-m-bypass");
  await click("ap-m-harness");
  await click("ap-m-harness-claude");
  assert.equal(json("klik").bypass, true);
  assert.match(textOf(find(tree(), "ap-m-bypass")), /--dangerously-skip-permissions/);
});

test("a harness without a bypass flag cannot turn it on; one already on can be turned off", async () => {
  const off = await menu(app({ name: "oddball" }));
  assert.equal(find(off.tree(), "ap-m-bypass").$on.on_click, undefined);
  assert.match(textOf(find(off.tree(), "ap-m-bypass")), /not available for DeepSeek Harness/);
  const on = await menu(app({ name: "risky" }));
  assert.match(textOf(on.tree()), /dsh-tui has no bypass mode/);
  await on.click("ap-m-bypass");
  assert.equal("bypass" in json("risky"), false);
  assert.ok(find(on.tree(), "ap-m-here").$on.on_click, "startable once bypass is off");
});

test("Start here with bypass on launches with the harness's flag", async () => {
  const { env, click } = await menu();
  await click("ap-m-bypass");
  await click("ap-m-here");
  const argv = env.commands.find(([n]) => n === "terminal.open")[1].argv;
  assert.deepEqual(argv.slice(6, 8), ["pi", "--approve"]);
});

test("choosing a folder stores it under ~; cancelling the picker writes nothing", async () => {
  const env = app({ picked: "/Users/me/code/klik" });
  const { tree, click } = await menu(env);
  await click("ap-m-folder");
  assert.equal(json("klik").cwd, "~/code/klik");
  assert.match(textOf(find(tree(), "ap-m-own")), /~\/code\/klik/);
  env.picked = null;
  const writes = env.writes;
  await click("ap-m-folder");
  assert.equal(env.writes, writes);
  assert.deepEqual(env.notified, [], "cancelling is not an error");
});

test("'no folder' clears it, and starting in its own folder is then unavailable", async () => {
  const { tree, click } = await menu();
  await click("ap-m-nofolder");
  assert.equal("cwd" in json("klik"), false);
  assert.ok(checked(tree(), "ap-m-nofolder"));
  assert.equal(find(tree(), "ap-m-own").$on.on_click, undefined);
});

test("ticking and unticking attached profiles changes include, in the order ticked", async () => {
  const { tree, click } = await menu();
  await click("ap-m-include-base");
  assert.deepEqual(json("klik").include, ["general", "base"]);
  await click("ap-m-include-general");
  assert.deepEqual(json("klik").include, ["base"]);
  assert.ok(checked(tree(), "ap-m-include-base") && !checked(tree(), "ap-m-include-general"));
});

test("a profile others attach cannot attach any itself, and the menu says who uses it", async () => {
  const { tree } = await menu(app({ name: "general" }));
  const t = tree();
  assert.match(textOf(t), /Attached by klik, panor/);
  assert.equal(find(t, "ap-m-include-base"), null);
});

test("Edit instructions opens the profile's own document in the text editor", async () => {
  const { env, click } = await menu();
  await click("ap-m-doc");
  assert.deepEqual(env.execs, [["open", "-t", join(dir("klik"), "AGENTS.md")]]);
});

test("a profile without its own document gets an empty one named for its harness, then opened", async () => {
  const { env, tree, click } = await menu(app({ name: "panor" }));
  assert.match(textOf(find(tree(), "ap-m-doc")), /new CLAUDE\.md/);
  await click("ap-m-doc");
  assert.equal(readFileSync(join(dir("panor"), "CLAUDE.md"), "utf8"), "");
  assert.deepEqual(env.execs, [["open", "-t", join(dir("panor"), "CLAUDE.md")]]);
  // A blank file is "no instructions", but it is a file: opening again must not try to create it.
  await click("ap-m-doc");
  assert.equal(env.notified.length, 0, JSON.stringify(env.notified));
  assert.equal(env.execs.length, 2);
});

test("Edit profile.json and Show in Finder open the profile's files", async () => {
  const { env, click } = await menu();
  await click("ap-m-json");
  await click("ap-m-reveal");
  assert.deepEqual(env.execs, [
    ["open", "-t", join(dir("klik"), "profile.json")],
    ["open", "-R", join(dir("klik"), "profile.json")],
  ]);
});

test("on Linux the files open with xdg-open", async () => {
  const { env, click } = await menu(app({ platform: "linux" }));
  await click("ap-m-json");
  await click("ap-m-reveal");
  assert.deepEqual(env.execs, [
    ["xdg-open", join(dir("klik"), "profile.json")],
    ["xdg-open", dir("klik")],
  ]);
});

test("a broken profile.json offers only to open it; nothing can overwrite it", async () => {
  const { tree } = await menu(app({ name: "broken" }));
  const t = tree();
  assert.match(textOf(t), /profile\.json is not valid JSON/);
  for (const id of ["ap-m-harness", "ap-m-bypass", "ap-m-folder", "ap-m-include-general"]) assert.equal(find(t, id), null, id);
  assert.equal(find(t, "ap-m-here").$on.on_click, undefined);
  assert.ok(find(t, "ap-m-json").$on.on_click);
  assert.equal(readFileSync(join(dir("broken"), "profile.json"), "utf8"), "{nope");
});

test("a dangling include can be unticked from the menu, which makes the profile startable", async () => {
  const { tree, click } = await menu(app({ name: "dangling" }));
  assert.match(textOf(tree()), /includes "nowhere"/);
  assert.equal(find(tree(), "ap-m-here").$on.on_click, undefined);
  assert.ok(checked(tree(), "ap-m-include-nowhere"));
  await click("ap-m-include-nowhere");
  assert.equal("include" in json("dangling"), false);
  assert.ok(find(tree(), "ap-m-here").$on.on_click, "startable now");
});

test("a failed write says why in a toast and leaves the file as it was", async () => {
  const { env, click } = await menu(app({ writeFails: true }));
  const before = readFileSync(join(dir("klik"), "profile.json"), "utf8");
  await click("ap-m-bypass");
  assert.equal(env.notified.length, 1);
  assert.equal(env.notified[0].level, "error");
  assert.match(env.notified[0].body, /changed since it was read/);
  assert.equal(readFileSync(join(dir("klik"), "profile.json"), "utf8"), before);
});

test("Start here starts in the pane that was focused when the menu opened, then closes the menu", async () => {
  const { env, click } = await menu();
  await click("ap-m-here");
  assert.deepEqual(env.commands[0], ["pane.focus", { pane: "pA" }]);
  assert.equal(env.commands.find(([n]) => n === "terminal.open")[1].folder, "/work/a");
  assert.deepEqual(env.closed, ["ov-menu"]);
});

test("Start in its folder uses the profile's folder", async () => {
  const { env, click } = await menu();
  await click("ap-m-own");
  assert.equal(env.commands.find(([n]) => n === "terminal.open")[1].folder, "/Users/me/Klik");
});

test("with many harnesses installed, the popup is as tall as the harness page, not cut off", async () => {
  const many = ["claude", "codex", "pi", "grok", "opencode", "antigravity", "copilot", "crush", "cursor", "gemini", "hermes", "kimi", "qoder"]
    .map((key) => ({ key, name: key, run: [key], installed: true, icon: null, tint: true }));
  const { mod } = await menu(app({ name: "general", agents: many }));
  const main = menuHeight(menuItems(mod.part.state, "main"));
  const page = menuHeight(menuItems(mod.part.state, "harness"));
  assert.ok(page > main, `fixture: the harness page (${page}) must be the taller (${main})`);
  assert.equal(mod.part.height(), page);
});

test("the menu's height is the height its rows need, and stays the same as settings change", async () => {
  const { mod, click } = await menu();
  const h = mod.part.height();
  assert.equal(h, menuSize(mod.part.state), "sized for the taller page");
  assert.ok(menuHeight(menuItems(mod.part.state, "main")) <= h && menuHeight(menuItems(mod.part.state, "harness")) <= h);
  assert.ok(h > 300 && h < 900, String(h));
  await click("ap-m-nofolder");
  await click("ap-m-include-base");
  await click("ap-m-bypass");
  await click("ap-m-harness");
  await click("ap-m-harness-claude");
  assert.equal(mod.part.height(), h);
});

test("Delete profile… opens a confirmation page, warns when others attach it, cancels cleanly, and deletes on confirm", async () => {
  const shared = await menu(app({ name: "general" }));
  assert.ok(find(shared.tree(), "ap-m-delete"));
  await shared.click("ap-m-delete");
  assert.match(textOf(shared.tree()), /Attached by klik, panor/);
  await shared.click("ap-m-back");
  assert.equal(existsSync(dir("general")), true, "cancel left the profile untouched");

  const own = await menu(app({ name: "klik" }));
  await own.click("ap-m-delete");
  await own.click("ap-m-delete-confirm");
  assert.equal(existsSync(dir("klik")), false, "deleted the profile folder");
  assert.deepEqual(own.env.closed, ["ov-menu"]);
  assert.deepEqual(own.env.runs, [["agent-profiles.reload", undefined]]);

  const bad = await menu(app({ name: "broken" }));
  await bad.click("ap-m-delete");
  await bad.click("ap-m-delete-confirm");
  assert.equal(existsSync(dir("broken")), false, "a broken profile can also be deleted from the menu");
});
