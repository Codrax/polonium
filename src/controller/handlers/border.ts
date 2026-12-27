// border.ts - Keeps the animated focus border around the active window

import { Workspace } from "kwin-api/qml";
import { Window } from "kwin-api";
import { config, controller as ctrl } from "..";
import { FocusBorder } from "../../extern";

export class BorderHandler {
    private workspace: Workspace;
    private border: FocusBorder;
    private window: Window | null = null;
    private boundUpdate: () => void;
    private boundGeometryChanged: () => void;

    constructor(workspace: Workspace, border: FocusBorder) {
        this.workspace = workspace;
        this.border = border;
        this.boundUpdate = this.update.bind(this, false);
        this.boundGeometryChanged = this.geometryChanged.bind(this);
        if (!config().focusBorder) {
            this.border.hide();
            return;
        }
        this.border.configure(
            config().focusBorderWidth,
            config().focusBorderColor,
            config().focusBorderRadius,
            config().focusBorderDuration,
            config().focusBorderAnimate,
        );
        this.workspace.windowActivated.connect(this.windowActivated.bind(this));
        this.workspace.currentDesktopChanged.connect(this.boundUpdate);
        this.windowActivated(this.workspace.activeWindow);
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
        const window = this.window;
        if (!this.shouldShow(window)) {
            this.border.hide();
            return;
        }
        const geometry = window.frameGeometry;
        this.border.moveTo(
            geometry.x,
            geometry.y,
            geometry.width,
            geometry.height,
            glide,
        );
    }
}
