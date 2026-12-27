# Polonium (Codrax fork)

KWin 6 tiling script (TypeScript → one ES module loaded by QML), plus Polonium Effects
and the Polonium Smooth Movement KWin effect. Work happens on the `fixes` branch;
`fork` is github.com/Codrax/polonium, `origin` is upstream zeroxoneafour/polonium.
The installer and README for the whole setup live in
github.com/Codrax/Ripoff-Hyperland-on-KDE.

## Layout

- `src/` – TypeScript, bundled by esbuild into `pkg/contents/code/main.mjs`
  - `controller/` – event queue, config, handlers (window, workspace, shortcuts, border)
  - `driver/` – maps KWin windows/tiles to engine windows/tiles
  - `engine/` – layout engines (btree, half, threecolumn, pillars, pager, kwin)
- `src/qml/` – QML loaded by KWin (`main.qml` entry, `border.qml` focus border,
  `dbus.qml` D-Bus calls, `settings.qml` popup, `shortcuts.qml`)
- `res/` – `metadata.json`, `main.xml` (config schema), `config.ui` (settings page)
- `effects/smooth-movement/` – Polonium Smooth Movement, a GPLv3 fork of
  Peter Fajdiga's Geometry Change effect (keep its LICENSE and credit)

## Building without Node installed

This machine has no `node`/`npm`. pnpm is installed and deps are in `node_modules`
(pnpm-lock.yaml / pnpm-workspace.yaml are excluded locally via `.git/info/exclude`).

- Bundle + package: put esbuild's native binary on PATH and swap `npx esbuild` for
  `esbuild` in the Makefile for the build, then restore it:
  ```bash
  export PATH="$PWD/node_modules/.pnpm/@esbuild+linux-x64@0.28.2/node_modules/@esbuild/linux-x64/bin:$PATH"
  rm -rf pkg polonium.kwinscript
  sed -i 's/^\tnpx esbuild/\tesbuild/' Makefile && make build; sed -i 's/^\tesbuild --bundle/\tnpx esbuild --bundle/' Makefile
  ```
- Type check: `pnpm dlx node@26 node_modules/typescript/bin/tsc --noEmit -p .`
- Format: `pnpm dlx node@26 node_modules/prettier/bin/prettier.cjs --write src`
- Install script: `kpackagetool6 -t KWin/Script -u polonium.kwinscript`
- Install effect: `make effects` (`.PHONY`, the target name matches the folder)
- KWin sometimes drops `poloniumEnabled` from `[Plugins]`; after installing, run
  `kwriteconfig6 --file kwinrc --group Plugins --key poloniumEnabled true`

## Testing: KWin caches scripts

- KWin keeps a script's QML/JS in memory per file URL until KWin restarts. Reinstalling,
  toggling the script in KWin Scripts or `unloadScript` + reconfigure all keep running
  the OLD code. Only `kwin_wayland --replace` (or logging out) loads a new build.
  Restarting KWin closes the Claude desktop app; ask the user first.
- To test QML without restarting, load a throwaway script from a NEW folder:
  ```bash
  ID=$(qdbus6 org.kde.KWin /Scripting org.kde.kwin.Scripting.loadDeclarativeScript /path/contents/ui/main.qml testname)
  qdbus6 org.kde.KWin /Scripting/Script$ID org.kde.kwin.Script.run
  # ... later
  qdbus6 org.kde.KWin /Scripting/Script$ID org.kde.kwin.Script.stop
  ```
  Never load a second copy of Polonium itself this way.
- Screenshots for checking visuals: `spectacle -b -n -f -o file.png`.
- Logs: `journalctl --user _PID=$(pgrep -x kwin_wayland)`. Set
  `[Script-polonium] LogLevel=3` for debug output, then delete the key again.
- Polonium reloads its config live on `options.configChanged` (`Controller.reloadConfig`),
  so `qdbus6 org.kde.KWin /KWin org.kde.KWin.reconfigure` is the same as pressing Apply.

## KWin scripting constraints learned the hard way

- `windowAdded` only fires for new windows; existing ones are registered in
  `registerExistingWindows()`, which must run after the controller singleton is set
  (handlers call `controller()`).
- KWin refuses to tile non-resizable windows and applet popups (`Tile::manage` returns
  false). The driver drops any window KWin rejects from the engine, otherwise it leaves
  an empty slot.
- Scripts cannot create a plain QML `Window` ("Type cannot be created in QML"). Use
  `PlasmaCore.Dialog` with `outputOnly: true` (KWin then passes clicks through,
  see `InternalWindow::hitTest`). A moving/resizing Dialog gets repositioned, so the
  focus border is one screen-sized overlay that never moves; only the Rectangle inside
  animates.
- KWin's own windows (the border overlay, settings popup, OSDs) reach `windowAdded`
  too. `isKWinWindow()` filters them regardless of user ignore lists; the overlay is
  recognised by its caption `polonium-focus-border`.
- Scripts cannot write config. Rounded Corners' settings are written through
  `org.kde.plasmashell /PlasmaShell evaluateScript` with Plasma's `ConfigFile`, then
  `reconfigureEffect kwin4_effect_shapecorners` (`dbus.qml` `applyRoundedCorners`).
- Effects are switched with `org.kde.KWin /Effects loadEffect/unloadEffect`; that only
  lasts the session, so Polonium re-applies it on every start and reload.
- Known bug: Polonium doesn't disconnect its signal handlers when unloaded. Toggling it
  off/on in KWin Scripts leaves a dead copy that logs `TypeError ... is not a function`
  on every event until KWin restarts. Pressing Apply no longer causes this.

## Effects setup

- Rounded Corners: use the AUR `kwin-effect-rounded-corners-git`; prebuilt packages
  can target another KWin version and fail to load ("built for a different version of
  KWin"). It needs `DisableRoundTile=false` (tiled windows are skipped by default) and
  `UseNativeDecorationShadows=false` (the decoration's square shadow leaves a visible
  square at rounded corners). Polonium writes both.
- Polonium Smooth Movement replaces Geometry Change; never run both. It skips moves in
  a window's first `SettleTime` ms (new windows get moved into their tile right after
  opening) and continues from the on-screen position when retargeted mid-animation.

## Conventions

- Settings: add the entry to `res/main.xml`, a `kcfg_<Name>` widget to `res/config.ui`,
  and read it in `controller/config.ts` with `rc("<Name>", default)`. Make it work with
  live reload (`reloadConfig`).
- Credits: Vaughan Milliman (Polonium), Codrax (fork, Polonium Effects), Peter Fajdiga
  (Geometry Change), Matin Lotfaliei (Rounded Corners). Keep authors in
  `res/metadata.json` and the effect's `metadata.json`.
