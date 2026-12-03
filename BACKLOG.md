# Backlog — things to come back to

Running list of stuff we noticed but deliberately deferred, so it doesn't get lost. Not a roadmap — just a memory aid. Check things off or delete them once handled.

## Glossary
- [ ] General cleanup pass on `glossary.json` — noted while testing the extension that some entries could use refinement (no specifics logged yet; revisit with real examples next time one comes up).

## Extension UI
- [ ] Popup layout: went with "always expanded" (every spec's Good for / Not ideal for shown inline, no interaction needed) to start. Noah flagged that "click to expand" or "hover to reveal" might be nicer once there are more specs per page — revisit if the popup feels too long/cluttered in practice.
- [ ] `SECTION_BOUNDARY_PHRASES` in `extension/popup.js` (the list of phrases used to cut off "related items / reviews" sections) is REI-tested only so far. Add phrases as other retailers' pages get tested and leak unrelated specs through.
