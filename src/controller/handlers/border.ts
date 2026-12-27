// border.ts - Keeps the animated focus border around the active window

import { Workspace } from "kwin-api/qml";
import { Window } from "kwin-api";
import { config, console, controller as ctrl } from "..";
import { FocusBorder } from "../../extern";

export class BorderHandler {
    private workspace: Workspace;
    private border: FocusBorder;
    private window: Window | null = null;
    private dead: boolean = false;
    private boundUpdate: () => void;
    private boundGeometryChanged: () => void;

    constructor(workspace: Workspace, border: FocusBorder) {
        this.workspace = workspace;
        this.border = border;
        this.boundUpdate = this.update.bind(this, false);
        this.boundGeometryChanged = this.geometryChanged.bind(this);
        // always listen, so the border can be turned on and off from settings at runtime
        this.workspace.windowActivated.connect(this.windowActivated.bind(this));
        this.workspace.currentDesktopChanged.connect(this.boundUpdate);
        this.reconfigure();
        this.windowActivated(this.workspace.activeWindow);
    }

    // apply the current focus border settings
    reconfigure() {
        if (this.dead) return;
        try {
            this.border.configure(
                config().focusBorderWidth,
                config().focusBorderColor,
                config().focusBorderRadius,
                config().focusBorderDuration,
                config().focusBorderAnimate,
            );
        } catch (e) {
            this.dead = true;
            console().warn("focus border stopped -", e);
            return;
        }
        this.update(false);
    }

    private windowActivated(window: Window | null) {
        if (this.window !== null) {
            this.window.frameGeometryChanged.disconnect(
                this.boundGeometryChanged,
            );
            this.window.fullScreenChanged.disconnect(this.boundUpdate);
            this.window.minimizedChanged.disconnect(this.boundUpdate);
            this.window.maximizedChanged.disconnect(this.boundUpdate);
            this.window.desktopsChanged.disconnect(this.boundUpdate);
        }
        this.window = window;
        if (window !== null) {
            window.frameGeometryChanged.connect(this.boundGeometryChanged);
            window.fullScreenChanged.connect(this.boundUpdate);
            window.minimizedChanged.connect(this.boundUpdate);
            window.maximizedChanged.connect(this.boundUpdate);
            window.desktopsChanged.connect(this.boundUpdate);
        }
        this.update(true);
    }

    // follow the window directly while the user drags or resizes it,
    // glide when the layout moves it
    private geometryChanged() {
        const window = this.window;
        this.update(window !== null && !window.move && !window.resize);
    }

    private shouldShow(window: Window | null): window is Window {
        if (window === null || !ctrl().windowExists(window)) return false;
        // only windows polonium manages (skips popups, panels, ignored windows)
        const handler = ctrl().getWindowHandler(window);
        if (handler === undefined) return false;
        if (
            window.fullScreen ||
            window.minimized ||
            handler.maximized ||
            window.specialWindow ||
            window.popupWindow
        ) {
            return false;
        }
        const desktops = window.desktops;
        return (
            desktops.length === 0 ||
            desktops.includes(this.workspace.currentDesktop)
        );
    }

    // called after polonium rebuilds the layout
    refresh() {
        this.update(true);
    }

    private update(glide: boolean) {
        if (this.dead) return;
        try {
            const window = this.window;
            if (!config().focusBorder || !this.shouldShow(window)) {
                this.border.hide();
                return;
            }
            this.border.track(window, glide);
        } catch (e) {
            // the border qml object is gone (ex. this is a leftover instance after
            // polonium was turned off), stop touching it
            this.dead = true;
            console().warn("focus border stopped -", e);
        }
    }
}
