// border.qml - Animated border drawn around the focused window
//
// The border is drawn inside one click-through overlay that covers the whole screen and
// never moves. Only the border inside it animates, so the overlay can't drift or get
// repositioned by the window system.

import QtQuick;
import org.kde.kwin;
import org.kde.plasma.core as PlasmaCore;

Item {
    id: root;

    // window caption polonium uses to recognise (and never tile) the overlay
    readonly property string overlayTitle: "polonium-focus-border";

    property int borderWidth: 3;
    property color borderColor: "#3daee9";
    property int radius: 10;
    property int duration: 250;
    property bool animate: true;
    // in the middle of a move the border fades down to this opacity
    property real fadeOpacity: 0.15;

    // the window the border follows, polled so the border never drifts away from it
    property var trackedWindow: null;

    // geometry of the window the border surrounds (global coordinates, without the border)
    property real targetX: 0;
    property real targetY: 0;
    property real targetWidth: 0;
    property real targetHeight: 0;

    // screen the overlay covers
    property rect screenGeometry: Qt.rect(0, 0, 1, 1);

    function configure(borderWidth, borderColor, radius, duration, animate) {
        root.borderWidth = borderWidth;
        root.borderColor = borderColor;
        root.radius = radius;
        root.duration = duration;
        root.animate = animate;
    }

    // follow a window. glide = animate to it with the fade effect, otherwise jump
    function track(window, glide) {
        if (window === null || window === undefined) {
            hide();
            return;
        }
        root.trackedWindow = window;
        const g = window.frameGeometry;
        moveTo(g.x, g.y, g.width, g.height, glide);
    }

    function updateScreen() {
        const window = root.trackedWindow;
        if (window === null || window === undefined || window.output === null || window.output === undefined) {
            return false;
        }
        const s = window.output.geometry;
        if (s.x !== root.screenGeometry.x || s.y !== root.screenGeometry.y || s.width !== root.screenGeometry.width || s.height !== root.screenGeometry.height) {
            root.screenGeometry = Qt.rect(s.x, s.y, s.width, s.height);
            return true;
        }
        return false;
    }

    function moveTo(x, y, width, height, glide) {
        const screenChanged = updateScreen();
        overlay.applyGeometry();
        const wasVisible = overlay.visible;
        if (!glide || !root.animate || !wasVisible || screenChanged) {
            moveAnimation.stop();
            root.targetX = x;
            root.targetY = y;
            root.targetWidth = width;
            root.targetHeight = height;
            if (!wasVisible) {
                frame.opacity = root.animate ? 0 : 1;
                overlay.visible = true;
                overlay.applyGeometry();
                if (root.animate) {
                    fadeIn.restart();
                }
            }
            return;
        }
        // already heading there
        if (moveAnimation.running && xAnim.to === x && yAnim.to === y && wAnim.to === width && hAnim.to === height) {
            return;
        }
        moveAnimation.stop();
        xAnim.to = x;
        yAnim.to = y;
        wAnim.to = width;
        hAnim.to = height;
        moveAnimation.restart();
    }

    function hide() {
        root.trackedWindow = null;
        moveAnimation.stop();
        fadeIn.stop();
        overlay.visible = false;
    }

    // keep the border on the tracked window: catches moves that sent no signal and
    // puts the overlay back if anything moved it
    Timer {
        interval: 50;
        repeat: true;
        running: overlay.visible && root.trackedWindow !== null;
        onTriggered: {
            const window = root.trackedWindow;
            if (window === null || window === undefined) {
                return;
            }
            const g = window.frameGeometry;
            if (g === undefined || g === null) {
                root.hide();
                return;
            }
            overlay.applyGeometry();
            const target = moveAnimation.running
                ? { x: xAnim.to, y: yAnim.to, width: wAnim.to, height: hAnim.to }
                : { x: root.targetX, y: root.targetY, width: root.targetWidth, height: root.targetHeight };
            if (g.x !== target.x || g.y !== target.y || g.width !== target.width || g.height !== target.height) {
                const userMoving = window.move || window.resize;
                root.moveTo(g.x, g.y, g.width, g.height, !userMoving);
            }
        }
    }

    ParallelAnimation {
        id: moveAnimation;

        NumberAnimation {
            id: xAnim;
            target: root;
            property: "targetX";
            duration: root.duration;
            easing.type: Easing.OutCubic;
        }
        NumberAnimation {
            id: yAnim;
            target: root;
            property: "targetY";
            duration: root.duration;
            easing.type: Easing.OutCubic;
        }
        NumberAnimation {
            id: wAnim;
            target: root;
            property: "targetWidth";
            duration: root.duration;
            easing.type: Easing.OutCubic;
        }
        NumberAnimation {
            id: hAnim;
            target: root;
            property: "targetHeight";
            duration: root.duration;
            easing.type: Easing.OutCubic;
        }
        // fade out as it starts moving, fade back in as it reaches the new window
        SequentialAnimation {
            NumberAnimation {
                target: frame;
                property: "opacity";
                to: root.fadeOpacity;
                duration: root.duration * 0.35;
                easing.type: Easing.OutQuad;
            }
            NumberAnimation {
                target: frame;
                property: "opacity";
                to: 1;
                duration: root.duration * 0.65;
                easing.type: Easing.InQuad;
            }
        }
    }

    NumberAnimation {
        id: fadeIn;
        target: frame;
        property: "opacity";
        to: 1;
        duration: root.duration;
        easing.type: Easing.OutQuad;
    }

    // plasma dialog as kwin scripts are not allowed to create plain qml windows.
    // outputOnly makes kwin pass all clicks through it
    PlasmaCore.Dialog {
        id: overlay;

        title: root.overlayTitle;
        visible: false;
        type: PlasmaCore.Dialog.OnScreenDisplay;
        flags: Qt.FramelessWindowHint | Qt.WindowTransparentForInput | Qt.WindowDoesNotAcceptFocus | Qt.WindowStaysOnTopHint;
        location: PlasmaCore.Types.Floating;
        backgroundHints: PlasmaCore.Dialog.NoBackground;
        outputOnly: true;
        hideOnWindowDeactivate: false;

        function applyGeometry() {
            const s = root.screenGeometry;
            if (screenItem.width !== s.width) screenItem.width = s.width;
            if (screenItem.height !== s.height) screenItem.height = s.height;
            if (overlay.x !== s.x) overlay.x = s.x;
            if (overlay.y !== s.y) overlay.y = s.y;
        }

        mainItem: Item {
            id: screenItem;

            width: 1;
            height: 1;

            Rectangle {
                id: frame;

                x: root.targetX - root.screenGeometry.x - root.borderWidth;
                y: root.targetY - root.screenGeometry.y - root.borderWidth;
                width: Math.max(0, root.targetWidth + root.borderWidth * 2);
                height: Math.max(0, root.targetHeight + root.borderWidth * 2);
                color: "transparent";
                border.width: root.borderWidth;
                border.color: root.borderColor;
                radius: root.radius + root.borderWidth;
                antialiasing: true;
            }
        }
    }
}
