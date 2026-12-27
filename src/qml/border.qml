// border.qml - Animated border drawn around the focused window

import QtQuick;
import QtQuick.Window;
import org.kde.kwin;

Item {
    id: root;

    property int borderWidth: 3;
    property color borderColor: "#3daee9";
    property int radius: 10;
    property int duration: 250;
    property bool animate: true;
    // in the middle of a move the border fades down to this opacity
    property real fadeOpacity: 0.15;

    // geometry of the window the border surrounds (not including the border itself)
    property real targetX: 0;
    property real targetY: 0;
    property real targetWidth: 0;
    property real targetHeight: 0;

    function configure(borderWidth, borderColor, radius, duration, animate) {
        root.borderWidth = borderWidth;
        root.borderColor = borderColor;
        root.radius = radius;
        root.duration = duration;
        root.animate = animate;
    }

    // move the border around a window geometry. glide = animate the move with the fade effect,
    // otherwise jump there (used when the window itself is being moved or resized)
    function moveTo(x, y, width, height, glide) {
        const wasVisible = overlay.visible;
        moveAnimation.stop();
        if (!glide || !root.animate || !wasVisible) {
            root.targetX = x;
            root.targetY = y;
            root.targetWidth = width;
            root.targetHeight = height;
            overlay.applyGeometry();
            frame.opacity = wasVisible || !root.animate ? 1 : 0;
            overlay.visible = true;
            if (!wasVisible && root.animate) {
                fadeIn.restart();
            }
            return;
        }
        xAnim.to = x;
        yAnim.to = y;
        wAnim.to = width;
        hAnim.to = height;
        moveAnimation.restart();
    }

    function hide() {
        moveAnimation.stop();
        fadeIn.stop();
        overlay.visible = false;
    }

    onTargetXChanged: overlay.applyGeometry();
    onTargetYChanged: overlay.applyGeometry();
    onTargetWidthChanged: overlay.applyGeometry();
    onTargetHeightChanged: overlay.applyGeometry();
    onBorderWidthChanged: overlay.applyGeometry();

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
        from: 0;
        to: 1;
        duration: root.duration;
        easing.type: Easing.OutQuad;
    }

    Window {
        id: overlay;

        visible: false;
        color: "transparent";
        flags: Qt.FramelessWindowHint | Qt.WindowTransparentForInput | Qt.WindowDoesNotAcceptFocus | Qt.WindowStaysOnTopHint | Qt.BypassWindowManagerHint | Qt.ToolTip;

        function applyGeometry() {
            const bw = root.borderWidth;
            overlay.x = Math.round(root.targetX - bw);
            overlay.y = Math.round(root.targetY - bw);
            overlay.width = Math.max(1, Math.round(root.targetWidth + bw * 2));
            overlay.height = Math.max(1, Math.round(root.targetHeight + bw * 2));
        }

        Rectangle {
            id: frame;

            anchors.fill: parent;
            color: "transparent";
            border.width: root.borderWidth;
            border.color: root.borderColor;
            radius: root.radius + root.borderWidth;
            antialiasing: true;
        }
    }
}
