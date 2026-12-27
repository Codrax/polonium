import QtQuick;
import org.kde.kwin;

Item {
    id: root;

    function getSettings() {
        return getSettingsObj;
    }
    DBusCall {
        id: getSettingsObj;

        service: "xyz.vaughanm.polonium";
        path: "/saver";
        dbusInterface: "xyz.vaughanm.polonium";
        method: "GetSettings";
    }

    function setSettings() {
        return setSettingsObj;
    }
    DBusCall {
        id: setSettingsObj;

        service: "xyz.vaughanm.polonium";
        path: "/saver";
        dbusInterface: "xyz.vaughanm.polonium";
        method: "SetSettings";
    }

    function resetSettings() {
        return resetSettingsObj;
    }
    DBusCall {
        id: resetSettingsObj;

        service: "xyz.vaughanm.polonium";
        path: "/saver";
        dbusInterface: "xyz.vaughanm.polonium";
        method: "ResetSettings";
    }

    function moveMouseToFocus() {
        moveMouseToFocusObj.call();
    }
    DBusCall {
        id: moveMouseToFocusObj;

        service: "org.kde.kglobalaccel";
        path: "/component/kwin";
        dbusInterface: "org.kde.kglobalaccel.Component";
        method: "invokeShortcut";
        arguments: ["MoveMouseToFocus"];
    }

    // turn a kwin effect on or off for this session
    function setEffect(name, enabled) {
        const call = enabled ? loadEffectObj : unloadEffectObj;
        call.arguments = [name];
        call.call();
    }
    DBusCall {
        id: loadEffectObj;

        service: "org.kde.KWin";
        path: "/Effects";
        dbusInterface: "org.kde.kwin.Effects";
        method: "loadEffect";
    }
    DBusCall {
        id: unloadEffectObj;

        service: "org.kde.KWin";
        path: "/Effects";
        dbusInterface: "org.kde.kwin.Effects";
        method: "unloadEffect";
    }

    // polonium effects owns the window corner radius: write it into the rounded corners
    // effect's config through plasma's scripting api (kwin scripts can't write config),
    // then reload the effect
    function applyRoundedCorners(radius) {
        const r = Math.max(0, Math.round(radius));
        roundedCornersConfigObj.arguments = [
            "var c = ConfigFile('kwinrc', 'Round-Corners');" +
            "c.writeEntry('Size', " + r + ");" +
            "c.writeEntry('InactiveCornerRadius', " + r + ");" +
            "c.writeEntry('DisableRoundTile', false);" +
            "c.writeEntry('DisableOutlineTile', true);" +
            "c.writeEntry('DisableRoundMaximize', true);" +
            // the decoration's own shadow is square and leaves a hole at rounded corners,
            // so let the effect draw a rounded shadow instead
            "c.writeEntry('UseNativeDecorationShadows', false);" +
            "c.writeEntry('OutlineThickness', 0);" +
            "c.writeEntry('InactiveOutlineThickness', 0);" +
            "c.writeEntry('SecondOutlineThickness', 0);" +
            "c.writeEntry('InactiveSecondOutlineThickness', 0);"
        ];
        roundedCornersConfigObj.call();
    }
    DBusCall {
        id: roundedCornersConfigObj;

        service: "org.kde.plasmashell";
        path: "/PlasmaShell";
        dbusInterface: "org.kde.PlasmaShell";
        method: "evaluateScript";

        onFinished: reconfigureRoundedCornersObj.call();
        onFailed: reconfigureRoundedCornersObj.call();
    }
    DBusCall {
        id: reconfigureRoundedCornersObj;

        service: "org.kde.KWin";
        path: "/Effects";
        dbusInterface: "org.kde.kwin.Effects";
        method: "reconfigureEffect";
        arguments: ["kwin4_effect_shapecorners"];
    }
}
