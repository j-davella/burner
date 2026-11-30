# Burner

GRBL laser sender for **Linux (NixOS included) and Windows** (macOS should work too). Built for an Ortur diode laser, should work with any GRBL 1.1 machine in laser mode (`$32=1`).

The UI runs in your browser. A small Python bridge (standard library only, nothing to `pip install`) holds the serial port and serves the page.

## Run

**NixOS / Nix**

```
nix run github:j-davella/burner
```

Or add it to your system (this also puts you in `dialout` so the serial port opens):

```nix
# flake inputs:  burner.url = "github:j-davella/burner";
imports = [ burner.nixosModules.default ];
programs.burner = { enable = true; user = "you"; };
```

Without the module, add `extraGroups = [ "dialout" ];` to your user, rebuild, log out and back in.

**Windows**

Install Python 3 from python.org (tick "Add python.exe to PATH"), then double-click `burner.cmd`.

**Any Linux / macOS**

```
./burner.sh            # or: python3 burner_bridge.py --open
```

The browser opens http://localhost:8765. Pick the port, hit Connect.

Options: `--port 9000` (or env `BURNER_PORT`), `--open`, `--sim-speed 20`.

**As an app window (Firefox kiosk)**

```
nix run github:j-davella/burner#app      # or: ./burner-app.sh
```

`burner-app` starts the bridge if it is not already running, then opens Burner fullscreen in Firefox
with its own profile (your normal Firefox is untouched). The **Quit** button in the top bar closes it
(stopping the laser first if a job is running); Alt+F4 also works. Closing the window stops the
bridge it started. The Nix package installs a "Burner" menu entry and icon. Firefox itself comes from
your system.

Your Test Lab materials, presets and settings are mirrored to `~/.local/share/burner/store.json`
(`%APPDATA%\burner` on Windows), so they are the same in any browser or profile. The first time a
browser that already holds settings opens this version, they are uploaded automatically.

**In the browser, nothing installed** (Chrome or Edge)

Open https://j-davella.github.io/burner/ and Connect: it uses the browser's Web Serial and asks which port. Same app, but no simulator and no Ask Claude (that needs the bridge).

## Screen

One panel on the left with three steps as tabs, and the bed or image filling the rest. STOP is
always at the top right.

- **1 Prep:** the selected image or shape, shown large. Crop, rotate (90 degree buttons or any angle
  under Size), flip, resize, brightness and contrast, dither, invert. Vectors get rotate, flip and
  size only. Brightness, contrast and flip are applied to the burn, not just the preview.
- **2 Nest:** Material and thickness, Add file, Ask Claude, Pucks, Center, the object list, Etch /
  Fill / Cut for the selected shape, engraving settings, and the **GO** button.
- **3 Run:** GO jumps here. Frame, Start, Pause, time and progress, resume after a stop, jog, Set zero,
  Home / Unlock / Reset, the live overrides and the console. **Edit layout** goes back to Nest.

**The flow**

1. Pick a **Material**. It is the Test Lab material: the Lab and the Job panel always show the
   same one. It puts its tuned etch / fill / cut on every vector object and its tuned grayscale
   or dither on every image.
2. Add an image, SVG or DXF. Vector lines start as **Etch**. Click a line (Shift-click for more)
   and press **Etch**, **Fill** (closed shapes only), **Cut** or **Off**. Outer / Inner / All /
   None pick groups of lines.
3. **Thickness** (the second menu next to Material) only shows when something is set to Cut, and
   only changes the cut settings. It lists the thicknesses you tuned in the Lab.
4. Press **GO**. That builds the G-code and the preview. Start and Frame stay off until GO has
   been pressed for the current layout; any edit asks for GO again.
5. You land on the Run page: Frame, then Start.

## Center (design between 2 points)

Open **Center** in the Job panel. Put the head on one corner and press **Here** next to Point A,
then on the opposite corner and press **Here** next to Point B (or type the points in inches).
**Center it** moves the selected design (or the first one) so its middle is the midpoint of the two
points. Tick **Shrink or grow to fit the box** to also scale it to fit the box the points make (Fit %
leaves a margin). **Undo** steps back one Center. Machine zero is not moved; the G-code is in work
coordinates, so the burn lands on the same physical spot.

## Pucks (one design on many)

For a tray of round or square pucks (coasters, blanks) stacked touching in a grid:

1. Set zero on the **outer corner** of the first puck.
2. Jog the head to the **opposite outer corner** of the last puck (the diagonal one).
3. Open **Pucks** in the Job panel, set **Across (X)** and **Up (Y)**, pick Round or Square, and
   press **Here** next to Corner 2 (or type the corner in inches). Corner 1 is zero by default.
4. Press **Place**. The loaded design is copied onto every puck, centered, and scaled to fit
   (**Fit %** leaves a margin; round fits inside the circle, square inside the box).
5. Press **GO** and check the preview before you burn.

Because the pucks touch, the span between the corners divided by the count is the puck size, so a
slightly bigger or smaller batch just means a different corner position. If the cells come out
not square the smaller side is used and you get a warning. Changing a number after Place updates
the layout; **Clear** removes the copies and brings your design back.

Saving a tuned value in the Lab updates the objects that follow the material. An object whose
numbers you changed by hand keeps them. Power and speed numbers are under "Power & speed" for the
selected object; select an image and you see only its engraving settings.

Rarely used things live in Settings: machine profiles, bed size, motion, framing, presets.

## Ask Claude

A box under the Material menu takes plain English: "make the etch 10% darker", "cut a bit
slower". It is for people who do not want to touch numbers.

- It runs **Claude Sonnet** through the `claude` command on the machine running the bridge, with
  **no tools**: it cannot read files, run commands or reach the laser. It only sees the current
  material's numbers and your sentence, and answers with proposed changes.
- The bridge checks every change (power 1 to 100, speed 0.5 to 200 mm/s, passes 1 to 10, fill gap
  0.02 to 1 mm, and nothing more than double or half the current value). Anything outside that is
  dropped.
- You see "Etch power 22% to 24%" and press **Apply** or **Dismiss**. Apply saves the new value to
  the material's tuned settings; press GO to rebuild the job.
- Everything is logged to `~/.local/share/burner/assistant-audit.jsonl` (`%APPDATA%\burner` on Windows): the request, the settings it saw, the raw reply, the validated changes, and
  whether you applied or dismissed. "See what Claude has changed" under the box shows it as text
  (`/assistant-audit.txt`).
- If the `claude` command is not on PATH, set `BURNER_CLAUDE` to its full path.

## Simulator

The port list always ends with **Simulator (no laser)**: a fake GRBL 1.1 inside the bridge. Use it to try the UI, plan a job, or check that a long file streams cleanly without a machine attached. It prints a loud `SIM RX OVERFLOW` message if the sender ever overruns GRBL's 127-byte buffer. `--sim-speed 20` runs it 20x faster than real time. Its `$` settings and work zero survive reconnects, like a real controller's EEPROM. Type `/unplug` in the Console to fake a USB drop: the simulator vanishes for 4 s, then comes back powered up fresh (position lost, locked until homed).

## Safety

- The bridge only listens on 127.0.0.1, only answers to `localhost` / `127.0.0.1` Host headers, and refuses WebSocket connections from pages it didn't serve, so a website can't reach your laser.
- If the browser tab dies or closes, the bridge sends feed hold + soft reset, so the laser shuts off.
- STOP / Esc = feed hold + soft reset. Kills the job and the laser, no reboot.
- Burner refuses to start a job if the controller reports `$32=0` (laser mode off).
- A job counts as done only when every line is acknowledged **and** the controller is Idle (GRBL acks lines when it plans them, so the last moves are still burning).
- Burner refuses a job that runs outside the machine travel (`$130`/`$131`) when soft limits are on (`$20=1`), and warns otherwise.

## Machine robustness

- **Machine profiles** (Settings): one per laser, with bed size and offsets, connection (mode, port, baud), air-assist command and a saved copy of the `$`-settings. Switch in one click while disconnected. On connect, Burner compares the controller's `$$` with the profile and warns about any difference; **Write saved** puts the profile's values back (two clicks).
- **USB drops**: the laser is treated as stopped, Burner keeps reconnecting to the same port for 2 minutes, and **never restarts a job by itself**. On reconnect it sends feed hold + soft reset so nothing left in the controller keeps burning.
- **Alarms and errors** come with plain-English text and the fix (all GRBL 1.1 codes). The alarm banner shows which limit switch is pressed; Home is hidden when homing is off (`$22=0`).
- **Resume from a line** after STOP, an alarm, a reset or a drop: the Machine panel suggests the move the head was on, marks it on the bed, and lists what to check (home first if position was lost, work zero moved, work piece). Resume rapids there with the laser off and restores units, distance mode, feed, laser mode, S and air before the line goes out. Checked by `tests/resume.test.mjs`: resuming at any line burns exactly what the original would have from there on.
- **Air assist**: tick Air per operation (cut / score / fill) or per image. The machine profile says which output (M8, M7 or none). Jobs without air are byte-identical to before.

There's also a Web Serial mode (Chrome, or Firefox 151+ if your policies allow it) that skips the bridge's serial port. The page still has to be served over http, so run the bridge (or any local web server).


## What it does

- Live head position on the bed map; burned lines turn green as the job runs
- Character-counted streaming (no buffer overruns / lockups)
- Pause/resume, live speed / rapid overrides mid-burn
- Time remaining + finish clock, estimated from move lengths, feeds and your accel ($120/$121), corrected live
- Live power control in absolute % of the laser (capped at 100%)
- Speeds in mm/s. Settings: bed size, X/Y acceleration and max rates, written to the controller
- Layout: add images, DXF, SVG. Move, scale, rotate, delete. Objects list with on/off checkboxes
- Images raster with M4 dynamic power, optional dithering, bidirectional, overscan
- DXF: LINE, ARC, CIRCLE, LWPOLYLINE (bulges), POLYLINE, ELLIPSE, SPLINE. Uses `$INSUNITS`, assumes inches if unset. Explode blocks before export
- Per-contour operations on vectors: Etch, Fill (hatch), Cut, Off. Each has its own power / speed / passes
- Burn order: raster, fill, etch, then cuts smallest-first so holes and inner parts go before the outline
- Touching DXF segments are joined into contours on import
- Frame the job (optionally at low power), save the G-code
- Test Lab: 10 one-inch test blocks (score, fill, cuts 1/16 to 3/8 in, grayscale, dither, power ramp) burned into a slot grid from W0. Each burn is logged; mark good/bad, add notes, save the winner as tuned per material. Printable report + CSV

Removed in the simplified version: camera alignment, the 3D view and effects, shapes and text,
arrays and nesting, undo, projects and job history, the Classic theme.

## Keys

Esc stop · Space pause/resume · `[` `]` speed -/+10% · `-` `=` power -/+10% · arrows jog (or nudge the selected object; Shift = 0.1 in) · Del deletes selected · F fits view

V select tool · H pan tool · P show/hide the Job panel · ` console · Ctrl+O add a file

Units in the UI are inches. Machine is driven in mm (`$13=0`).

## Code layout

```
burner_bridge.py      serial (termios / Win32) + simulator + WebSocket + static files + Ask Claude endpoints
burner.cmd/.sh        launchers;  flake.nix = Nix package, app, NixOS module
web/index.html        page markup
web/css/burner.css    styles
web/engine/*.js       pure logic, ES modules, no DOM: core, geom, dxf, gcode, svgpath,
                      jobs (generate / import / load), worker (runs jobs off the UI thread)
web/ui/NN-*.js        UI scripts, loaded in order (09 Test Lab + Material, 11 machine profiles +
                      reconnect, 12 resume, 16 Ask Claude)
tests/                golden G-code, fixtures, harnesses
```

## Speed

Generating, importing DXFs and loading G-code run in a Web Worker, so the UI, STOP and
streaming never freeze; long jobs show a progress bar with Cancel. The map draws from cached
paths and just scales the last frame while you zoom or pan. SVGs are flattened by Burner's own
path parser (linear time; the browser's `getPointAtLength` was quadratic).

Measured on the heavy fixtures (900x900 map, Chrome):

| | before | after |
|---|---|---|
| Zoom/pan frame, 1.3M-line raster job | 83 ms | 0.08 ms |
| UI frozen while generating that job | 1.6 s | 33 ms worst block |
| SVG import, 300 / 3000 curves | 128 s / hours | 30 ms / 130 ms |
| Contour hover/pick, 2100 contours | 0.6 ms | 0.02 ms |
| DXF import, 5700 pieces (UI thread) | 72 ms | 2 ms |


## Tests

What Burner sends to the laser is pinned by `tests/golden/golden.json`, captured from the
original single-file version: DXF, SVG, gray + dithered rasters, a combined layout, every Test
Lab block, the time estimate, the preview, and a 5700-piece DXF. A change that alters the G-code
shows up here.

```
node tests/engine.test.mjs        # engine + worker job path, no browser
node tests/join.test.mjs          # fast contour joiner == original, incl. 30 random dense layouts
node tests/resume.test.mjs        # resume-from-line burns the same as the original; air assist output
python tests/capture_server.py    # serves the repo on :8799 and accepts POST /capture/<name>
```

Then open http://127.0.0.1:8799/web/index.html and run these in the console:

- `tests/golden-harness.js`: POST its result to `/capture/run`, then `python tests/compare_golden.py run` (byte-exact).
- `tests/svg-compare.js`: the SVG importer vs a 10x finer reference of the true shape (must be within 0.02 mm).
- `tests/perf-harness.js`: the timings above. `python tests/fixtures/make_heavy.py` regenerates the heavy fixtures.
