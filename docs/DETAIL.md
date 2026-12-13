![The composer export chip, its two-choice menu and the handoff list](preview.svg)

**Session handoff** writes one Markdown file per export and keeps a list of them
behind a sidebar-foot row. The two menu choices differ only in what happens after
the file is written: open a new session with the continue instruction already in
its composer, or just save the file.

The receiving session reads the handoff from disk, so nothing depends on the
exporting page staying open. Delete removes both the document and its metadata;
the confirmation step is deliberate, because the deletion cannot be undone.
