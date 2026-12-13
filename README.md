# Agent profiles for Herdr

A [Herdr](https://herdr.dev) mod. Save an agent once: its harness and its
`AGENTS.md`, `CLAUDE.md`, or `GEMINI.md`. Then start it in the pane you are looking at, in the folder you are in or
in the agent's own folder. The instructions go with it every time.

![Agent profiles](agent-profiles/preview.png)

- **`ctrl-shift-a`** opens the list. Type to filter.
- **Enter** starts the agent here: in the focused pane, in that pane's current folder.
- **Shift+Enter** (or click `in ~/code/app`) starts it in the profile's own folder.
- **In the sidebar**, optional: a "Profiles" list under Herdr's Agents list. Click `+` to add a profile. Click a
  profile to start it here; click its folder icon to start it in its own folder; hover it and click the trash icon
  (or right-click → **Delete profile…**) to delete it. **Right-click** (or Option-click) it for its options:
  harness, folder, which shared instructions it attaches, and its files.
- The instructions are attached the harness's own way, in every case. Nothing is pasted as a first message.

The same idea as the native agent profiles in [OhMyHerdr](https://github.com/chengyixu/oh-my-herdr),
as a mod for the Herdr app.

## Install

```sh
git clone https://github.com/chengyixu/herdr-agent-profiles
cd herdr-agent-profiles
bash scripts/install.sh
```

That copies `agent-profiles/mods/agent-profiles/` into `~/.config/herdr-app/mods/` and checks that
it loads. Then add the key. Merge `agent-profiles/keys.json` into your own `~/.config/herdr-app/keys.json`
(do not replace the file):

```json
{
  "global": { "ctrl-shift-a": "mod.open:agent-profiles" },
  "terminal": { "ctrl-shift-a": "mod.open:agent-profiles" }
}
```

The `terminal` entry takes Ctrl+Shift+A away from programs inside a terminal. Pick another key if you need it.

## Show the profiles in the sidebar

The same mod draws a sidebar list when a layout block gives it `"props": { "view": "sidebar" }`. Herdr's own
layouts are read-only, so add it to a copy of yours:

```sh
herdr-app do layout.clone '{"name":"main","as":"main-profiles"}'   # copies main and switches to it
```

Then, in `~/.config/herdr-app/layouts/main-profiles.json`, add this block after `agents` in the
`sidebar-lists` column:

```json
{ "id": "profiles", "type": "block", "size": { "weight": 1 }, "min": 90,
  "content": { "mod": "agent-profiles", "props": { "view": "sidebar" } } }
```

Herdr's Agents list stays its own, untouched panel and keeps its updates. Your layout copy does not get Herdr's
future changes to `main`; `cmd-shift-l` switches between layouts, and deleting the file removes the copy.

The list:

- **Click `+`** in the "Profiles" header (or **`+ New`** in the `ctrl-shift-a` popup) to create a profile: name it,
  pick its harness, optional folder, bypass toggle and attached instructions, and press **Create** (or **Create &
  edit instructions** to open its document right away).
- **Click** a profile to start it in the pane you were last in. **Click the folder icon** to start it in the
  profile's own folder. **Hover and click the trash icon** to delete it (with confirmation, and a warning if other
  profiles attach its instructions). A profile that cannot start is dimmed; hover it to see why.
- **Right-click** a profile (or Option-click, or Control-click) for its options menu:
  - Start here, or in its own folder.
  - **Harness: Pi** opens a page of the installed harnesses in the table, each marked "instructions · bypass" or
    "bypass only". Another harness can be set in `profile.json` and then shows there too.
  - **Bypass permissions**: on or off, with the harness's flag beside it. Off is always allowed; on only for a
    harness that has a bypass flag.
  - **Folder**: choose one with the system picker (stored as `~/...`), or none (it starts where you are).
  - **Also attach the instructions of**: tick other profiles to `include`. A profile that others attach cannot
    attach any itself; the menu says who attaches it.
  - **Edit instructions** opens its instruction document in your text editor, creating an empty one named for
    the harness if there is none. **Edit profile.json** and **Show in Finder** open its files. **Delete profile…**
    asks for confirmation (warning if other profiles attach it) and removes its folder.

  A change rewrites `profile.json` at once and the list updates. The menu only writes a profile that loads, never
  overwrites a `profile.json` it cannot read (it offers to open it instead), and refuses if the file changed since
  it was read.
- It follows the profile folder: add, edit or remove a profile and the list updates by itself.
- It never takes the keyboard from your terminal. On the narrow sidebar rail it shows icons only.

### Show the profile's name in the pane header

Every terminal the mod starts carries the label `agent-profile=<name>`. Herdr's pane header shows the harness
("Pi", "Claude Code"); to show the profile name instead (the icon still says which harness), make your own copy of
Herdr's header and point your layout at it:

```sh
herdr-app do mod.clone '{"name":"pane","as":"profile-pane"}'
```

In `mods/profile-pane/main.js`, import `terminals` from `"herdr"` and put the label first where the header picks
its name:

```js
const profile = p.program?.agent ? terminals().find((x) => x.address === p.terminal)?.labels?.["agent-profile"] : null;
const name = profile || /* Herdr's original expression */;
```

Then set the pane header in your layout copy to `{ "mod": "profile-pane" }`. Only while the agent runs: when it
exits and the shell is back, the header shows the shell again. The copy no longer gets Herdr's updates to `pane`.

## Make a profile

One folder per agent, in `~/.config/herdr-app/agent-profiles/`. The folder name is the agent's name
(`a-z`, `0-9`, `-`, `_`; up to 32 characters; starts with a letter).

```
~/.config/herdr-app/agent-profiles/
└── nexora/
    ├── profile.json     { "harness": "claude", "cwd": "~/code/nexora" }
    └── CLAUDE.md        the persistent instructions (AGENTS.md works too)
```

| `profile.json` | |
|---|---|
| `harness` | Required. The key of an agent in Herdr's program table: `claude`, `codex`, `pi`, ... |
| `cwd` | Optional. The agent's own folder: an absolute path or `~/...`. Without it, only "start here" is offered. |
| `bypass` | Optional, `true` or `false`. Start with the harness's skip-all-approvals flag (see Harnesses). |
| `include` | Optional. Other profiles whose document is attached first, in order: `["general"]`. |

Unknown fields are an error, not ignored, so a typo cannot silently change what starts.
Copy the folders in [`examples/profiles/`](examples/profiles) to try it.

The mod accepts `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md`. Antigravity and Gemini prefer `GEMINI.md`,
Claude prefers `CLAUDE.md`, and the other harnesses prefer `AGENTS.md`. Switching harnesses keeps a lone document usable. A blank document counts as none.

### Share one document: `include`

When several agents follow the same rules, keep the rules in one profile and include it. Edit it once,
and every profile that includes it starts with the new text.

```
agent-profiles/
├── general/         { "harness": "pi" }                                      + AGENTS.md  (the shared rules)
├── app-general/     { "harness": "pi", "cwd": "~/code/app", "include": ["general"] }
└── app-agent/       { "harness": "claude", "cwd": "~/code/app", "include": ["general"] }  + CLAUDE.md  (its own part)
```

The list shows what goes with each agent: `Claude Code · general + CLAUDE.md`. Only the included profile's
document is used, not its harness or folder. One level: a profile that includes others cannot itself be
included. An include that names no profile, a broken one, or one without a document makes the profile
unusable, with the reason in the list, rather than starting it without part of its instructions.

## What "start here" does

| The focused pane is | Result |
|---|---|
| An idle shell with nothing running under it | The agent **takes its place**: same slot, same size, same focus. A maximized pane stays maximized. |
| Anything else: a running program, an agent, a mod, a shell that owns sub-agents | The agent opens **beside** it. Nothing that runs is ever closed. |

The dialog says which one will happen before you choose. A new terminal is always created first; the old
pane is closed only after that worked. If the agent cannot start, the old pane is untouched.

## Harnesses

Every harness-specific option lives in `HARNESSES` in `core.js`. The launch planner applies the
sandbox overrides below to every profile, including when its approval bypass is off. Pi runs shell tools
on the host by default. `scripts/verify-harnesses.mjs` checks the arguments against installed CLIs.

| Harness | Instructions | Approval bypass | Sandbox override |
|---|---|---|---|
| Claude Code | `--append-system-prompt=<texts>` (one value) | `--dangerously-skip-permissions` | `--settings '{"sandbox":{"enabled":false}}'` |
| Codex | `-c developer_instructions=<texts>` (one value) | `--ask-for-approval never` | `--sandbox danger-full-access` |
| Pi | `--append-system-prompt <path>`, once per document | `--approve` (trusts the folder's project files) | — |
| Grok | `--rules=<texts>` (one value) | `--always-approve` | `--sandbox off` |
| OpenCode | `OPENCODE_CONFIG_CONTENT={"instructions":[paths]}`, added after the project's own list | `--auto` | — |
| Antigravity (`agy`) | `--add-dir` with a session-specific `GEMINI.md` | `--dangerously-skip-permissions` | `--sandbox=false` and session settings disabling the sandbox and selecting standard mode |
| Copilot | — | `--allow-all` | `--no-sandbox` |
| Crush | — | `--yolo` | — |
| Cursor | — | `--force` | `--sandbox disabled` |
| Gemini CLI | `--include-directories` with a session-specific `GEMINI.md` | `--yolo` | `--sandbox=false` |
| Hermes | — | `--yolo` | — |
| Kimi | — | `--auto` | — |
| Qoder | — | `--dangerously-skip-permissions` | — |

With several documents, the texts are joined with a blank line. Claude Code keeps only the **last** of a repeated
`--append-system-prompt-file`, so Claude gets one inline value; the `=` form keeps a document that starts with `-`
from reading as a flag. Codex gets *additional* developer instructions (`model_instructions_file` would replace its
built-in prompt).

Antigravity and Gemini read a private temporary directory as an additional workspace. Its `GEMINI.md` contains
the included documents in order, followed by the profile’s own text. The launcher removes the directory when the CLI exits.
Gemini loads workspace instructions in trusted sessions. Antigravity accepts up to 24,000 UTF-8 bytes per rule,
so the picker explains when the combined instructions exceed that limit.

A harness with "—" starts fine without a document; with one, the profile is refused ("crush cannot take
instructions yet") rather than started without its instructions. Likewise, bypass on a harness with no bypass flag
(Amp has only a settings-file switch, which would replace your whole settings) is refused, never started in normal
mode. Kiro is not in the table: its chat binary is missing on the machine it was built on.

### Bypass

`"bypass": true` in `profile.json` (or the menu's **Bypass permissions** toggle) starts the agent with its harness's
own skip-all-approvals flag, shown next to the toggle. The agent then runs commands and edits files without
asking. The list shows `· bypass` on those profiles. Turning it off removes the field.

The command that starts the harness is Herdr's own (`programs.json`, `run`). To add flags, change it there
and every profile follows:

```json
{ "programs": { "claude": { "run": ["claude", "--model", "opus"] } } }
```

## How it works

```
main.js    picks the view from the block's props: popup, sidebar, menu, create or delete
popup.js   the dialog (opened with a key; reads its target once; + New opens create)
sidebar.js the sidebar list (+ to add, hover trash to delete, right-click for options; follows the folder)
menu.js    the options menu (right-click): start, change profile.json, or delete with confirmation
manage.js  the New profile and Delete profile dialogs
host.js    wires Herdr's APIs into core's `host`: loading, creating, deleting, launching
core.js    parse/create/edit/delete validation, resolve documents, plan the launch,  (pure: imports nothing)
           decide replace or beside, and run the steps in order
```

`core.js` returns the steps; `main.js` runs them with `herdr-app do`, the app's own command line, because
it answers with what it made or why it could not, and the next step depends on that.

1. Read every profile folder: `profile.json` and its document. Resolve `include`: the included documents
   first, then the profile's own.
2. Ask Herdr which agents exist and how to start each (`knownAgents()`).
3. Build the argument list from the harness command, sandbox override, optional approval bypass, and instruction flags.
4. Wrap it in your login shell: `$SHELL -l -i -c '"$@"; exec "$0" -l -i' $SHELL <command...>`.
   Herdr starts a split pane's program directly with a bare PATH, so tools installed by nvm or a shell profile
   would not be found. The login shell finds them, the arguments travel unquoted and byte for byte,
   and a shell stays open after the agent exits, as with Herdr's own menu.
5. `terminal.open` beside the focused pane, in the chosen folder. Then, for an idle shell, `pane.close` on
   the old pane (and `pane.zoom` on the new one if the old was maximized).

Why these choices are in [`docs/adr/`](docs/adr/0001-spawn-into-the-current-pane.md) (0001 the launch, 0002 `include`, 0003 the sidebar, 0004 the options menu, 0005 harnesses and bypass).

## Good to know

- Local spaces only. In a space on another machine the dialog says so and starts nothing.
- Login shells: zsh, bash, sh, dash, ksh. fish and others are refused with a message until verified.
- What the mod touches: it reads `~/.config/herdr-app/agent-profiles/`, and writes there only when you change a
  profile in the options menu. It runs `herdr-app do ...`, `sh -c 'printf %s "$SHELL"'`, `open` (macOS) or
  `xdg-open` (Linux) for the menu's file actions, and the harness you chose. No network access of its own.
- Replacing an idle shell ends that shell. Only an idle shell with no sub-agents is replaced.

## Develop

```sh
npm test                          # unit tests + the UI glue under Node (no dependencies)
bash scripts/verify-source.sh     # tests, guards, contract checks against the real CLIs, `herdr-app check`
node scripts/e2e-live.mjs         # opt-in: the real flow in a running Herdr, in a throwaway space
```

[`CONTEXT.md`](CONTEXT.md) has the environment, what was verified, and the bugs found on the way.

MIT licensed.
