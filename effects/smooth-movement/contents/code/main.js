"use strict";

// Polonium Smooth Movement
// Fork of the Geometry Change effect by Peter Fajdiga
// (https://github.com/peterfajdiga/kwin4_effect_geometry_change), GPLv3.
//
// Changes for Polonium:
// - moves during a window's first SettleTime ms are not animated. A tiling script moves
//   new windows into their tile shortly after they open, and animating from the spot
//   KWin first placed them looks rough. The open animation covers new windows instead.
// - when a window is moved again while still animating, the new animation starts from
//   where the window currently is on screen instead of stacking a second animation on
//   top, so rapid layout changes stay smooth.

class PoloniumSmoothMovementEffect {
    constructor() {
        effect.configChanged.connect(this.loadConfig.bind(this));
        effect.animationEnded.connect(this.animationEnded.bind(this));

        const manageFn = this.manage.bind(this);
        effects.windowAdded.connect(manageFn);
        effects.stackingOrder.forEach((window) => {
            manageFn(window);
            // windows that already exist are settled
            window.geometryChangeData.createdTime = 0;
        });

        this.loadConfig();
    }

    loadConfig() {
        const duration = effect.readConfig("Duration", 250);
        this.duration = animationTime(duration);
        this.settleTime = effect.readConfig("SettleTime", 250);
        this.excludedWindowClasses = effect
            .readConfig("ExcludedWindowClasses", "krunner,yakuake")
            .split(",")
            .map((x) => x.trim())
            .filter((x) => x.length > 0);
    }

    manage(window) {
        window.geometryChangeData = {
            createdTime: Date.now(),
            // the running animation, if any
            animation: null,
            maximizedStateAboutToChange: false,
        };
        window.windowFrameGeometryChanged.connect(
            this.onWindowFrameGeometryChanged.bind(this),
        );
        window.windowMaximizedStateAboutToChange.connect(
            this.onWindowMaximizedStateAboutToChange.bind(this),
        );
        window.windowStartUserMovedResized.connect(
            this.onWindowStartUserMovedResized.bind(this),
        );
        window.windowFinishUserMovedResized.connect(
            this.onWindowFinishUserMovedResized.bind(this),
        );
    }

    animationEnded(window, animationId) {
        const data = window.geometryChangeData;
        if (data === undefined || data.animation === null) {
            return;
        }
        if (data.animation.id === animationId) {
            data.animation = null;
            window.setData(Effect.WindowForceBlurRole, null);
        }
    }

    isWindowClassExluded(windowClass) {
        return windowClass
            .split(" ")
            .some((part) => this.excludedWindowClasses.includes(part));
    }

    // where the window is drawn right now, following the running animation's OutExpo curve
    visibleGeometry(animation) {
        const elapsed = Date.now() - animation.startTime;
        const t = Math.min(Math.max(elapsed / animation.duration, 0), 1);
        const progress = t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
        const from = animation.from;
        const to = animation.to;
        return {
            x: from.x + (to.x - from.x) * progress,
            y: from.y + (to.y - from.y) * progress,
            width: from.width + (to.width - from.width) * progress,
            height: from.height + (to.height - from.height) * progress,
        };
    }

    cancelAnimation(window) {
        const data = window.geometryChangeData;
        if (data.animation !== null) {
            cancel(data.animation.id);
            data.animation = null;
            window.setData(Effect.WindowForceBlurRole, null);
        }
    }

    onWindowFrameGeometryChanged(window, oldGeometry) {
        const data = window.geometryChangeData;
        if (data === undefined) {
            return;
        }
        const windowTypeSupportsAnimation =
            window.normalWindow || window.dialog || window.modal;
        const isUserMoveResize =
            window.move || window.resize || this.userResizing;
        const maximizationChange = data.maximizedStateAboutToChange;
        data.maximizedStateAboutToChange = false;
        if (
            !window.managed ||
            !window.visible ||
            !window.onCurrentDesktop ||
            window.minimized ||
            !windowTypeSupportsAnimation ||
            (isUserMoveResize && !maximizationChange) ||
            this.isWindowClassExluded(window.windowClass)
        ) {
            this.cancelAnimation(window);
            return;
        }

        const windowAgeMs = Date.now() - data.createdTime;
        if (windowAgeMs < 0) {
            // May happen after time zone change. Let's fix the created time, so it's not in the future.
            data.createdTime = Date.now();
        } else if (windowAgeMs < this.settleTime) {
            // new windows get moved into their tile right after opening, don't animate that
            return;
        }

        // start from where the window is drawn now, not where it last was logically
        let from = {
            x: oldGeometry.x,
            y: oldGeometry.y,
            width: oldGeometry.width,
            height: oldGeometry.height,
        };
        if (data.animation !== null) {
            from = this.visibleGeometry(data.animation);
            this.cancelAnimation(window);
        }

        const newGeometry = window.geometry;
        if (newGeometry.width <= 0 || newGeometry.height <= 0) {
            return;
        }
        const xDelta = newGeometry.x - from.x;
        const yDelta = newGeometry.y - from.y;
        const widthDelta = newGeometry.width - from.width;
        const heightDelta = newGeometry.height - from.height;
        if (
            Math.abs(xDelta) < 1 &&
            Math.abs(yDelta) < 1 &&
            Math.abs(widthDelta) < 1 &&
            Math.abs(heightDelta) < 1
        ) {
            return;
        }
        const widthRatio = from.width / newGeometry.width;
        const heightRatio = from.height / newGeometry.height;

        window.setData(Effect.WindowForceBlurRole, true);

        const id = animate({
            window: window,
            duration: this.duration,
            curve: QEasingCurve.OutExpo,
            animations: [
                {
                    type: Effect.Translation,
                    from: {
                        value1: -xDelta - widthDelta / 2,
                        value2: -yDelta - heightDelta / 2,
                    },
                    to: {
                        value1: 0,
                        value2: 0,
                    },
                },
                {
                    type: Effect.Scale,
                    from: {
                        value1: widthRatio,
                        value2: heightRatio,
                    },
                    to: {
                        value1: 1,
                        value2: 1,
                    },
                },
            ],
        });

        data.animation = {
            id: id,
            startTime: Date.now(),
            duration: this.duration,
            from: from,
            to: {
                x: newGeometry.x,
                y: newGeometry.y,
                width: newGeometry.width,
                height: newGeometry.height,
            },
        };
    }

    onWindowMaximizedStateAboutToChange(window, horizontal, vertical) {
        window.geometryChangeData.maximizedStateAboutToChange = true;
    }

    onWindowStartUserMovedResized(window) {
        this.userResizing = true;
    }

    onWindowFinishUserMovedResized(window) {
        this.userResizing = false;
    }
}

new PoloniumSmoothMovementEffect();
