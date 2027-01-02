# Test report

## Phase 2, milestone 3 (text and grouping), 2027-01-02

| Check | Result |
| --- | --- |
| Type check, lint, production build | Pass |
| Unit tests | 73 of 73 pass |
| Browser tests, Chrome | 54 of 54 pass |
| Browser tests, Firefox | 54 of 54 pass |
| Browser tests, WebKit | 51 of 54 passed in the full run, 2 timed out and then passed when re-run, 1 skipped (clipboard, see Phase 1) |
| Known vulnerabilities in runtime dependencies (`npm audit`) | 0 |

All results are for the same build. The two timeouts happened at the same moment, one of them on the dashboard before the feature under test was reached. All WebKit image tests then passed twice when run alone. A busy machine is the likely cause, but this was not proven.

200 stars and a line of text, headless Chrome, one-off measurement:

| Action | 95% of frames within | Slowest frame |
| --- | --- | --- |
| Drag the whole group | 33 ms | 83 ms |
| Resize the whole group | 50 ms | 100 ms |
| Curve slider, Hindi and English text | 17 ms | 33 ms |

Defects found and fixed: resizing several selected elements moved them without changing their size (present since Phase 1); double-clicking inside a group selected the whole group again.

Joined letters in curved Tamil and Hindi were checked by eye in all three browsers with a few phrases, not by a native reader.

Not tested: touch devices, real Safari.

## Phase 2, milestone 2 (images), 2027-01-02

| Check | Result |
| --- | --- |
| Type check, lint, production build | Pass |
| Unit tests | 58 of 58 pass |
| Browser tests, Chrome | 44 of 44 pass |
| Browser tests, Firefox | 44 of 44 pass |
| Browser tests, WebKit | 41 of 44 passed in the full run, 2 timed out and then passed when re-run, 1 skipped (clipboard, see Phase 1) |

After the full run, one change limited the memory used by processed pictures. On that final build the image and export tests were run again in all three browsers and passed. The other browser tests were not repeated.

The two WebKit timeouts happened with three browsers running on a machine short of memory. Both tests pass when WebKit runs alone. The longer one makes ten downloads, and now has a longer time limit.

A 12-megapixel photo, headless Chrome, one-off measurement:

| Action | 95% of frames within | Slowest frame |
| --- | --- | --- |
| Brightness slider | 50 ms | 183 ms |
| Blur slider | 33 ms | 100 ms |
| Moving the picture while cropping | 20 ms | 33 ms |

Defects found and fixed: editing large photos stuttered (about 200 ms a frame); buttons under the pointer had too little contrast; the two flip icons were swapped; processed copies of one photo could use nearly 300 MB.

Not tested: touch devices, real Safari, and pages with many large photos.

## Phase 2, milestone 1 (pages), 2027-01-02

| Check | Result |
| --- | --- |
| Type check, lint, production build | Pass |
| Unit tests | 47 of 47 pass |
| Browser tests, Chrome | 35 of 35 pass |
| Browser tests, Firefox | 35 of 35 pass |
| Browser tests, WebKit | 34 of 35 pass, 1 skipped (clipboard, see below) |

The full run had two WebKit timeouts, both traced to the tests and not the app. The accessibility scan needed more time on a busy machine. The page test opened a menu straight after a drag, and Playwright's WebKit loses the first `pointerdown` after any drag, even on a blank page. That test is now two tests. The changed tests were then re-run in all three browsers; the application code did not change.

30 pages of 20 elements each, headless Chrome, one-off measurement: dragging kept 95% of frames within 17 ms, switching pages within 50 ms, and the design reopened in 0.7 seconds.

Not tested: touch devices, real Safari, and designs of more than 30 pages.

## Phase 1, version 0.1.0, 2026-12-31

On Windows 10 with Node.js 26.

| Check | Result |
| --- | --- |
| Type check, lint, production build | Pass |
| Unit tests | 40 of 40 pass |
| Browser tests, Chrome | 27 of 27 pass |
| Browser tests, Firefox | 27 of 27 pass |
| Browser tests, WebKit (Safari's engine) | 26 of 27 pass, 1 skipped |
| Known vulnerabilities in runtime dependencies (`npm audit`) | 0 |

Chrome was run on the final code. The Firefox and WebKit runs came just before a last change that only renamed a variable in the Layers panel.

The skipped test is copy, cut and paste in WebKit. Playwright's WebKit build on Windows loses copied data even on a blank page, so this could not be tested.

Automated accessibility checks (axe) found no problems on the dashboard, editor and download dialog in light and dark modes.

### Performance

256 elements on a page, headless Chrome, 4-thread test machine:

| Action | 95% of frames within | Slowest frame |
| --- | --- | --- |
| Drag one element | 33 ms | 50 ms |
| Drag all elements | 33 ms | 67 ms |

This was a one-off measurement, not an automated test.

### Defects found and fixed during testing

- Safari's engine refused to store images and thumbnails. They are now stored as raw bytes.
- Copy and paste failed in Firefox because it dropped the custom clipboard format.
- Dragging stalled with many elements because the whole Layers panel was redrawn on every movement.
- Space-to-pan did not work after clicking a toolbar button.
- Dashboard navigation links stretched to fill the sidebar.
- The editor had no page heading, and two sections shared a name for screen readers.

### Not tested

- Safari and Edge themselves, macOS, touch devices, and screen readers
- Behaviour when browser storage is full
- Dropping image files onto the canvas, and pasting images copied from other programs
