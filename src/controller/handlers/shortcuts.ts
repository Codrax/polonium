import { Workspace } from "kwin-api/qml";
import { Shortcuts } from "../../extern";
import { config, console, controller as ctrl, qt } from "..";
import { Direction, TilingEngineType } from "../../engine";
import { Display } from "../event";
import { Edge, Tile, Window } from "kwin-api";
import { QTimer } from "kwin-api/qt";
import { KWinVersion, WarpCursor } from "../config";
import { WindowHandler } from ".";

export class ShortcutsHandler {
    private workspace: Workspace;
    private shortcuts: Shortcuts;
    private doubleTapTimer: QTimer;
    // last activate shortcut, kept for the double tap delay so a second tap can swap
    private pendingSwap: { edge: Edge; origin: Window; target: Window } | null =
        null;
    // last activate shortcut pressed on a floating window, so a second tap can tile it
    private pendingTile: { edge: Edge; window: Window } | null = null;

    constructor(
        workspace: Workspace,
        shortcuts: Shortcuts,
        doubleTapTimer: QTimer,
    ) {
        this.workspace = workspace;
        this.shortcuts = shortcuts;
        this.doubleTapTimer = doubleTapTimer;
        this.doubleTapTimer.repeat = false;
        this.doubleTapTimer.triggered.connect(() => {
            this.pendingSwap = null;
            this.pendingTile = null;
        });

        this.shortcuts
            .toggleActiveTiling()
            .activated.connect(this.toggleActiveTiling.bind(this));
        this.shortcuts
            .toggleAllTiling()
            .activated.connect(this.toggleAllTiling.bind(this));

        this.shortcuts
            .setEngineBTree()
            .activated.connect(
                this.setEngineType.bind(this, TilingEngineType.BTree),
            );
        this.shortcuts
            .setEngineHalf()
            .activated.connect(
                this.setEngineType.bind(this, TilingEngineType.Half),
            );
        this.shortcuts
            .setEngineThreeColumn()
            .activated.connect(
                this.setEngineType.bind(this, TilingEngineType.ThreeColumn),
            );
        this.shortcuts
            .setEnginePillars()
            .activated.connect(
                this.setEngineType.bind(this, TilingEngineType.Pillars),
            );
        this.shortcuts
            .setEnginePager()
            .activated.connect(
                this.setEngineType.bind(this, TilingEngineType.Pager),
            );
        this.shortcuts
            .setEngineKWin()
            .activated.connect(
                this.setEngineType.bind(this, TilingEngineType.KWin),
            );

        this.shortcuts
            .activateBelow()
            .activated.connect(
                this.activatePressed.bind(this, Edge.BottomEdge),
            );
        this.shortcuts
            .activateAbove()
            .activated.connect(this.activatePressed.bind(this, Edge.TopEdge));
        this.shortcuts
            .activateLeft()
            .activated.connect(this.activatePressed.bind(this, Edge.LeftEdge));
        this.shortcuts
            .activateRight()
            .activated.connect(this.activatePressed.bind(this, Edge.RightEdge));

        this.shortcuts
            .placeBelow()
            .activated.connect(
                this.placeInDirection.bind(this, Edge.BottomEdge),
            );
        this.shortcuts
            .placeAbove()
            .activated.connect(this.placeInDirection.bind(this, Edge.TopEdge));
        this.shortcuts
            .placeLeft()
            .activated.connect(this.placeInDirection.bind(this, Edge.LeftEdge));
        this.shortcuts
            .placeRight()
            .activated.connect(
                this.placeInDirection.bind(this, Edge.RightEdge),
            );

        this.shortcuts
            .resizeDown()
            .activated.connect(
                this.resizeInDirection.bind(this, Edge.BottomEdge),
            );
        this.shortcuts
            .resizeUp()
            .activated.connect(this.resizeInDirection.bind(this, Edge.TopEdge));
        this.shortcuts
            .resizeLeft()
            .activated.connect(
                this.resizeInDirection.bind(this, Edge.LeftEdge),
            );
        this.shortcuts
            .resizeRight()
            .activated.connect(
                this.resizeInDirection.bind(this, Edge.RightEdge),
            );

        this.shortcuts
            .toggleSettingsMenu()
            .activated.connect(this.toggleSettingsMenu.bind(this));

        this.shortcuts
            .cycleEngine()
            .activated.connect(this.cycleEngine.bind(this));
    }

    toggleActiveTiling() {
        const window = this.workspace.activeWindow;
        if (window == null) return;
        const windowHandler = ctrl().getWindowHandler(window);
        if (windowHandler == undefined) return;
        if (ctrl().isWindowTiled(window)) {
            windowHandler.wantsTiled = false;
            ctrl().queueEvent({
                t: "untileWindow",
                window: window,
            });
        } else {
            windowHandler.wantsTiled = true;
            ctrl().queueEvent({
                t: "tileWindow",
                window: window,
            });
        }
    }

    // if any windows are untiled, then tile them all, else untile all
    toggleAllTiling() {
        const display = Display.activeDisplay()!;
        const untiledWindows = new Set<[Window, WindowHandler]>();
        const tiledWindows = new Set<[Window, WindowHandler]>();
        for (const window of this.workspace.windows) {
            const windowHandler = ctrl().getWindowHandler(window);
            // unmanaged windows should also be skipped here
            if (windowHandler == undefined || !display.containsWindow(window)) {
                continue;
            }
            if (ctrl().isWindowTiled(window, display)) {
                tiledWindows.add([window, windowHandler]);
            } else {
                untiledWindows.add([window, windowHandler]);
            }
        }
        if (untiledWindows.size > 0) {
            for (const [window, windowHandler] of untiledWindows) {
                windowHandler.wantsTiled = true;
                ctrl().queueEvent({
                    t: "tileWindow",
                    window: window,
                });
            }
        } else {
            for (const [window, windowHandler] of tiledWindows) {
                windowHandler.wantsTiled = false;
                ctrl().queueEvent({
                    t: "untileWindow",
                    window: window,
                });
            }
        }
    }

    setEngineType(engineType: TilingEngineType) {
        ctrl().queueEvent({
            t: "changeEngine",
            display: Display.activeDisplay()!,
            engineType: engineType,
        });
    }

    getTileInDirection(tile: Tile, edge: Edge): Tile | null {
        let x = tile.absoluteGeometry.x;
        let y = tile.absoluteGeometry.y;
        // kwin fucking up math somehow so add 2 instead of 1 for offset
        switch (edge) {
            case Edge.BottomEdge:
                x += tile.absoluteGeometry.width / 2;
                y += tile.absoluteGeometry.height + 2;
                break;
            case Edge.TopEdge:
                x += tile.absoluteGeometry.width / 2;
                y -= 2;
                break;
            case Edge.LeftEdge:
                x -= 2;
                y += tile.absoluteGeometry.height / 2;
                break;
            case Edge.RightEdge:
                x += tile.absoluteGeometry.width + 2;
                y += tile.absoluteGeometry.height / 2;
                break;
            default:
                return null;
        }
        const point = qt().point(Math.floor(x), Math.floor(y));
        console().debug("selecting tile for point", point);
        const screen = this.workspace.screenAt(point);
        const desktop =
            config().kwinVersion >= KWinVersion.SixSeven
                ? this.workspace.currentDesktopForScreen(screen)
                : this.workspace.currentDesktop;
        const rootTile = this.workspace.rootTile(screen, desktop);
        if (tile == rootTile) {
            return null;
        }
        return rootTile.pick(point);
    }

    // a tap activates the window in a direction right away. a second tap in the same
    // direction within the double tap delay swaps the original window with that window
    activatePressed(edge: Edge) {
        const pending = this.pendingSwap;
        const pendingTile = this.pendingTile;
        this.pendingSwap = null;
        this.pendingTile = null;
        this.doubleTapTimer.stop();
        const active = this.workspace.activeWindow;
        // double tap on a floating window tiles it
        if (
            pendingTile !== null &&
            pendingTile.edge === edge &&
            active === pendingTile.window
        ) {
            const handler = ctrl().getWindowHandler(active);
            if (handler !== undefined && !ctrl().isWindowTiled(active)) {
                console().debug("double tap, tiling", active.resourceClass);
                handler.wantsTiled = true;
                ctrl().queueEvent({ t: "tileWindow", window: active });
            }
            return;
        }
        const delay = config().doubleTapDelay;
        // first tap on a floating window: it has no tile to move from, so just wait for a
        // second tap
        if (
            delay > 0 &&
            ctrl().isWindowShown(active) &&
            ctrl().isWindowTiled(active) === false
        ) {
            this.pendingTile = { edge, window: active };
            this.doubleTapTimer.interval = delay;
            this.doubleTapTimer.start();
            return;
        }
        if (
            pending !== null &&
            pending.edge === edge &&
            this.workspace.activeWindow === pending.target
        ) {
            console().debug(
                "double tap, swapping with",
                pending.target.resourceClass,
            );
            ctrl().queueEvent({
                t: "swapWindows",
                window: pending.origin,
                target: pending.target,
            });
            // keep focus on the original window, which now sits in the target spot
            this.workspace.activeWindow = pending.origin;
            return;
        }
        const origin = this.workspace.activeWindow;
        const target = this.activateInDirection(edge);
        if (delay > 0 && origin !== null && target !== null) {
            this.pendingSwap = { edge, origin, target };
            this.doubleTapTimer.interval = delay;
            this.doubleTapTimer.start();
        }
    }

    activateInDirection(edge: Edge): Window | null {
        // nothing usable is focused: focus the first visible window instead
        if (!ctrl().isWindowShown(this.workspace.activeWindow)) {
            const first = ctrl().findFirstShownWindow();
            if (first !== null) {
                this.workspace.activeWindow = first;
                if (config().warpCursor === WarpCursor.OnShortcut) {
                    ctrl().queuePostEvent({ t: "warpCursor", window: first });
                }
            }
            // no origin window, so this tap can't start a double-tap swap
            return null;
        }
        const currentTile = this.workspace.activeWindow?.tile;
        if (currentTile == null) return null;
        const targetTile = this.getTileInDirection(currentTile, edge);
        if (targetTile == null) return null;
        console().debug(
            "activateInDirection geom -",
            targetTile.absoluteGeometry,
        );
        if (targetTile.windows.length == 0) return null;
        const target = targetTile.windows[0];
        this.workspace.activeWindow = target;
        if (config().warpCursor === WarpCursor.OnShortcut) {
            ctrl().queuePostEvent({
                t: "warpCursor",
                window: target,
            });
        }
        return target;
    }

    placeInDirection(edge: Edge) {
        const window = this.workspace.activeWindow;
        if (window === null) {
            return;
        }
        const currentTile = window.tile;
        if (currentTile === null) return;
        let rootTile = currentTile;
        while (rootTile.parent != null) {
            rootTile = rootTile.parent!;
        }
        const targetTile = this.getTileInDirection(currentTile, edge);
        if (targetTile == null) return;
        let direction: Direction | undefined = undefined;
        switch (edge) {
            case Edge.TopEdge:
                direction = Direction.Vertical;
                break;
            case Edge.BottomEdge:
                direction = Direction.Down | Direction.Vertical;
                break;
            case Edge.LeftEdge:
                direction = Direction.None;
                break;
            case Edge.RightEdge:
                direction = Direction.Right;
                break;
            default:
                break;
        }
        // if the old tile x axis center is farther right (greater) than the target x axis center,
        // then set right flag as well
        if (edge & Edge.BottomEdge || edge & Edge.TopEdge) {
            const currentCenter =
                currentTile.absoluteGeometry.x +
                currentTile.absoluteGeometry.width / 2;
            const targetCenter =
                targetTile.absoluteGeometry.x +
                targetTile.absoluteGeometry.width / 2;
            if (currentCenter > targetCenter && direction !== undefined) {
                direction |= Direction.Right;
            }
        } else if (edge & Edge.LeftEdge || edge & Edge.RightEdge) {
            const currentCenter =
                currentTile.absoluteGeometry.y +
                currentTile.absoluteGeometry.height / 2;
            const targetCenter =
                targetTile.absoluteGeometry.y +
                targetTile.absoluteGeometry.height / 2;
            // same thing for left/right primary but up means smaller y
            if (currentCenter > targetCenter && direction !== undefined) {
                direction |= Direction.Down;
            }
        }
        ctrl().queueEvent({
            t: "placeWindow",
            window: window,
            tile: targetTile,
            direction: direction,
        });
        // Add this someday when cursor warp becomes more stable
        /*
        if (
            config().warpCursor === WarpCursor.OnShortcut ||
            config().warpCursor === WarpCursor.Always
        ) {
            ctrl().queuePostEvent({ t: "warpCursor", window: window });
        }
        */
    }

    resizeInDirection(edge: Edge) {
        const currentTile = this.workspace.activeWindow?.tile;
        if (currentTile == null) return;
        let amount = config().tileResizeAmount;
        switch (edge) {
            case Edge.TopEdge: {
                const oldTop = currentTile.absoluteGeometry.y;
                currentTile.resizeByPixels(-amount, Edge.TopEdge);
                if (oldTop == currentTile.absoluteGeometry.y) {
                    currentTile.resizeByPixels(-amount, Edge.BottomEdge);
                }
                break;
            }
            case Edge.BottomEdge: {
                const oldBottom =
                    currentTile.absoluteGeometry.y +
                    currentTile.absoluteGeometry.height;
                currentTile.resizeByPixels(amount, Edge.BottomEdge);
                if (
                    oldBottom ==
                    currentTile.absoluteGeometry.y +
                        currentTile.absoluteGeometry.height
                ) {
                    currentTile.resizeByPixels(amount, Edge.TopEdge);
                }
                break;
            }
            case Edge.LeftEdge: {
                const oldLeft = currentTile.absoluteGeometry.x;
                currentTile.resizeByPixels(-amount, Edge.LeftEdge);
                if (oldLeft == currentTile.absoluteGeometry.x) {
                    currentTile.resizeByPixels(-amount, Edge.RightEdge);
                }
                break;
            }
            case Edge.RightEdge: {
                const oldRight =
                    currentTile.absoluteGeometry.x +
                    currentTile.absoluteGeometry.width;
                currentTile.resizeByPixels(amount, Edge.RightEdge);
                if (
                    oldRight ==
                    currentTile.absoluteGeometry.x +
                        currentTile.absoluteGeometry.width
                ) {
                    currentTile.resizeByPixels(amount, Edge.LeftEdge);
                }
                break;
            }
            default:
                break;
        }
    }

    toggleSettingsMenu() {
        ctrl().queuePostEvent({
            t: "toggleSettingsMenu",
            display: Display.activeDisplay()!,
        });
    }

    cycleEngine() {
        const current = ctrl().getEngineType(Display.activeDisplay()!);
        if (current === undefined) {
            // Should never happen, but it's better for code quality
            // that we assume that it can and we handle the error without assumption.
            return;
        }
        const next = (current + 1) % TilingEngineType._Loop;
        this.setEngineType(next);
    }
}
