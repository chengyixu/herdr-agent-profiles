// The New profile and Delete profile dialogs, opened from the sidebar's + and trash icons
// (and from the popup's + New button). Both go through core.js and host.js so the rules and
// file shape have one home.
import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { closeOverlay, home, knownAgents, notify, pickFolder, props, theme } from "herdr";
import { HARNESSES, createProfile, defaultHarness, deletePlan, homeRelative, includeChoices, summary } from "./core.js";
import { loadProfiles, profilesDir, removeProfile, saveNewProfile, tilde } from "./host.js";

function button(t, id, label, { primary = false, danger = false, enabled = true } = {}, onClick) {
  const bg = danger ? t.blocked : primary ? t.solid : t.raised;
  const fg = danger ? "#ffffff" : primary ? t.solid_foreground : enabled ? t.foreground : t.dim;
  const border = danger ? t.blocked : primary ? t.solid : t.border;
  return h_flex()
    .id(id)
    .h(32)
    .px(13)
    .rounded(8)
    .flex_none()
    .items_center()
    .border_1()
    .border_color(border)
    .bg(bg)
    .text_size(12.5)
    .font_medium()
    .text_color(fg)
    .when(!enabled, (el) => el.opacity(0.45))
    .when(enabled, (el) => el.cursor_pointer().hover((s) => s.opacity(0.88)).on_click(onClick))
    .child(label);
}

export class CreateDialog {
  constructor(cx) {
    this.profiles = null;
    this.agents = [];
    this.name = "";
    this.harness = "claude";
    this.harnessPicked = false;
    this.cwd = null;
    this.bypass = false;
    this.include = [];
    this.busy = false;
    this.handle = cx.focus_handle();
    this.input = InputState.new({ placeholder: "bili-agent" });
    this.input.on("change", (_e, cx) => {
      this.name = this.input.value();
      cx.notify();
    });
    this.input.on("submit", (_e, cx) => this.submit(false, cx));
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    cx.spawn(async (cx) => {
      this.profiles = await loadProfiles();
      try {
        this.agents = await knownAgents();
      } catch {
        this.agents = [];
      }
      if (!this.harnessPicked) this.harness = defaultHarness(this.agents);
      cx.notify();
    });
  }

  offeredHarnesses() {
    const offered = this.agents.filter((a) => a.installed && HARNESSES[a.key]);
    if (!offered.some((a) => a.key === this.harness)) {
      offered.push({ key: this.harness, name: this.agents.find((a) => a.key === this.harness)?.name ?? this.harness });
    }
    return offered;
  }

  validation() {
    const existing = (this.profiles ?? []).map((p) => p.name);
    return createProfile(this.name, existing, {
      harness: this.harness,
      cwd: this.cwd,
      include: this.include,
      bypass: this.bypass,
    });
  }

  pickFolder(cx) {
    if (this.busy) return;
    cx.spawn(async (cx) => {
      try {
        const picked = await pickFolder({ prompt: "Use this folder" });
        if (picked) {
          this.cwd = homeRelative(picked, home());
          cx.notify();
        }
      } catch (e) {
        notify({ title: "Could not pick folder", body: e.message ?? String(e), level: "error" });
      }
    });
  }

  submit(openDoc, cx) {
    if (this.busy || this.profiles === null) return;
    const check = this.validation();
    if (check.error) return;
    this.busy = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await saveNewProfile({
          name: this.name,
          existingNames: this.profiles.map((p) => p.name),
          harness: this.harness,
          cwd: this.cwd,
          include: this.include,
          bypass: this.bypass,
          openDoc,
        });
        closeOverlay(props().overlay);
      } catch (e) {
        this.busy = false;
        notify({ title: "Could not create profile", body: e.message ?? String(e), level: "error" });
        cx.notify();
      }
    });
  }

  chip(t, id, label, on, onClick) {
    return h_flex()
      .id(id)
      .h(26)
      .px(9)
      .gap(5)
      .rounded(6)
      .flex_none()
      .items_center()
      .border_1()
      .border_color(on ? t.accent : t.border)
      .bg(on ? t.selected : t.raised)
      .text_size(12)
      .text_color(on ? t.foreground : t.muted)
      .when(!this.busy, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(onClick))
      .when(on, (el) => el.child(div().text_color(t.accent).child("✓")))
      .child(label);
  }

  render() {
    const t = theme();
    const typed = this.name.trim().length > 0;
    const check = this.validation();
    const canSave = !this.busy && this.profiles !== null && !check.error;
    const agent = this.agents.find((a) => a.key === this.harness) ?? null;
    const bypassFlags = HARNESSES[this.harness]?.bypass ?? null;
    const attachable = includeChoices(this.profiles ?? [], "__new__").choices;
    const hint = !typed
      ? { text: "Lowercase letters, numbers, - or _ (starts with a letter)", bad: false }
      : check.error
        ? { text: check.error, bad: true }
        : { text: summary({ harness: this.harness, bypass: this.bypass, docs: this.include.map((label) => ({ label })) }, agent), bad: false };
    const section = (text) => div().pt(4).text_size(11.5).font_medium().text_color(t.dim).child(text);

    return v_flex()
      .id("ap-create")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(18)
      .gap(10)
      .bg(t.popover)
      .text_size(13)
      .text_color(t.foreground)
      .on_key_down((e, cx) => {
        if (e.key === "escape") {
          closeOverlay(props().overlay);
          cx.stop_propagation();
        }
      })
      .child(
        h_flex()
          .flex_none()
          .items_center()
          .child(div().flex_1().text_size(15).font_semibold().child("New profile"))
          .child(div().text_size(11).text_color(t.dim).child("Esc")),
      )
      .child(
        v_flex()
          .flex_none()
          .gap(5)
          .child(section("Name"))
          .child(
            h_flex()
              .h(36)
              .px(10)
              .items_center()
              .rounded(9)
              .border_1()
              .border_color(typed && check.error ? t.blocked : t.accent)
              .bg(t.background)
              .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground)),
          )
          .child(div().text_size(11.5).text_color(hint.bad ? t.blocked : t.dim).child(hint.text)),
      )
      .child(
        v_flex()
          .flex_none()
          .gap(6)
          .child(section("Harness"))
          .child(
            h_flex()
              .flex_wrap()
              .gap(6)
              .children(
                this.offeredHarnesses().map((a) =>
                  this.chip(t, `ap-c-harness-${a.key}`, a.name, a.key === this.harness, (_e, cx) => {
                    this.harness = a.key;
                    this.harnessPicked = true;
                    if (!HARNESSES[a.key]?.bypass) this.bypass = false;
                    cx.notify();
                  }),
                ),
              ),
          ),
      )
      .child(
        v_flex()
          .flex_none()
          .gap(6)
          .child(section("Folder"))
          .child(
            h_flex()
              .gap(6)
              .items_center()
              .child(this.chip(t, "ap-c-folder", this.cwd ?? "Choose a folder…", Boolean(this.cwd), (_e, cx) => this.pickFolder(cx)))
              .when(Boolean(this.cwd), (el) =>
                el.child(
                  this.chip(t, "ap-c-nofolder", "None", false, (_e, cx) => {
                    this.cwd = null;
                    cx.notify();
                  }),
                ),
              ),
          ),
      )
      .when(Boolean(bypassFlags), (el) =>
        el.child(
          h_flex()
            .id("ap-c-bypass")
            .h(28)
            .px(9)
            .gap(8)
            .rounded(6)
            .flex_none()
            .items_center()
            .border_1()
            .border_color(this.bypass ? t.accent : t.border)
            .bg(this.bypass ? t.selected : t.raised)
            .when(!this.busy, (row) =>
              row
                .cursor_pointer()
                .hover((s) => s.bg(t.hover))
                .on_click((_e, cx) => {
                  this.bypass = !this.bypass;
                  cx.notify();
                }),
            )
            .child(div().w(14).flex_none().text_color(t.accent).child(this.bypass ? "✓" : ""))
            .child(div().flex_1().text_size(12.5).child("Bypass permissions"))
            .child(div().flex_none().max_w(170).truncate().text_size(11).text_color(t.dim).child(bypassFlags.join(" "))),
        ),
      )
      .when(attachable.length > 0, (el) =>
        el.child(
          v_flex()
            .flex_none()
            .gap(6)
            .child(section("Also attach the instructions of"))
            .child(
              h_flex()
                .flex_wrap()
                .gap(6)
                .children(
                  attachable.map((n) => {
                    const on = this.include.includes(n);
                    return this.chip(t, `ap-c-include-${n}`, n, on, (_e, cx) => {
                      this.include = on ? this.include.filter((x) => x !== n) : [...this.include, n];
                      cx.notify();
                    });
                  }),
                ),
            ),
        ),
      )
      .child(
        h_flex()
          .pt(6)
          .gap(8)
          .flex_none()
          .justify_end()
          .child(button(t, "ap-c-cancel", "Cancel", {}, () => closeOverlay(props().overlay)))
          .child(button(t, "ap-c-save-doc", "Create & edit instructions", { enabled: canSave }, (_e, cx) => this.submit(true, cx)))
          .child(button(t, "ap-c-save", "Create", { primary: true, enabled: canSave }, (_e, cx) => this.submit(false, cx))),
      );
  }
}

export class DeleteDialog {
  constructor(cx) {
    this.name = props()?.profile ?? "";
    this.profiles = null;
    this.busy = false;
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.spawn(async (cx) => {
      this.profiles = await loadProfiles();
      cx.notify();
    });
  }

  confirm(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await removeProfile(this.name, this.profiles ?? []);
        closeOverlay(props().overlay);
      } catch (e) {
        this.busy = false;
        notify({ title: `Could not delete ${this.name}`, body: e.message ?? String(e), level: "error" });
        cx.notify();
      }
    });
  }

  render() {
    const t = theme();
    const plan = deletePlan(this.name, this.profiles ?? []);
    const usedBy = plan.usedBy ?? [];
    return v_flex()
      .id("ap-delete")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(18)
      .gap(10)
      .bg(t.popover)
      .text_size(13)
      .text_color(t.foreground)
      .on_key_down((e, cx) => {
        if (e.key === "enter") this.confirm(cx);
        else if (e.key === "escape") closeOverlay(props().overlay);
        else return;
        cx.stop_propagation();
      })
      .child(
        h_flex()
          .flex_none()
          .items_center()
          .child(div().flex_1().text_size(15).font_semibold().child(`Delete "${this.name}"?`))
          .child(div().text_size(11).text_color(t.dim).child("Esc")),
      )
      .when(usedBy.length > 0, (el) =>
        el.child(
          div()
            .flex_none()
            .text_size(12.5)
            .text_color(t.blocked)
            .child(`Attached by ${usedBy.join(", ")} — those profiles will not start until detached.`),
        ),
      )
      .child(div().flex_none().text_size(12.5).text_color(t.muted).child(`Deletes ${tilde(profilesDir())}/${this.name}/ and its instructions.`))
      .child(
        h_flex()
          .pt(6)
          .gap(8)
          .flex_none()
          .justify_end()
          .child(button(t, "ap-d-cancel", "Cancel", { enabled: !this.busy }, () => closeOverlay(props().overlay)))
          .child(button(t, "ap-d-confirm", "Delete", { danger: true, enabled: !this.busy && !plan.error }, (_e, cx) => this.confirm(cx))),
      );
  }
}
