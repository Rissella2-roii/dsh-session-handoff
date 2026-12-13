# Session handoff · 会话交接

Export the current DeepSeek Harness conversation as one self-contained Markdown
handoff document, then continue it in a fresh session without re-explaining the
background.

把当前对话导出成一份自包含的交接文档，供下一个新会话直接接手，不需要再复述背景。

## What it adds · 功能

- **Composer toolbar — `导出会话` / Export session.** A chip to the right of the
  permission control, in the composer tool row. It opens two choices:
  - **立即导出到新会话 / Open in a new session** reads the current session log,
    renders the handoff into the export folder, opens a new session in the same
    workspace, and puts the continue instruction into that composer. It stops
    there: nothing is sent until you press Enter.
  - **直接导出 / Export only** renders the same handoff straight into the export
    folder and confirms with a short "saved" notice — no save dialog, no download.
- **Sidebar foot — `历史会话` / Session history.** A row just above the shipped
  archived-sessions row. It opens a frame-wide list of stored handoffs, newest
  first, each with **开启 / Open** and **彻底删除 / Delete** (confirmation first).
- **Export folder setting.** The gear at the top right of the history dialog
  edits the export folder; it can be typed or chosen with the native folder
  picker, and "Use default" restores the default.

## Where the files live · 文件位置

Handoffs are written to the export folder as `<id>.md` plus `<id>.json`. The
default folder is `<DSH_HOME>/dsh-history` (usually `~/.dsh/dsh-history`), created
on demand. Changing the folder affects later exports only: existing handoffs stay
where they were and drop out of the list until you move them back.
`DSH_HANDOFF_DIR` overrides the folder for tests or another machine.

The export appends no event to any session: the Host reads a detached snapshot
through `sessionQuery.readSession`.

## The handoff document · 交接文档

A short instruction block for the receiving agent, then the task objective,
per-turn conclusions, touched files, the latest progress, a next-step section
quoting the last user request, and the complete transcript. It is deterministic:
the export makes no model request, so it costs no tokens and works offline.

## Install · 安装

From the plugin market, search for **Session handoff**. Manually: open **Settings
→ Plugins → Add plugin**, pick this folder (the one containing `package.json`),
then restart the app.

## Limits · 限制

- The export reads the committed session log only; an in-flight token stream has
  no committed text yet.
- Paths are extracted from tool-call arguments (`file_path`, `path`, `filePath`,
  `notebook_path`); other tools are recorded by name only.
- The new session receives the handoff **path** in its composer, not an uploaded
  attachment: the draft API cannot stage a file from a plugin. Pressing Enter
  makes the agent read the file from disk.
- Handoffs are not pruned automatically; the list shows the newest 200 records.
- Images and other binary attachments are recorded as labels, not copied.

## Implementation · 实现

- Host half (`index.js`): one authenticated exact route
  `/plugins/dsh-session-handoff`; Node built-ins only, no Harness imports. It
  renders the handoff and owns the storage folder.
- Client half (`client.js`): a dynamic Web module that registers the composer
  chip (`conversation.input.left`), the sidebar row (`sidebar.footer.action`) and
  its dialogs (`shell.overlay`); it renders with `React.createElement`, injects
  its own stylesheet and imports no Harness client package.

No network access, no telemetry, no credentials. MIT licensed.
