# Known issues and limitations

## Storage
- Designs exist only in one browser profile. Clearing site data, or private browsing, loses them. The design file download is the only backup.
- Images uploaded but then removed from a design stay in browser storage, because undo may need them. There is no clean-up yet.
- If a design is open in two tabs, the first to save wins. The other tab is offered a choice to load that version or save its own as a copy.

## Editor
- After resizing a page with scaled content, text can occasionally wrap differently because its height is measured again.
- Snapping works while moving elements, not while resizing them. Rotation snaps to multiples of 45 degrees.
- Curved text is always one line, so line breaks become spaces. Short words with a strong curve can overlap.
- Groups cannot contain other groups. Grouping two groups makes one.
- A hidden element in a group moves with it, but is not resized or rotated with it.
- Images always keep their proportions when resized. Use Crop to change their shape.
- A large photo cropped very tightly can look softer in the editor than in the download, because the editor works from a copy of up to 2000 pixels.
- Shadows fall in a fixed direction on the page and do not turn with a rotated element.
- Fonts without a true italic use a slant drawn by the browser.
- Elements outside the page are not visible, but can be reached through the Layers panel.
- The editor is designed for desktop and laptop screens. It has no pinch zoom and does not adapt to phones. The dashboard does adapt.

## Export
- A download contains one page, the one being edited. Choosing several pages comes with PDF export.
- PNG and JPG only. PDF, SVG and others are in later phases.
- Sizes beyond 16,384 pixels on a side, or about 268 megapixels, are disabled because browsers cannot produce them. Safari on phones and tablets may have lower limits.

## Not in Phase 1
- Accounts and login are deferred until a database is approved. The app does not imply that they exist.

## Not verified
- Copy and paste in Safari, and dropping or pasting image files onto the canvas. See `TEST_REPORT.md`.

## Licences
- Next.js optionally installs `sharp`, which includes LGPL-3.0 components. The app does not use it, but review this before distributing the software. All other runtime packages use permissive licences.
