import { Workspace, KWin, ShortcutHandler, DBusCall } from "kwin-api/qml";
import { Activity, Options, Output, VirtualDesktop, Window } from "kwin-api";
import { QTimer, Console, Signal, QObject, Qt } from "kwin-api/qt";
import { TilingEngineType } from "../engine";

export interface QmlApi {
    workspace: Workspace;
    options: Options;
    kwin: KWin;
    console: Console;
    qt: Qt;
}

export interface QmlObjects {
    root: QObject;
    eventTimer: QTimer;
    doubleTapTimer: QTimer;
    shortcuts: Shortcuts;
    settings: Settings;
    dbus: DBus;
    border: FocusBorder;
}

export interface Shortcuts {
    toggleActiveTiling(): ShortcutHandler;
    toggleAllTiling(): ShortcutHandler;

    setEngineBTree(): ShortcutHandler;
    setEngineHalf(): ShortcutHandler;
    setEngineThreeColumn(): ShortcutHandler;
    setEnginePillars(): ShortcutHandler;
    setEnginePager(): ShortcutHandler;
    setEngineKWin(): ShortcutHandler;

    activateAbove(): ShortcutHandler;
    activateBelow(): ShortcutHandler;
    activateLeft(): ShortcutHandler;
    activateRight(): ShortcutHandler;

    placeAbove(): ShortcutHandler;
    placeBelow(): ShortcutHandler;
    placeLeft(): ShortcutHandler;
    placeRight(): ShortcutHandler;

    resizeUp(): ShortcutHandler;
    resizeDown(): ShortcutHandler;
    resizeLeft(): ShortcutHandler;
    resizeRight(): ShortcutHandler;

    toggleSettingsMenu(): ShortcutHandler;
    cycleEngine(): ShortcutHandler;
}

export interface Settings extends QObject {
    visible: boolean;
    show(
        desktop: VirtualDesktop,
        activity: Activity,
        output: Output,
        engineType: TilingEngineType,
        engineSettings: object,
    ): void;
    hide(): void;
    saveSettings: Signal<
        (
            desktop: VirtualDesktop,
            activity: Activity,
            output: Output,
            engineType: TilingEngineType | undefined,
            engineSettings: object | undefined,
        ) => void
    >;
    resetSettings: Signal<
        (desktop: VirtualDesktop, activity: Activity, output: Output) => void
    >;
}

export interface DBus extends QObject {
    getSettings(): DBusCall;
    setSettings(): DBusCall;
    resetSettings(): DBusCall;
    moveMouseToFocus(): void;
    setEffect(name: string, enabled: boolean): void;
    applyRoundedCorners(radius: number): void;
}

export interface FocusBorder extends QObject {
    configure(
        borderWidth: number,
        borderColor: unknown,
        radius: number,
        duration: number,
        animate: boolean,
    ): void;
    moveTo(
        x: number,
        y: number,
        width: number,
        height: number,
        glide: boolean,
    ): void;
    track(window: Window | null, glide: boolean): void;
    hide(): void;
}
