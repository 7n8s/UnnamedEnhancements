import { invoke } from "@tauri-apps/api/core";
import MouseArtwork from "./MouseArtwork";
import { ArrowDownToLine, ArrowRight, Battery, BatteryCharging, Check, ChevronRight, CircleHelp, Gauge, Gamepad2, Headphones, Keyboard, Lightbulb, Mouse, Palette, Play, Plus, RefreshCw, Settings, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, Upload, X } from "lucide-react";
import HeadsetWorkspace from "./HeadsetWorkspace";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

type DetectedDevice = { id: string; name: string; manufacturer: string | null; vid: string | null; pid: string | null; connection: string; connected: boolean; deviceKind: "mouse" | "keyboard" };
type X1BatteryStatus = { percentage: number | null; charging: boolean };
type Tab = "overview" | "lighting" | "buttons" | "performance" | "profiles" | "tester" | "help" | "headset" | "settings";
type BackgroundMode = "default" | "solid" | "gradient" | "image" | "nowPlaying";
type ImageFit = "cover" | "contain" | "stretch";
type GlassMode = "regular" | "clear";
type AppNotification = { id: string; title: string; detail: string };
type NowPlayingArtwork = { title: string; artist: string; artwork: string | null };

const tabs: { id: Tab; label: string; icon: typeof Mouse; description: string }[] = [
  { id: "overview", label: "Overview", icon: Mouse, description: "Your mouse, at a glance." },
  { id: "lighting", label: "RGB lighting", icon: Lightbulb, description: "Colour every zone of your Apex 3 TKL." },
  { id: "buttons", label: "Buttons", icon: Keyboard, description: "Make your side buttons work for you." },
  { id: "performance", label: "DPI & sensitivity", icon: Gauge, description: "Find the movement that feels right." },
  { id: "profiles", label: "Profiles", icon: Gamepad2, description: "A setup for every part of your day." },
  { id: "tester", label: "Mouse tester", icon: SlidersHorizontal, description: "A simple space to check your inputs." },
  { id: "help", label: "Help & diagnostics", icon: CircleHelp, description: "A little guidance when you need it." },
  { id: "headset", label: "Stealth 600X", icon: Headphones, description: "Your headset, audio and microphone workspace." },
  { id: "settings", label: "Appearance", icon: Settings, description: "Make this space feel like yours." },
];
const sidebarGroups: { label: string; ids: Tab[] }[] = [
  { label: "Workspace", ids: ["overview", "buttons", "performance", "profiles"] },
  { label: "Audio", ids: ["headset"] },
  { label: "Tools", ids: ["tester", "help"] },
];
const keyboardSidebarGroups: { label: string; ids: Tab[] }[] = [
  { label: "Keyboard", ids: ["overview", "lighting"] },
  { label: "Audio", ids: ["headset"] },
  { label: "Tools", ids: ["help"] },
];
const dpiOnlySidebarGroups: { label: string; ids: Tab[] }[] = [
  { label: "Mouse", ids: ["overview", "performance"] },
  { label: "Audio", ids: ["headset"] },
  { label: "Support", ids: ["help"] },
];
const buttonLabel = (button: string) => ({ "Button 1": "Left click", "Button 2": "Right click", "Button 3": "Wheel click", "Button 4": "Side button 1", "Button 5": "Side button 2", "Button 6": "DPI button" }[button] || button);

type ButtonAction = "Default" | "Keybind" | "Open File Explorer" | "Open Task Manager" | "Open Windows Settings" | "Open Email" | "Back" | "Forward" | "DPI Up" | "DPI Down" | "Custom program" | "Disabled";
type ButtonBinding = { action: ButtonAction; target?: string };
type Profile = { id: string; name: string; dpi: number; polling: string; buttons: Record<string, ButtonBinding> };

const buttonNames = ["Button 1", "Button 2", "Button 3", "Button 4", "Button 5"];
const actions: ButtonAction[] = ["Default", "Keybind", "Open File Explorer", "Open Task Manager", "Open Windows Settings", "Open Email", "Custom program", "Disabled"];
const keybindPresets = ["F", "G", "Space", "Tab", "Ctrl+F", "Alt+Tab", "Ctrl+Shift+S"];
const defaultButtons: Record<string, ButtonBinding> = {
  "Button 1": { action: "Default" }, "Button 2": { action: "Default" }, "Button 3": { action: "Default" },
  "Button 4": { action: "Back" }, "Button 5": { action: "Forward" },
};
const dpiPresets = [400, 800, 1600, 3200, 6400, 12800];
const mouseHotspots = [
  { button: "Button 1", label: "Left click", className: "mouse-zone left-click" },
  { button: "Button 2", label: "Right click", className: "mouse-zone right-click" },
  { button: "Button 3", label: "Wheel click", className: "mouse-zone wheel-click" },
  { button: "Button 4", label: "Side 1", className: "mouse-zone side-one" },
  { button: "Button 5", label: "Side 2", className: "mouse-zone side-two" },
  { button: "Button 6", label: "DPI cycle", className: "mouse-zone dpi-cycle" },
];
const cloneButtons = (buttons = defaultButtons) => Object.fromEntries(buttonNames.map(button => [button, { ...(buttons[button] || { action: "Default" }) }]));
const makeProfile = (name: string, source?: Profile): Profile => ({
  id: crypto.randomUUID(), name, dpi: source?.dpi ?? 800, polling: source?.polling ?? "1000 Hz", buttons: cloneButtons(source?.buttons),
});
const loadProfiles = (): Profile[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem("unnamed-profiles") || "[]") as Profile[];
    if (Array.isArray(parsed) && parsed.length) return parsed.map(profile => ({ ...profile, buttons: cloneButtons(profile.buttons) }));
  } catch { /* Use safe defaults. */ }
  return [makeProfile("Default")];
};

const backgroundStore = "unnamed-appearance";
const backgroundKey = "current-background";
const openBackgroundStore = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(backgroundStore, 1);
  request.onupgradeneeded = () => request.result.createObjectStore("images");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const readBackground = async () => {
  const db = await openBackgroundStore();
  return new Promise<string>((resolve, reject) => {
    const request = db.transaction("images", "readonly").objectStore("images").get(backgroundKey);
    request.onsuccess = () => resolve(typeof request.result === "string" ? request.result : "");
    request.onerror = () => reject(request.error);
  });
};
const writeBackground = async (image: string) => {
  const db = await openBackgroundStore();
  await new Promise<void>((resolve, reject) => {
    const store = db.transaction("images", "readwrite").objectStore("images");
    const request = image ? store.put(image, backgroundKey) : store.delete(backgroundKey);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};
const readAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});
const prepareBackground = async (file: File) => {
  // Preserve the original bytes. Upscaling and WebP re-encoding softened small
  // images and could introduce halos around transparent artwork.
  return readAsDataUrl(file);
};

function hex(value: string, fallback: string) {
  const clean = value.trim().replace(/^#/, "");
  if (/^[0-9a-f]{6}$/i.test(clean)) return `#${clean.toUpperCase()}`;
  if (/^[0-9a-f]{3}$/i.test(clean)) return `#${clean.split("").map(c => c + c).join("").toUpperCase()}`;
  return fallback;
}
function rgbFromHex(value: string) {
  const clean = hex(value, "#FFFFFF").slice(1);
  return { red: Number.parseInt(clean.slice(0, 2), 16), green: Number.parseInt(clean.slice(2, 4), 16), blue: Number.parseInt(clean.slice(4, 6), 16) };
}
function HexColor({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value.slice(1));
  useEffect(() => setText(value.slice(1)), [value]);
  const commit = () => { const v = hex(text, value); setText(v.slice(1)); onChange(v); };
  return <div className="hex-color-control"><span>{label}</span><div className="hex-color-input"><input type="color" aria-label={`${label || "Glass tint"} picker`} value={value} onChange={e => onChange(e.target.value.toUpperCase())} /><b>#</b><input aria-label={`${label || "Glass tint"} hex colour`} value={text} maxLength={6} onChange={e => setText(e.target.value.replace(/[^0-9a-f]/gi, "").slice(0, 6))} onBlur={commit} onKeyDown={e => e.key === "Enter" && commit()} /></div></div>;
}

function KeybindInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const display = value || "Press a key combination";
  return <input className="keybind-input" aria-label="Custom keybind" value={display} onFocus={event => { if (!value) event.currentTarget.value = ""; }} onChange={() => undefined} onKeyDown={event => {
    event.preventDefault();
    if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) return;
    const key = event.key === " " ? "Space" : event.key.startsWith("Arrow") ? event.key.slice(5) : event.key.length === 1 ? event.key.toUpperCase() : event.key;
    if (!/^(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Space|Tab|Enter|Escape|Backspace|Delete|Up|Down|Left|Right)$/.test(key)) return;
    const parts = [event.ctrlKey && "Ctrl", event.altKey && "Alt", event.shiftKey && "Shift", event.metaKey && "Win", key].filter(Boolean);
    onChange(parts.join("+"));
  }} onBlur={event => { event.currentTarget.value = display; }} />;
}

function DpiInput({ value, onApply, compact = false, minimum = 50, maximum = 40000 }: { value: number; onApply: (value: number) => void; compact?: boolean; minimum?: number; maximum?: number }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    if (!text.trim()) { setText(String(value)); return; }
    const parsed = Number(text.replace(/[^0-9]/g, ""));
    const dpi = Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, Math.round(parsed / 50) * 50)) : value;
    setText(String(dpi));
    if (dpi !== value) onApply(dpi);
  };
  return <div className={compact ? "dpi-input compact" : "dpi-input"}><input aria-label="DPI value" value={text} inputMode="numeric" onChange={event => setText(event.target.value.replace(/[^0-9]/g, ""))} onBlur={commit} onKeyDown={event => { if (event.key === "Enter") { event.currentTarget.blur(); } }}/><span>DPI</span></div>;
}

export default function App() {
  const [profiles, setProfiles] = useState<Profile[]>(loadProfiles);
  const [profile, setProfile] = useState(() => localStorage.getItem("unnamed-active-profile") || "");
  const [userName, setUserName] = useState(() => localStorage.getItem("unnamed-user-name") || "");
  const [newProfileName, setNewProfileName] = useState("");
  const [selectedButton, setSelectedButton] = useState("Button 1");
  const [renameTarget, setRenameTarget] = useState<Profile | null>(null);
  const [renameText, setRenameText] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [diagnosticsLoading, setDiagnosticsLoading] = useState(false);
  const [dpiStatus, setDpiStatus] = useState("Saved in this profile");
  const [tab, setTab] = useState<Tab>("overview");
  useLayoutEffect(() => { document.getElementById("main-content")?.scrollTo({ top: 0, behavior: "instant" }); }, [tab]);
  const [devices, setDevices] = useState<DetectedDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [showOtherDevices, setShowOtherDevices] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [battery, setBattery] = useState<number | null>(null);
  const [batteryCharging, setBatteryCharging] = useState(false);
  const [batteryLoading, setBatteryLoading] = useState(false);
  const [batteryError, setBatteryError] = useState<string | null>(null);
  const [dpi, setDpi] = useState(800);
  const [dpiDiagnostics, setDpiDiagnostics] = useState<string | null>(null);
  const [textScale, setTextScale] = useState(() => Number(localStorage.getItem("unnamed-text-scale") || 100));
  const [accentColor, setAccentColor] = useState(() => localStorage.getItem("unnamed-accent-color-v2") || "#8DFFC1");
  const [layoutDensity, setLayoutDensity] = useState<"comfortable" | "compact">(() => localStorage.getItem("unnamed-layout-density") === "compact" ? "compact" : "comfortable");
  const [motionEnabled, setMotionEnabled] = useState(() => localStorage.getItem("unnamed-motion-enabled") !== "false");
  const [minimizeToTray, setMinimizeToTray] = useState(() => localStorage.getItem("unnamed-minimise-to-tray") === "true");
  const [startWithWindows, setStartWithWindows] = useState(false);
  const dpiTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAppliedProfile = useRef<string | null>(null);
  const [notificationQueue, setNotificationQueue] = useState<AppNotification[]>([]);
  const [activeNotification, setActiveNotification] = useState<AppNotification | null>(null);
  const [notificationLeaving, setNotificationLeaving] = useState(false);
  const activeProfile = profiles.find(candidate => candidate.id === profile) ?? profiles[0];
  const notify = (title: string, detail: string) => setNotificationQueue(items => [...items, { id: crypto.randomUUID(), title, detail }].slice(-5));
  const buttons = activeProfile?.buttons ?? defaultButtons;

  const [bgMode, setBgMode] = useState<BackgroundMode>(() => (localStorage.getItem("unnamed-bg-mode") as BackgroundMode) || "default");
  const [bgColor, setBgColor] = useState(() => localStorage.getItem("unnamed-bg-color") || "#101112");
  const [gradA, setGradA] = useState(() => localStorage.getItem("unnamed-bg-gradient-from") || "#101112");
  const [gradB, setGradB] = useState(() => localStorage.getItem("unnamed-bg-gradient-to") || "#202124");
  const [bgImage, setBgImage] = useState("");
  const [nowPlaying, setNowPlaying] = useState<NowPlayingArtwork | null>(null);
  const [backgroundReady, setBackgroundReady] = useState(false);
  const skipInitialBackgroundWrite = useRef(true);
  const [fit, setFit] = useState<ImageFit>(() => (localStorage.getItem("unnamed-bg-fit-v2") as ImageFit) || "cover");
  const [bgFocus, setBgFocus] = useState(() => localStorage.getItem("unnamed-bg-focus") || "center");
  const [bgOpacity, setBgOpacity] = useState(() => Number(localStorage.getItem("unnamed-bg-opacity") || 100));
  const [bgBlur, setBgBlur] = useState(() => Number(localStorage.getItem("unnamed-bg-blur") || 0));
  const [bgSaturation, setBgSaturation] = useState(() => Number(localStorage.getItem("unnamed-bg-saturation") || 100));
  const [uiScale, setUiScale] = useState(() => Number(localStorage.getItem("unnamed-ui-scale") || 100));
  const [testedInputs, setTestedInputs] = useState<string[]>([]);
  const [testerStatus, setTesterStatus] = useState("Waiting for an input");
  const profileImportRef = useRef<HTMLInputElement>(null);

  const [glassMode, setGlassMode] = useState<GlassMode>(() => (localStorage.getItem("unnamed-glass-mode") as GlassMode) || "regular");
  const [glassOpacity, setGlassOpacity] = useState(() => Number(localStorage.getItem("unnamed-glass-opacity") || 72));
  const [glassBlur, setGlassBlur] = useState(() => Number(localStorage.getItem("unnamed-glass-blur") || 26));
  const [glassTint, setGlassTint] = useState(() => localStorage.getItem("unnamed-glass-tint-v2") || "#0C1418");
  const [glassBorder, setGlassBorder] = useState(() => Number(localStorage.getItem("unnamed-glass-border") || 42));
  const [glassRadius, setGlassRadius] = useState(() => Number(localStorage.getItem("unnamed-glass-radius") || 22));

  const defaultZoneColors = ["#7DEEFF", "#6DFFCF", "#A9FF68", "#EDFF55", "#FFD84B", "#FF9D55", "#FF6B8D", "#D977FF"];
  const [zoneColors, setZoneColors] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("unnamed-apex-zone-colors") || "[]") as string[];
      return stored.length === 8 ? stored.map((color, index) => hex(color, defaultZoneColors[index])) : defaultZoneColors;
    } catch { return defaultZoneColors; }
  });
  const [lightingMode, setLightingMode] = useState<"static" | "rainbow">(() => localStorage.getItem("unnamed-apex-mode") === "rainbow" ? "rainbow" : "static");
  const [lightingBrightness, setLightingBrightness] = useState(() => Number(localStorage.getItem("unnamed-apex-brightness") || 14));
  const [lightingStatus, setLightingStatus] = useState("Ready to apply");
  const [lightingBusy, setLightingBusy] = useState(false);

  const mouse = devices.find(device => device.id === selectedDeviceId) ?? devices.find(device => device.deviceKind === "keyboard" && device.pid === "0x1622") ?? devices.find(device => device.connected) ?? devices[0];
  const isApex3Tkl = mouse?.deviceKind === "keyboard" && mouse?.vid === "0x1038" && mouse?.pid === "0x1622";
  const isG305 = /G30[45]/i.test(mouse?.name || "");
  const isModelO = mouse?.name.includes("Model O Wired") ?? false;
  const isDeathAdder = mouse?.name.includes("DeathAdder Essential") ?? false;
  const isCobra = parseInt(mouse?.vid || "", 16) === 0x1532 && parseInt(mouse?.pid || "", 16) === 0x00a3;
  const isHyperXHaste2 = mouse?.name.includes("Pulsefire Haste 2 Wireless") ?? false;
  const isSmartBuyAvatar = mouse?.name.includes("SmartBuy RUSH Avatar") ?? false;
  const isX1 = mouse?.name.includes("Attack Shark X1") ?? false;
  const isX11SE = /Attack Shark X11SE/i.test(mouse?.name || "");
  const isDexpGsCrush = mouse?.name.includes("DEXP GS Crush") ?? false;
  const deviceButtons = isG305 || isModelO || isHyperXHaste2 ? [...buttonNames, "Button 6"] : buttonNames;
  const deviceImage = isApex3Tkl ? "/assets/steelseries/apex-3-tkl-white-cutout.png" : isX11SE ? "/assets/attack-shark/x11se-top.svg" : isHyperXHaste2 ? "/assets/hyperx/pulsefire-haste-2-wireless-top.png" : isSmartBuyAvatar ? "/assets/smartbuy/rush-avatar-sbm-724g-w-top.png" : isG305 ? "/assets/logitech/g305-top.png" : isModelO ? "/assets/glorious/model-o-wired-top.png" : isDeathAdder ? "/assets/razer/deathadder-essential-top-v2.png" : isCobra ? "/assets/razer/razer-cobra-top.png" : isDexpGsCrush ? "/assets/dexp/gs-crush-black-top.png" : "/assets/x1/attack-shark-x1-top.png";
  const deviceClass = isApex3Tkl ? "device-apex" : isX11SE ? "device-x11se" : isHyperXHaste2 ? "device-hyperx" : isSmartBuyAvatar ? "device-smartbuy" : isDeathAdder || isCobra ? "device-deathadder" : isDexpGsCrush ? "device-dexp" : isX1 ? "device-x1" : isG305 ? "device-g305" : isModelO ? "device-model-o" : "device-generic";
  const sideButtonView = (isX1 || isDexpGsCrush || isHyperXHaste2) && (selectedButton === "Button 4" || selectedButton === "Button 5");
  const buttonMapImage = sideButtonView ? (isHyperXHaste2 ? "/assets/hyperx/pulsefire-haste-2-wireless-side.png" : isDexpGsCrush ? "/assets/dexp/gs-crush-black-side.png" : "/assets/x1/attack-shark-x1-side.png") : deviceImage;
  const dpiMinimum = isDeathAdder || isCobra || isHyperXHaste2 ? 100 : isG305 ? 200 : 50;
  const dpiMaximum = isX11SE ? 22000 : isHyperXHaste2 ? 26000 : isDexpGsCrush ? 22000 : isCobra ? 8500 : isDeathAdder ? 6400 : isG305 || isModelO ? 12000 : 40000;
  const connected = Boolean(mouse?.connected);
  const connectionLabel = mouse?.pid === "0x5032" || mouse?.pid === "0xa011" ? "USB-C (wired)" : mouse?.pid === "0x5031" || mouse?.pid === "0xa001" ? "2.4 GHz receiver" : mouse?.connection || "Not reported";
  const canChangeDpi = connected && !isApex3Tkl && (isX1 || isX11SE || isDexpGsCrush || isDeathAdder || isCobra);
  const dpiDeviceName = isX11SE ? "X11SE" : isCobra ? "Cobra" : isDeathAdder ? "DeathAdder" : isDexpGsCrush ? "GS Crush" : "X1";
  const canRemap = !isDexpGsCrush && (selectedButton === "Button 4" || selectedButton === "Button 5");
  const currentTab = tabs.find(item => item.id === tab)!;
  const visibleSidebarGroups = isApex3Tkl ? keyboardSidebarGroups : isDexpGsCrush ? dpiOnlySidebarGroups : sidebarGroups;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  useEffect(() => {
    document.documentElement.style.fontSize = (16 * textScale / 100) + "px";
    return () => { document.documentElement.style.fontSize = ""; };
  }, [textScale]);
  useEffect(() => {
    localStorage.setItem("unnamed-apex-zone-colors", JSON.stringify(zoneColors));
    localStorage.setItem("unnamed-apex-mode", lightingMode);
    localStorage.setItem("unnamed-apex-brightness", String(lightingBrightness));
  }, [zoneColors, lightingMode, lightingBrightness]);
  useEffect(() => {
    if (!devices.length) { if (selectedDeviceId) setSelectedDeviceId(""); return; }
    if (!devices.some(device => device.id === selectedDeviceId)) {
      setSelectedDeviceId((devices.find(device => device.deviceKind === "keyboard" && device.pid === "0x1622") ?? devices[0]).id);
    }
  }, [devices, selectedDeviceId]);
  useEffect(() => {
    if (!isX11SE || !connected || mouse?.vid !== "0x1d57" || mouse?.pid !== "0x2125") return;
    let cancelled = false;
    void invoke<number | null>("get_dpi", { vid: mouse.vid, pid: mouse.pid }).then(value => {
      if (!cancelled && value !== null) {
        setDpi(value);
        setDpiStatus("Read from your X11SE");
      }
    }).catch(reason => {
      if (!cancelled) setDpiStatus("Connect by USB-C to read hardware DPI");
    });
    return () => { cancelled = true; };
  }, [isX11SE, connected, mouse?.id, mouse?.vid, mouse?.pid]);
  useEffect(() => {
    if (isApex3Tkl && !["overview", "lighting", "help", "settings"].includes(tab)) setTab("overview");
    if (isDexpGsCrush && !["overview", "performance", "help", "settings"].includes(tab)) setTab("overview");
  }, [isApex3Tkl, isDexpGsCrush, tab]);
  useEffect(() => {
    localStorage.setItem("unnamed-minimise-to-tray", String(minimizeToTray));
    void invoke("set_minimize_to_tray", { enabled: minimizeToTray }).catch(() => undefined);
  }, [minimizeToTray]);
  useEffect(() => {
    void invoke<boolean>("get_start_with_windows").then(setStartWithWindows).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!renameTarget && !deleteTarget) return;
    const previous = document.activeElement as HTMLElement | null;
    const trap = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setRenameTarget(null); setDeleteTarget(null); }
      if (event.key !== "Tab") return;
      const nodes = Array.from(document.querySelectorAll<HTMLElement>('.modal button:not(:disabled), .modal input:not(:disabled)'));
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", trap);
    return () => { document.removeEventListener("keydown", trap); previous?.focus(); };
  }, [renameTarget, deleteTarget]);

  useEffect(() => {
    if (activeNotification || !notificationQueue.length) return;
    setActiveNotification(notificationQueue[0]);
    setNotificationQueue(items => items.slice(1));
    setNotificationLeaving(false);
  }, [activeNotification, notificationQueue]);
  useEffect(() => {
    if (!activeNotification) return;
    const fadeTimer = window.setTimeout(() => setNotificationLeaving(true), 3400);
    const removeTimer = window.setTimeout(() => { setActiveNotification(null); setNotificationLeaving(false); }, 3850);
    return () => { window.clearTimeout(fadeTimer); window.clearTimeout(removeTimer); };
  }, [activeNotification]);

  useEffect(() => { localStorage.setItem("unnamed-bg-mode", bgMode); localStorage.setItem("unnamed-bg-color", bgColor); localStorage.setItem("unnamed-bg-gradient-from", gradA); localStorage.setItem("unnamed-bg-gradient-to", gradB); localStorage.setItem("unnamed-bg-fit-v2", fit); localStorage.setItem("unnamed-bg-focus", bgFocus); localStorage.setItem("unnamed-bg-opacity", String(bgOpacity)); localStorage.setItem("unnamed-bg-blur", String(bgBlur)); localStorage.setItem("unnamed-bg-saturation", String(bgSaturation)); localStorage.setItem("unnamed-ui-scale", String(uiScale)); localStorage.setItem("unnamed-glass-mode", glassMode); localStorage.setItem("unnamed-glass-opacity", String(glassOpacity)); localStorage.setItem("unnamed-glass-blur", String(glassBlur)); localStorage.setItem("unnamed-glass-tint-v2", glassTint); localStorage.setItem("unnamed-glass-border", String(glassBorder)); localStorage.setItem("unnamed-glass-radius", String(glassRadius)); localStorage.setItem("unnamed-text-scale", String(textScale)); localStorage.setItem("unnamed-user-name", userName.trim()); localStorage.setItem("unnamed-accent-color-v2", accentColor); localStorage.setItem("unnamed-layout-density", layoutDensity); localStorage.setItem("unnamed-motion-enabled", String(motionEnabled)); }, [bgMode,bgColor,gradA,gradB,fit,bgFocus,bgOpacity,bgBlur,bgSaturation,uiScale,textScale,glassMode,glassOpacity,glassBlur,glassTint,glassBorder,glassRadius,userName,accentColor,layoutDensity,motionEnabled]);
  useEffect(() => {
    let active = true;
    // Let the first frame paint before decoding a potentially large custom
    // background. This avoids a visible launch hitch on slower GPUs.
    const timer = window.setTimeout(() => {
      void readBackground()
        .then(image => { if (active) setBgImage(image); })
        .catch(() => undefined)
        .finally(() => { if (active) setBackgroundReady(true); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, []);
  useEffect(() => {
    if (!backgroundReady) return;
    // The old code rewrote the full base64 image to IndexedDB every time the
    // app opened. Skip that hydration pass; persist only an actual user change.
    if (skipInitialBackgroundWrite.current) {
      skipInitialBackgroundWrite.current = false;
      return;
    }
    void writeBackground(bgImage).catch(() => setError("Could not save that background image."));
  }, [bgImage, backgroundReady]);
  useEffect(() => {
    if (bgMode !== "nowPlaying") return;
    let active = true;
    const updateArtwork = async () => {
      try {
        const artwork = await invoke<NowPlayingArtwork | null>("get_now_playing_artwork");
        if (!active) return;
        setNowPlaying(previous => previous?.title === artwork?.title && previous?.artist === artwork?.artist && previous?.artwork === artwork?.artwork ? previous : artwork);
      } catch {
        // No player (or a player without artwork) should quietly use the default background.
        if (active) setNowPlaying(null);
      }
    };
    void updateArtwork();
    const interval = window.setInterval(() => void updateArtwork(), 5_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [bgMode]);
  useEffect(() => {
    if (!activeProfile) return;
    if (profile !== activeProfile.id) setProfile(activeProfile.id);
    localStorage.setItem("unnamed-profiles", JSON.stringify(profiles));
    localStorage.setItem("unnamed-active-profile", activeProfile.id);
  }, [profiles, profile, activeProfile]);
  useEffect(() => {
    if (!activeProfile) return;
    if (dpiTimer.current) clearTimeout(dpiTimer.current);
    const changed = lastAppliedProfile.current !== null && lastAppliedProfile.current !== activeProfile.id;
    lastAppliedProfile.current = activeProfile.id;
    setDpi(activeProfile.dpi);
    setDpiStatus("Saved in this profile");
    let cancelled = false;
    if (canChangeDpi && changed) {
      void invoke("set_dpi", { dpi: activeProfile.dpi, vid: mouse?.vid ?? null, pid: mouse?.pid ?? null }).then(() => {
        if (cancelled) return;
        setDpiStatus(`Applied to your ${dpiDeviceName}`);
        if (changed) notify("Profile applied", `${activeProfile.name} has been applied.`);
      }).catch(reason => { if (!cancelled) { setDpiStatus("Could not apply"); setError(String(reason)); } });
    } else if (changed && !canChangeDpi) notify("Profile selected", `${activeProfile.name} is now active. Hardware DPI is unavailable for this device.`);
    return () => { cancelled = true; };
    // Apply only on device/profile changes, not each slider movement or rename.
  }, [activeProfile?.id, canChangeDpi, mouse?.id]);

  useEffect(() => {
    if (!connected || isApex3Tkl) return;
    // GS Crush control is DPI-only. Sending an empty map guarantees that no
    // global input hook remains active when this mouse is selected.
    void invoke("apply_button_mappings", { mappings: isDexpGsCrush ? {} : buttons }).catch(reason => setError(String(reason)));
  }, [buttons, connected, isApex3Tkl, isDexpGsCrush]);
  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try { setDevices(await invoke<DetectedDevice[]>("detect_devices", { showHidden: showOtherDevices })); }
    catch (reason) { setDevices([]); setError(String(reason)); }
    finally { setLoading(false); }
  }, [showOtherDevices]);
  useEffect(() => {
    // Device enumeration now runs on a Rust worker; a short delay also lets the
    // shell become interactive before Windows refreshes its USB device list.
    const timer = window.setTimeout(() => void refresh(), 300);
    return () => window.clearTimeout(timer);
  }, [refresh]);
  const refreshBattery = useCallback(async () => {
    if (!isX1 || !connected) return;
    setBatteryLoading(true);
    setBatteryError(null);
    try {
      const status = await invoke<X1BatteryStatus>("get_x1_battery");
      const percentage = status.percentage;
      setBatteryCharging(status.charging);
      if (percentage === null || percentage < 0 || percentage > 100) {
        setBattery(null);
        setBatteryError("The receiver did not return a battery percentage.");
      } else {
        setBattery(percentage);
      }
    } catch (reason) {
      setBatteryError(String(reason).replace(/^Error:\s*/, ""));
    } finally {
      setBatteryLoading(false);
    }
  }, [connected, isX1, mouse?.id, mouse?.pid]);
  useEffect(() => {
    if (!isX1 || !connected) {
      setBattery(null);
      setBatteryCharging(false);
      setBatteryError(null);
      setBatteryLoading(false);
      return;
    }
    setBattery(null);
    const initialTimer = window.setTimeout(() => void refreshBattery(), 1_200);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshBattery();
    }, 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [connected, isX1, mouse?.id, mouse?.pid, refreshBattery]);
  useEffect(() => () => { if (dpiTimer.current) clearTimeout(dpiTimer.current); }, []);
  const applyDpi = (value: number) => {
    if (!canChangeDpi || value === dpi) return;
    let next = Math.min(dpiMaximum, Math.max(dpiMinimum, Math.round(value / 50) * 50));
    if (isX11SE && next > 10_000) next = Math.round(next / 100) * 100;
    setDpi(next);
    setDpiStatus("Applying…");
    setProfiles(items => items.map(item => item.id === activeProfile?.id ? { ...item, dpi: next } : item));
    setError(null);
    if (dpiTimer.current) clearTimeout(dpiTimer.current);
    dpiTimer.current = setTimeout(async () => {
      try { await invoke("set_dpi", { dpi: next, vid: mouse?.vid ?? null, pid: mouse?.pid ?? null }); setDpiStatus(`Applied to your ${dpiDeviceName}`); notify("DPI changed", `Your mouse is now set to ${next.toLocaleString()} DPI.`); }
      catch (reason) { setDpiStatus("Could not apply"); setError(String(reason)); }
    }, 420);
  };
  const applyLighting = async () => {
    if (!isApex3Tkl || lightingBusy) return;
    setLightingBusy(true); setError(null); setLightingStatus("Applying to keyboard…");
    try {
      if (lightingMode === "rainbow") await invoke("set_apex_rainbow", { brightness: lightingBrightness });
      else await invoke("set_apex_rgb", { colors: zoneColors.map(rgbFromHex), brightness: lightingBrightness });
      setLightingStatus("Applied to your Apex 3 TKL");
      notify("Lighting applied", lightingMode === "rainbow" ? "Rainbow wave is now active." : "Your eight-zone palette is now active.");
    } catch (reason) {
      setLightingStatus("Could not apply"); setError(String(reason));
    } finally { setLightingBusy(false); }
  };
  const changeStartWithWindows = async (enabled: boolean) => {
    const previous = startWithWindows;
    setStartWithWindows(enabled);
    setError(null);
    try { await invoke("set_start_with_windows", { enabled }); }
    catch (reason) { setStartWithWindows(previous); setError(String(reason)); }
  };
  const deviceArtwork = (device: DetectedDevice) => device.deviceKind === "keyboard"
    ? "/assets/steelseries/apex-3-tkl-white-cutout.png"
    : /Attack Shark X11SE/i.test(device.name) ? "/assets/attack-shark/x11se-top.svg"
    : device.name.includes("Pulsefire Haste 2 Wireless") ? "/assets/hyperx/pulsefire-haste-2-wireless-top.png"
    : device.name.includes("SmartBuy RUSH Avatar") ? "/assets/smartbuy/rush-avatar-sbm-724g-w-top.png"
    : /G30[45]/i.test(device.name) ? "/assets/logitech/g305-top.png"
    : device.name.includes("Model O Wired") ? "/assets/glorious/model-o-wired-top.png"
    : device.name.includes("DeathAdder Essential") ? "/assets/razer/deathadder-essential-top-v2.png"
    : device.name.includes("DEXP GS Crush") ? "/assets/dexp/gs-crush-black-top.png"
    : "/assets/x1/attack-shark-x1-top.png";
  const selectDevice = (device: DetectedDevice) => {
    setSelectedDeviceId(device.id);
    setError(null);
  };
  const updateButton = (button: string, patch: Partial<ButtonBinding>) => setProfiles(items => items.map(item => item.id === activeProfile?.id ? { ...item, buttons: { ...item.buttons, [button]: { ...item.buttons[button], ...patch } } } : item));
  const testButtonAction = async (binding: ButtonBinding) => { setError(null); try { await invoke("test_button_action", { action: binding.action, target: binding.target || null }); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } };
  const recordMouseInput = (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const input = ({ 0: "Button 1", 1: "Button 3", 2: "Button 2", 3: "Button 4", 4: "Button 5" } as Record<number, string>)[event.button];
    if (!input) return;
    setTestedInputs(inputs => [input, ...inputs.filter(item => item !== input)].slice(0, 6));
    setTesterStatus(`${input.replace("Button ", "M")} · ${input} detected`);
  };
  const recordScrollInput = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const input = event.deltaY < 0 ? "Wheel up" : "Wheel down";
    setTestedInputs(inputs => [input, ...inputs.filter(item => item !== input)].slice(0, 6));
    setTesterStatus(`${input} detected`);
  };
  const createProfile = () => { const name = newProfileName.trim(); if (!name) return setError("Give the new profile a name."); if (profiles.some(item => item.name.toLowerCase() === name.toLowerCase())) return setError("A profile with that name already exists."); const created = makeProfile(name, activeProfile); setProfiles(items => [...items, created]); setProfile(created.id); setNewProfileName(""); setError(null); };
  const renameProfile = () => {
    const name = renameText.trim();
    if (!renameTarget || !name) return;
    if (profiles.some(other => other.id !== renameTarget.id && other.name.toLowerCase() === name.toLowerCase())) return setError("A profile with that name already exists.");
    setProfiles(items => items.map(other => other.id === renameTarget.id ? { ...other, name } : other));
    setRenameTarget(null);
  };
  const deleteProfile = (item: Profile) => {
    if (profiles.length === 1) return setError("Keep at least one profile.");
    const remaining = profiles.filter(other => other.id !== item.id);
    setProfiles(remaining);
    if (profile === item.id) setProfile(remaining[0].id);
    setDeleteTarget(null);
  };
  const inspectDpiHardware = async () => {
    setError(null); setDiagnosticsLoading(true);
    try { setDpiDiagnostics(JSON.stringify(await invoke("inspect_dpi_hardware"), null, 2)); }
    catch (reason) { setError(String(reason)); }
    finally { setDiagnosticsLoading(false); }
  };
  const exportProfiles = () => {
    const data = JSON.stringify({ version: 1, profiles, activeProfile: activeProfile?.name || "Default" }, null, 2);
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    anchor.download = "unnamed-profiles.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(anchor.href), 0);
  };
  const importProfiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      const backup = JSON.parse(await file.text()) as { profiles?: Profile[]; activeProfile?: string };
      if (!Array.isArray(backup.profiles) || !backup.profiles.length) throw new Error("That file has no usable profiles.");
      const restored = backup.profiles.map(item => {
        if (!item || typeof item.name !== "string" || !item.name.trim() || !Number.isFinite(item.dpi) || item.dpi < 50 || item.dpi > 40000) throw new Error("This backup contains an invalid profile. Your existing profiles were not changed.");
        const bindings = cloneButtons(item.buttons);
        for (const binding of Object.values(bindings)) {
          if (!["Default", "Keybind", "Open File Explorer", "Open Task Manager", "Open Windows Settings", "Open Email", "Back", "Forward", "DPI Up", "DPI Down", "Custom program", "Disabled"].includes(binding.action) || (binding.target !== undefined && typeof binding.target !== "string")) throw new Error("This backup contains an invalid button assignment.");
        }
        return { ...makeProfile(item.name.trim().slice(0,40)), dpi: Math.round(item.dpi / 50) * 50, polling: typeof item.polling === "string" ? item.polling : "1000 Hz", buttons: bindings };
      });
      setProfiles(restored);
      setProfile(restored.find(item => item.name === backup.activeProfile)?.id || restored[0].id);
      setError(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not import that profile backup."); }
    finally { event.target.value = ""; }
  };
  const importBackground = async (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) return setError("Use PNG, JPG/JPEG, WebP, or GIF."); if (file.size > 40 * 1024 * 1024) return setError("Background images must be 40 MB or smaller."); setError(null); try { setBgImage(await prepareBackground(file)); setBgMode("image"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not prepare that image."); } finally { event.target.value = ""; } };
  const resetAppearance = () => { setBgMode("default"); setBgImage(""); setBgFocus("center"); setBgOpacity(100); setBgBlur(0); setBgSaturation(100); setGlassMode("regular"); setGlassOpacity(72); setGlassBlur(26); setGlassTint("#0C1418"); setGlassBorder(28); setGlassRadius(22); setUiScale(100); setTextScale(100); setAccentColor("#8DFFC1"); setLayoutDensity("comfortable"); setMotionEnabled(true); };

  const background: React.CSSProperties = bgMode === "solid" ? { background: bgColor } : bgMode === "gradient" ? { background: `linear-gradient(135deg, ${gradA}, ${gradB})` } : bgMode === "image" && bgImage ? { backgroundImage: `url(${bgImage})`, backgroundSize: fit === "stretch" ? "100% 100%" : fit, backgroundPosition: bgFocus, backgroundRepeat: "no-repeat" } : bgMode === "nowPlaying" && nowPlaying?.artwork ? { backgroundImage: `url(${nowPlaying.artwork})`, backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat" } : { background: "radial-gradient(circle at 16% 8%, rgba(45, 255, 170, .10), transparent 24%), radial-gradient(circle at 86% 18%, rgba(83, 128, 255, .10), transparent 31%), linear-gradient(150deg, #071014 0%, #0a0f13 48%, #06090c 100%)" };

  const glassStyle = { "--glass-alpha": String(glassOpacity / 100), "--glass-blur": `${glassBlur}px`, "--glass-tint": glassTint, "--glass-border": String(glassBorder / 100), "--glass-radius": `${glassRadius}px`, "--text-scale": String(textScale / 100), "--cozy-accent": accentColor } as React.CSSProperties;
  const changeTab = (next: Tab) => {
    if (next === tab) return;
    const page = document as Document & { startViewTransition?: (update: () => void) => unknown };
    if (!motionEnabled || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !page.startViewTransition) {
      setTab(next);
      return;
    }
    page.startViewTransition(() => setTab(next));
  };


  return <div className={"app-shell background-"+bgMode+" "+deviceClass+" glass-"+glassMode+" density-"+layoutDensity+" "+(motionEnabled ? "motion-on" : "motion-off")} style={glassStyle}>
    <div className="background-layer" style={{ ...background, opacity: bgMode === "default" ? 1 : bgOpacity / 100, filter: "blur("+bgBlur+"px) saturate("+bgSaturation+"%)" }} />
    <div className="background-shade" />
    <div className="notification-stack" aria-live="polite">{activeNotification && <article className={"app-notification "+(notificationLeaving ? "leaving" : "")} key={activeNotification.id}><span className="notification-icon"><Check size={18}/></span><div><strong>{activeNotification.title}</strong><p>{activeNotification.detail}</p></div></article>}</div>
    <div className="ui-scale-layer" style={{ "--ui-scale": uiScale / 100 } as React.CSSProperties}>
      <aside className="sidebar">
        <button className="brand" title="Unnamed home" onClick={() => changeTab("overview")} aria-label="Unnamed home"><span className="brand-mark">{isApex3Tkl ? <Keyboard size={23}/> : <Mouse size={23}/>}</span><span><strong>unnamed<span className="brand-period">/</span></strong><small>DEVICE CONTROL</small></span></button>
        <nav className="nav-list" aria-label="Channels">{visibleSidebarGroups.map(group => <div className="nav-group" key={group.label}><span className="nav-caption">{group.label}</span>{group.ids.map(id => { const item = tabs.find(candidate => candidate.id === id)!; const Icon = item.icon; return <button title={item.label} className={"nav-item "+(tab === id ? "active" : "")} key={id} aria-current={tab === id ? "page" : undefined} onClick={() => changeTab(id)}><Icon size={19}/><span>{item.label}</span>{tab === id && <span className="active-mark"/>}</button>; })}</div>)}</nav>
        <div className="sidebar-note"><span>QUICK STATUS</span><strong>{connected ? "Ready to configure" : "Connect a device to begin"}</strong><small>{isApex3Tkl ? "Eight-zone RGB control" : isDexpGsCrush ? "Direct hardware DPI control" : `${activeProfile?.name || "Default"} profile · changes save automatically`}</small></div>
        <div className="sidebar-bottom">
          <button className="current-device" onClick={() => changeTab("overview")} aria-label="Show current device">{connected ? <img src={deviceImage} alt=""/> : <Mouse size={30}/>}<span><small><i className={"device-dot "+(connected ? "online" : "")}/>{connected ? "CONNECTED" : "NO DEVICE"}</small><strong>{mouse?.name || "Connect a device"}</strong><em>{connected ? connectionLabel : "USB or wireless receiver"}</em></span></button>
          <button title="Appearance" className={"nav-item settings-nav "+(tab === "settings" ? "active" : "")} onClick={() => changeTab("settings")} aria-current={tab === "settings" ? "page" : undefined}><Settings size={19}/><span>Appearance</span><ChevronRight size={14}/></button>
          <div className="sidebar-footer"><span>Made for your everyday.</span><span>v0.5.8</span></div>
        </div>
      </aside>
      <main className="content" id="main-content">
        <header className="topbar"><div><span className="eyebrow">{tab === "overview" ? "DEVICE COMMAND CENTER" : "CONTROL MODULE"}</span><h1>{tab === "overview" ? (isApex3Tkl ? "Light up your setup." : "Dial in your setup.") : currentTab.label}</h1><p>{tab === "overview" ? `${greeting}${userName.trim() ? `, ${userName.trim()}` : ""}. ${isApex3Tkl ? "Your keyboard and lighting controls are ready." : isDexpGsCrush ? "Your GS Crush DPI control is ready." : "Your hardware, profiles and shortcuts are ready."}` : currentTab.description}</p></div>{!isApex3Tkl && !isDexpGsCrush && <label className="active-profile"><Gamepad2 size={17}/><span><small>ACTIVE PROFILE</small><select aria-label="Active profile" value={activeProfile?.id || ""} onChange={e => setProfile(e.target.value)}>{profiles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></span></label>}</header>
        {error && <div className="error-banner" role="alert"><CircleHelp size={18}/><p>{error}</p><button aria-label="Dismiss error" onClick={() => setError(null)}><X size={16}/></button></div>}
        <div className="channel-content" key={tab}>
        {tab === "headset" && <HeadsetWorkspace />}
        {tab === "overview" && <>
          <section className="device-hero panel">
            <div className="device-hero-copy"><span className="status-pill"><i className={"device-dot "+(connected ? "online" : "")}/>{loading ? "Looking for your device" : connected ? "Connected and ready" : "Waiting for a device"}</span><span className="hero-eyebrow">{isApex3Tkl ? "YOUR KEYBOARD" : "YOUR DAILY DRIVER"}</span><h2>{mouse?.name || "A good setup starts here."}</h2><p>{connected ? connectionLabel : "Connect your device with its USB cable or receiver, then scan to get started."}</p>
              {isX1 && <div className={"live-battery "+(batteryCharging ? "charging" : "")} aria-live="polite"><span className="live-battery-icon">{batteryCharging ? <BatteryCharging size={21}/> : <Battery size={21}/>}<i style={{ width: `${battery ?? 0}%` }}/></span><span className="live-battery-copy"><small>{batteryCharging ? "CHARGING" : "LIVE BATTERY"}</small><strong>{battery !== null ? `${battery}%` : batteryCharging ? "Charging" : batteryLoading ? "Reading…" : "Unavailable"}</strong><em>{batteryCharging ? "USB-C connected · charging your mouse" : battery !== null ? "Reported directly by your mouse" : batteryError || "Waiting for the receiver"}</em></span><button className="icon-button" aria-label="Refresh battery reading" title="Refresh battery reading" onClick={() => void refreshBattery()} disabled={batteryLoading}><RefreshCw size={16} className={batteryLoading ? "spin" : ""}/></button></div>}
              <div className="hero-actions"><button className="primary-button" onClick={() => changeTab(connected ? (isApex3Tkl ? "lighting" : isDexpGsCrush || isX11SE ? "performance" : "buttons") : "help")}>{connected ? (isApex3Tkl ? "Customise RGB" : isDexpGsCrush || isX11SE ? "View DPI stages" : "Make it yours") : "Connection help"}<ArrowRight size={16}/></button><button className="secondary-button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""}/>{loading ? "Scanning…" : "Scan devices"}</button></div>
              <div className="device-meta"><span>{isApex3Tkl ? "Native SteelSeries HID · 8-zone RGB" : isX11SE ? "PixArt PAW3311 · 800–22,000 DPI · tri-mode" : isHyperXHaste2 ? "HyperX 26K sensor · 61 g · tri-mode wireless" : isDexpGsCrush ? "PixArt PAW3311 · 50–22,000 DPI · tri-mode" : isCobra ? "Native Razer HID · 100–8,500 DPI" : isDeathAdder ? "Native Razer HID · 100–6,400 DPI" : canChangeDpi ? "Native DPI control" : connected ? "Detection & side-button shortcuts" : "No device selected"}</span>{mouse?.vid && <code>{mouse.vid} / {mouse.pid}</code>}</div>
            </div>
            <div className="hero-visual"><div className="mouse-orbit"/>{connected ? <img src={deviceImage} alt={(mouse?.name || "Device")+", top view"}/> : <Mouse className="empty-mouse" strokeWidth={.7}/>}<span>{isApex3Tkl ? "APEX LIGHTING ONLINE" : isX11SE ? "ATTACK SHARK X11SE ONLINE" : isHyperXHaste2 ? "HASTE 2 WIRELESS ONLINE" : isSmartBuyAvatar ? "RUSH AVATAR ONLINE" : isDexpGsCrush ? "GS CRUSH ONLINE" : isCobra ? "COBRA ONLINE" : isDeathAdder ? "DEATHADDER ONLINE" : connected ? "READY WHEN YOU ARE" : "YOUR NEXT SETUP"}</span></div>
          </section>
          {devices.length > 1 && <section className="connected-devices"><div className="section-heading"><h2>Connected devices</h2><span>Choose one to open its controls.</span></div><div className="device-deck">{devices.map(device => <button className={"device-card "+(device.id === mouse?.id ? "selected" : "")} key={device.id} onClick={() => selectDevice(device)} aria-pressed={device.id === mouse?.id}><span className="device-card-art"><img src={deviceArtwork(device)} alt=""/></span><span className="device-card-copy"><small><i className="device-dot online"/>{device.deviceKind === "keyboard" ? "KEYBOARD" : "MOUSE"}</small><strong>{device.name}</strong><em>{device.connection}</em></span><span className="device-card-action">{device.id === mouse?.id ? "Active" : "Open"}<ArrowRight size={15}/></span></button>)}</div></section>}
          <div className="section-heading"><h2>The essentials</h2><span>Less friction. More control.</span></div>
          {isApex3Tkl ? <div className="overview-grid apex-overview-grid">
            <section className="panel quick-lighting"><div className="card-heading"><span className="icon-tile"><Lightbulb size={20}/></span><div><h3>Your lighting</h3><p>Eight zones, one seamless palette.</p></div><button className="icon-button" aria-label="Open RGB lighting" onClick={() => changeTab("lighting")}><ArrowRight size={18}/></button></div><div className="zone-strip" aria-label="Current eight-zone palette">{zoneColors.map((color, index) => <span key={index} style={{ background: color }}/>)}</div><div className="lighting-summary"><span>{lightingMode === "rainbow" ? "Rainbow wave" : "Static palette"}</span><span>{Math.round(lightingBrightness / 16 * 100)}% brightness</span></div><button className="primary-button" onClick={() => changeTab("lighting")}><Sparkles size={16}/>Customise lighting</button></section>
            <section className="panel overview-profile keyboard-card"><span className="icon-tile"><Keyboard size={20}/></span><span className="eyebrow">APEX 3 TKL WHITE</span><h3>Built for colour.</h3><p>Choose a complete rainbow wave or tune each of the keyboard's eight lighting zones independently.</p><div className="profile-tags"><span>8 RGB zones</span><span>Wired USB</span></div><button className="text-button" onClick={() => changeTab("lighting")}>Open RGB studio <ArrowRight size={16}/></button></section>
          </div> : <div className="overview-grid">
            <section className="panel quick-dpi"><div className="card-heading"><span className="icon-tile"><Gauge size={20}/></span><div><h3>Find your pace</h3><p>Sensitivity, made simple.</p></div><button className="icon-button" aria-label="Open DPI settings" onClick={() => changeTab("performance")}><ArrowRight size={18}/></button></div>
              <fieldset disabled={!canChangeDpi} className="dpi-field"><DpiInput value={dpi} onApply={applyDpi} minimum={dpiMinimum} maximum={dpiMaximum}/><input aria-label="Quick DPI" type="range" min={dpiMinimum} max={dpiMaximum} step="50" value={dpi} onChange={e => applyDpi(Number(e.target.value))}/><div className="range-ends"><span>Slower movement</span><span>Faster movement</span></div><div className="dpi-preset-row">{dpiPresets.slice(0,4).map(value => <button className={dpi === value ? "selected" : ""} aria-pressed={dpi === value} key={value} onClick={() => applyDpi(value)}>{value.toLocaleString()}</button>)}</div></fieldset>
              <p className="footnote">{canChangeDpi ? dpiStatus : connected ? "Hardware DPI control is available for the GS Crush, X1, DeathAdder Essential, and Razer Cobra." : "Connect a supported mouse to adjust hardware DPI."}</p>
            </section>
            {!isDexpGsCrush && <section className="panel overview-profile"><span className="icon-tile"><Gamepad2 size={20}/></span><span className="eyebrow">PICK UP WHERE YOU LEFT OFF</span><h3>{activeProfile?.name || "Default"}</h3><p>Your DPI and shortcuts, kept together. Create a different setup for work, play, or anything in between.</p><div className="profile-tags"><span>{dpi.toLocaleString()} DPI saved</span><span>{Object.values(buttons).filter(b => !["Default","Back","Forward"].includes(b.action)).length} custom actions</span></div><button className="text-button" onClick={() => changeTab("profiles")}>Manage profiles <ArrowRight size={16}/></button></section>}
          </div>}
          <div className="overview-links">{!isApex3Tkl && !isDexpGsCrush && <button onClick={() => changeTab("tester")}><SlidersHorizontal size={22}/><span><strong>Check your clicks</strong><small>Buttons and scroll, in one simple test.</small></span><ArrowRight size={18}/></button>}<button onClick={() => changeTab("settings")}><Palette size={22}/><span><strong>Set the mood</strong><small>Your colours, your glass, your background.</small></span><ArrowRight size={18}/></button></div>
        </>}
        {tab === "lighting" && <>
          <section className="panel lighting-studio"><div className="lighting-header"><div><span className="eyebrow">PRISMSYNC LIGHTING</span><h2>Shape the glow.</h2><p>Set a colour for each physical lighting zone, or let the whole board flow with a rainbow wave.</p></div><div className="lighting-mode-switch" role="group" aria-label="Lighting effect"><button className={lightingMode === "static" ? "selected" : ""} onClick={() => setLightingMode("static")}><Lightbulb size={16}/>Static</button><button className={lightingMode === "rainbow" ? "selected" : ""} onClick={() => setLightingMode("rainbow")}><Sparkles size={16}/>Rainbow</button></div></div>
            <div className="keyboard-preview"><img src="/assets/steelseries/apex-3-tkl-white-cutout.png" alt="SteelSeries Apex 3 TKL White"/><div className="keyboard-glow">{zoneColors.map((color, index) => <span key={index} style={{ background: color, boxShadow: `0 0 34px ${color}` }}/>)}</div></div>
            {lightingMode === "static" && <div className="zone-editor"><div className="zone-editor-heading"><div><span className="field-caption">EIGHT-ZONE PALETTE</span><h3>Colour from left to right.</h3></div><button className="secondary-button" onClick={() => setZoneColors(defaultZoneColors)}>Reset rainbow palette</button></div><div className="zone-controls">{zoneColors.map((color, index) => <div className="zone-control" key={index} style={{ "--zone-color": color } as React.CSSProperties}><span className="zone-number">{index + 1}</span><HexColor label={`Zone ${index + 1}`} value={color} onChange={value => setZoneColors(colors => colors.map((item, itemIndex) => itemIndex === index ? value : item))}/></div>)}</div></div>}
            {lightingMode === "rainbow" && <div className="rainbow-callout"><Sparkles size={28}/><div><h3>Rainbow wave</h3><p>The keyboard animates its built-in spectrum across all eight zones.</p></div></div>}
            <div className="lighting-footer"><label>Brightness <b>{Math.round(lightingBrightness / 16 * 100)}%</b><input type="range" min="0" max="16" value={lightingBrightness} onChange={event => setLightingBrightness(Number(event.target.value))}/></label><div><span className="save-status"><Check size={15}/>{lightingStatus}</span><button className="primary-button" disabled={lightingBusy || !isApex3Tkl} onClick={() => void applyLighting()}>{lightingBusy ? <RefreshCw size={16} className="spin"/> : <Lightbulb size={16}/>}Apply to keyboard</button></div></div>
          </section>
          <div className="inline-note apex-note"><ShieldCheck size={17}/><p>Lighting commands are sent directly to the Apex 3 TKL. If SteelSeries GG has exclusive access to the keyboard, close it and apply again.</p></div>
        </>}
        {tab === "buttons" && <>
          <section className="panel button-workspace">
            <div className="mouse-button-map"><div className="card-heading"><div><span className="eyebrow">POINT & PERSONALISE</span><h2>{mouse?.name || "Button layout"}</h2></div><span className="subtle-badge">{sideButtonView ? "Side view" : "Top view"}</span></div>
              <div className={"mouse-map-canvas "+(isX11SE ? "x11se-map" : isHyperXHaste2 ? "hyperx-map" : isSmartBuyAvatar ? "smartbuy-map" : isG305 ? "g305-map" : isModelO ? "model-o-map" : isDeathAdder || isCobra ? "deathadder-map" : isDexpGsCrush ? "dexp-map x1-map" : "x1-map")+(sideButtonView ? " side-view-map" : "")}>{isX1 ? <MouseArtwork key={sideButtonView ? "side" : "top"} side={sideButtonView} selected={selectedButton} onSelect={setSelectedButton}/> : <><img className="button-map-image" key={buttonMapImage} src={buttonMapImage} alt={sideButtonView ? "Mouse side view" : "Mouse top view"}/>{mouseHotspots.filter(zone => deviceButtons.includes(zone.button) && (!sideButtonView || ["Button 4","Button 5"].includes(zone.button))).map(zone => <button className={zone.className+" "+(selectedButton === zone.button ? "selected" : "")} key={zone.button} onClick={() => setSelectedButton(zone.button)} aria-pressed={selectedButton === zone.button} aria-label={"Select "+zone.label}/>)}</>}</div>
              <p className="map-instruction">Select a button on the mouse or in the list below.</p><div className="button-selector">{deviceButtons.map(button => <button className={selectedButton === button ? "selected" : ""} onClick={() => setSelectedButton(button)} aria-pressed={selectedButton === button} key={button}><b>{button.replace("Button ","M")}</b><span>{buttonLabel(button)}</span></button>)}</div>
            </div>
            {(() => { const binding = buttons[selectedButton] || { action: "Default" as ButtonAction }; return <div className="button-editor"><span className="eyebrow">BUTTON ASSIGNMENT</span><h2>{buttonLabel(selectedButton)}</h2><p className="editor-intro">{canRemap ? "A small shortcut. A little time back." : "This button keeps its native mouse action."}</p>
              {!canRemap ? <div className="support-note"><ShieldCheck size={24}/><h3>Native control</h3><p>Remapping this physical button isn't supported yet. Your existing mouse action is left untouched.</p><button className="secondary-button" onClick={() => setSelectedButton("Button 4")}>Customise a side button <ArrowRight size={15}/></button></div> : <><fieldset disabled={!connected}><label className="form-field">Action<select value={["Back","Forward","DPI Up","DPI Down"].includes(binding.action) ? "Default" : binding.action} onChange={e => updateButton(selectedButton, { action: e.target.value as ButtonAction, target: ["Keybind","Custom program"].includes(e.target.value) ? binding.target || "" : undefined })}>{actions.map(action => <option key={action}>{action}</option>)}</select></label>
                {binding.action === "Keybind" && <div className="editor-section"><label className="form-field">Press a key combination<KeybindInput value={binding.target || ""} onChange={target => updateButton(selectedButton, { target })}/></label><div className="keybind-presets">{keybindPresets.map(key => <button key={key} onClick={() => updateButton(selectedButton, { target: key })} className={binding.target === key ? "selected" : ""}>{key}</button>)}</div></div>}
                {binding.action === "Custom program" && <label className="form-field">Program path<input value={binding.target || ""} placeholder="e.g. notepad.exe" onChange={e => updateButton(selectedButton, { target: e.target.value })}/></label>}
                <div className="editor-section"><span className="field-caption">QUICK PICKS</span><div className="quick-actions"><button onClick={() => updateButton(selectedButton,{action:"Keybind",target:"F"})}><Keyboard size={16}/> Press F</button><button onClick={() => updateButton(selectedButton,{action:"Open File Explorer"})}>File Explorer</button><button onClick={() => updateButton(selectedButton,{action:"Open Task Manager"})}>Task Manager</button><button onClick={() => updateButton(selectedButton,{action:"Open Email"})}>Open email</button></div></div>
                {["Open File Explorer","Open Task Manager","Open Windows Settings","Open Email","Custom program"].includes(binding.action) && <button className="secondary-button" onClick={() => void testButtonAction(binding)}><Play size={14}/> Try this action</button>}
              </fieldset><div className="inline-note"><ShieldCheck size={17}/><p>{connected ? "Saved automatically. Side-button shortcuts run while Unnamed is open and may affect other connected mice." : "Connect a mouse to enable side-button shortcuts."}</p></div></>}
            </div>; })()}
          </section>
          <button className="utility-link" onClick={() => changeTab("tester")}><SlidersHorizontal size={17}/><span>Want to check an input? Open Mouse tester.</span><ArrowRight size={16}/></button>
        </>}
        {tab === "performance" && <>
          <section className="panel sensitivity-panel"><div className="card-heading"><span className="icon-tile"><Gauge size={21}/></span><div><h2>Your sensitivity</h2><p>{canChangeDpi ? `Applied directly to your ${dpiDeviceName}.` : isX11SE ? "The X11SE has six built-in DPI stages, changed with its physical DPI button." : isSmartBuyAvatar ? "Use the red button on the mouse to change its hardware DPI." : "Connect a supported mouse for hardware adjustment."}</p></div><span className="subtle-badge">{canChangeDpi ? "Hardware control" : isX11SE || isSmartBuyAvatar ? "Physical control" : "Unavailable"}</span></div>
            {isSmartBuyAvatar ? <div className="smartbuy-dpi-guide"><span className="field-caption">BUILT-IN DPI CYCLE</span><div className="dpi-preset-row full">{[1200,1600,2400,3200].map(value => <button disabled key={value}>{value.toLocaleString()}<small>DPI</small></button>)}</div><p>Press the red DPI button to move to the next preset. The mouse handles this switch internally, so Windows cannot read which preset is currently active.</p></div> : <fieldset disabled={!canChangeDpi} className="dpi-field performance-field"><div className="dpi-value-row"><div><span className="field-caption">{isX11SE ? "X11SE DPI" : isDexpGsCrush ? "MOUSE DPI" : "PROFILE DPI"}</span><DpiInput value={dpi} onApply={applyDpi} minimum={dpiMinimum} maximum={dpiMaximum}/></div><p>Higher DPI moves the pointer farther for the same hand movement. Lower DPI gives you more room for small adjustments.{isX11SE ? " X11SE values use 50-DPI steps up to 10,000 and 100-DPI steps above that." : ""}</p></div><div className="sensitivity-track"><input aria-label="Mouse DPI" type="range" min={dpiMinimum} max={dpiMaximum} step="50" value={dpi} onChange={e => applyDpi(Number(e.target.value))}/><div className="range-ends"><span>{dpiMinimum} DPI <small>More hand movement</small></span><span>{dpiMaximum.toLocaleString()} DPI <small>Less hand movement</small></span></div></div><span className="field-caption">START WITH A PRESET</span><div className="dpi-preset-row full">{(isX11SE ? [800,1600,2400,3200,5000,22000] : dpiPresets).filter(value => value >= dpiMinimum && value <= dpiMaximum).map(value => <button className={dpi === value ? "selected" : ""} key={value} aria-pressed={dpi === value} onClick={() => applyDpi(value)}>{value.toLocaleString()}<small>DPI</small></button>)}</div></fieldset>}
            <div className="save-status"><Check size={15}/>{canChangeDpi ? dpiStatus : isSmartBuyAvatar ? "Four hardware presets are available from the mouse's DPI button." : connected ? "This mouse is detected, but hardware DPI control is not available for it." : "Connect a supported mouse to change DPI."}</div>
          </section>
          <div className="insight-grid"><article className="panel"><span className="eyebrow">SMALL CHANGES HELP</span><h3>Start somewhere familiar.</h3><p>Try 800 or 1,600 DPI, then make small adjustments. The best value is the one that feels comfortable for your hand and desk space.</p></article><article className="panel"><span className="eyebrow">A NOTE ON SENSITIVITY</span><h3>Your game has a say, too.</h3><p>DPI works alongside your Windows and in-game sensitivity. Keep those settings steady while finding your preferred DPI.</p></article></div>
        </>}
        {tab === "profiles" && <>
          <section className="panel"><div className="card-heading"><div><h2>Your saved setups</h2><p>DPI and button assignments, saved on this PC.</p></div><span className="subtle-badge">{profiles.length} {profiles.length === 1 ? "profile" : "profiles"}</span></div><div className="profile-create"><input aria-label="New profile name" maxLength={40} value={newProfileName} placeholder="Name a new profile…" onChange={e => setNewProfileName(e.target.value)} onKeyDown={e => e.key === "Enter" && createProfile()}/><button className="primary-button" onClick={createProfile} disabled={!newProfileName.trim()}><Plus size={16}/>Create profile</button></div>
            <div className="profile-grid">{profiles.map(item => <article className={"profile-card "+(activeProfile?.id === item.id ? "selected" : "")} key={item.id} onClick={() => { if (activeProfile?.id !== item.id) setProfile(item.id); }} role="button" tabIndex={0} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setProfile(item.id); } }}><div className="profile-card-top"><Gamepad2 size={23}/>{activeProfile?.id === item.id && <span className="subtle-badge"><Check size={12}/>Active</span>}</div><h3>{item.name}</h3><p>{item.dpi.toLocaleString()} DPI <span>·</span> {Object.values(item.buttons).filter(b => !["Default","Back","Forward"].includes(b.action)).length} custom actions</p><div className="profile-card-actions"><span className="profile-use-label">{activeProfile?.id === item.id ? "In use" : "Click to apply"}</span><button className="text-button" onClick={event => { event.stopPropagation(); setRenameTarget(item); setRenameText(item.name); }}>Rename</button></div></article>)}</div>
          </section>
          <section className="panel profile-utilities"><details><summary><span><ArrowDownToLine size={19}/>Backup & restore<small>Take your profiles with you.</small></span><ChevronRight size={17}/></summary><div className="details-body"><p>Export a backup before moving PCs. Importing replaces your current profiles.</p><div className="tool-actions"><button className="secondary-button" onClick={exportProfiles}><ArrowDownToLine size={15}/>Export profiles</button><button className="secondary-button" onClick={() => profileImportRef.current?.click()}><Upload size={15}/>Import backup</button><input ref={profileImportRef} className="file-input" type="file" accept="application/json" onChange={importProfiles}/></div></div></details>
          </section>
        </>}
        {tab === "tester" && <section className="panel tester-panel"><div className="card-heading"><div><span className="eyebrow">INPUT CHECK</span><h2>{testerStatus}</h2></div><button className="secondary-button" onClick={() => { setTestedInputs([]); setTesterStatus("Waiting for an input"); }}><RefreshCw size={15}/>Reset test</button></div><div className="mouse-tester-pad" tabIndex={0} aria-label="Mouse input test area" onMouseDown={recordMouseInput} onWheel={recordScrollInput} onAuxClick={e => e.preventDefault()} onContextMenu={event => event.preventDefault()}><Mouse size={46} strokeWidth={1}/><h3>Click. Scroll. Check.</h3><p>Move your cursor into this area and try each button.</p><div className="mouse-tester-inputs">{["Button 1","Button 2","Button 3","Button 4","Button 5","Wheel up","Wheel down"].map(input => <div className={testedInputs.includes(input) ? "detected" : ""} key={input}><b>{input.replace("Button ","M")}</b><span>{testedInputs.includes(input) ? <><Check size={12}/>Detected</> : "Waiting"}</span></div>)}</div></div><div className="inline-note"><ShieldCheck size={17}/><p>This checks inputs received by this window. Existing shortcuts can intercept side buttons; set them to Default when testing.</p></div></section>}
        {tab === "help" && <>
          <section className="panel help-panel"><div className="card-heading"><div><h2>A few helpful answers</h2><p>The essentials, without the manual.</p></div><CircleHelp size={23}/></div>
          <div className="help-sections">
            <div className="help-section"><h3>Getting started</h3>
              {[["My device isn't showing up", "Connect its USB cable or 2.4 GHz receiver, then scan from Overview. The Apex 3 TKL White is recognised through its wired SteelSeries USB interface."], ["How do I change DPI or RGB?", "Mouse sensitivity lives in DPI & sensitivity. When an Apex 3 TKL is detected, the app switches to RGB lighting with eight zone colours, brightness, and rainbow controls."]].map(([title,body]) => <details className="help-answer" key={title}><summary>{title}<Plus size={17}/></summary><p>{body}</p></details>)}
            </div>
            <div className="help-section"><h3>Customising</h3>
              {[["What can Unnamed control?", "DEXP GS Crush, Attack Shark X1, and Razer DeathAdder Essential DPI are supported, along with SteelSeries Apex 3 TKL eight-zone RGB. Logitech G305/G304, Glorious Model O Wired, and SmartBuy RUSH Avatar have detection and matching layouts. The SmartBuy uses its physical DPI button for 1200, 1600, 2400, and 3200 DPI."], ["How do shortcuts work?", "Select M4 or M5 in Buttons, then choose an action. Default keeps the existing mouse action. Keyboard shortcuts go to the focused app."], ["Where are my profiles and backgrounds?", "They stay on this PC and survive app updates. Profiles → Backup & restore exports a portable copy. Appearance controls saved images or GIFs, colours, glass, and scale."]].map(([title,body]) => <details className="help-answer" key={title}><summary>{title}<Plus size={17}/></summary><p>{body}</p></details>)}
            </div>
          </div></section>
          <section className="panel"><details className="diagnostics-details"><summary><span><SlidersHorizontal size={19}/>Device diagnostics<small>Advanced, read-only device information.</small></span><ChevronRight size={17}/></summary><div className="details-body"><p>Collects HID descriptors and feature reports for troubleshooting. Interfaces without feature reports can return “Incorrect function”; this alone does not mean the mouse is disconnected.</p><button className="secondary-button" disabled={diagnosticsLoading} onClick={() => void inspectDpiHardware()}><RefreshCw size={15} className={diagnosticsLoading ? "spin" : ""}/>{diagnosticsLoading ? "Collecting…" : "Collect diagnostics"}</button>{dpiDiagnostics && <pre className="diagnostics-output">{dpiDiagnostics}</pre>}</div></details></section>
        </>}
        {tab === "settings" && <section className="panel page-panel background-settings glass-surface"><div className="card-heading"><div><h2>Appearance</h2><p>Your colours, your space. Everything saves automatically.</p></div></div>
          <div className="appearance-section identity-section"><h3>Make it yours</h3><p className="appearance-note">Your name is saved on this PC and appears in the welcome message.</p><label className="name-setting">Your name<input value={userName} maxLength={30} placeholder="e.g. Alex" onChange={event => setUserName(event.target.value)} /></label></div><div className="appearance-section interface-preferences"><h3>Interface</h3><p className="appearance-note">Choose the little details that make Unnamed feel like yours.</p><div className="interface-preference-grid"><HexColor label="Accent colour" value={accentColor} onChange={setAccentColor}/><label>Spacing<select value={layoutDensity} onChange={event => setLayoutDensity(event.target.value as "comfortable" | "compact")}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label><label className="toggle-row motion-toggle"><input type="checkbox" checked={motionEnabled} onChange={event => setMotionEnabled(event.target.checked)}/><span>Gentle motion</span></label></div></div><div className="appearance-section"><h3>Background</h3><div className="background-mode-grid">{([["default","Default"],["solid","Solid colour"],["gradient","Gradient"],["image","Image"],["nowPlaying","Now playing"]] as [BackgroundMode,string][]).map(([mode,label]) => <button className={`background-mode glass-control ${bgMode === mode ? "selected" : ""}`} key={mode} onClick={() => setBgMode(mode)} type="button">{mode === "nowPlaying" ? <Play size={17}/> : <Palette size={17}/>}<span>{label}</span></button>)}</div>
          {bgMode === "solid" && <div className="background-control"><HexColor label="Colour" value={bgColor} onChange={setBgColor}/></div>}
          {bgMode === "gradient" && <div className="gradient-controls background-control"><HexColor label="Start" value={gradA} onChange={setGradA}/><HexColor label="End" value={gradB} onChange={setGradB}/></div>}
          {bgMode === "image" && <><div className="import-box glass-control"><label className="import-button"><Upload size={15}/> Import image<input className="file-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={importBackground}/></label><span>PNG, JPG/JPEG, WebP or animated GIF · max 40 MB · stored at original quality</span></div><div className="image-controls"><label>Fit<select value={fit} onChange={e => setFit(e.target.value as ImageFit)}><option value="cover">Cover</option><option value="contain">Contain</option><option value="stretch">Stretch</option></select></label><label>Focus<select value={bgFocus} onChange={e => setBgFocus(e.target.value)}><option value="center">Centre</option><option value="top">Top</option><option value="bottom">Bottom</option><option value="left">Left</option><option value="right">Right</option></select></label><label>Background opacity <b>{bgOpacity}%</b><input type="range" min="20" max="100" value={bgOpacity} onChange={e => setBgOpacity(Number(e.target.value))}/></label><label>Background blur <b>{bgBlur}px</b><input type="range" min="0" max="24" value={bgBlur} onChange={e => setBgBlur(Number(e.target.value))}/></label><label>Image saturation <b>{bgSaturation}%</b><input type="range" min="0" max="160" value={bgSaturation} onChange={e => setBgSaturation(Number(e.target.value))}/></label></div></>}
          {bgMode === "nowPlaying" && <div className="now-playing-background glass-control"><Play size={18}/><div><strong>{nowPlaying?.title || "Start a song to preview it"}</strong><span>{nowPlaying?.artist || "Uses the album artwork from Windows media controls."}</span></div></div>}
          </div>
          <div className="appearance-section"><h3>Liquid Glass</h3><p className="appearance-note">The glass layer is separate from the background, so you can reveal more or less of your image without changing its scale.</p><div className="glass-presets"><button className={glassMode === "regular" ? "selected" : ""} onClick={() => setGlassMode("regular")} type="button">Regular</button><button className={glassMode === "clear" ? "selected" : ""} onClick={() => setGlassMode("clear")} type="button">Clear</button></div><div className="glass-controls-grid"><label>UI transparency <b>{100-glassOpacity}%</b><input type="range" min="18" max="82" value={glassOpacity} onChange={e => setGlassOpacity(Number(e.target.value))}/></label><label>Glass blur <b>{glassBlur}px</b><input type="range" min="4" max="40" value={glassBlur} onChange={e => setGlassBlur(Number(e.target.value))}/></label><label>Glass tint <HexColor label="" value={glassTint} onChange={setGlassTint}/></label><label>Border strength <b>{glassBorder}%</b><input type="range" min="10" max="80" value={glassBorder} onChange={e => setGlassBorder(Number(e.target.value))}/></label><label>Corner radius <b>{glassRadius}px</b><input type="range" min="8" max="28" value={glassRadius} onChange={e => setGlassRadius(Number(e.target.value))}/></label></div></div>
          <div className="appearance-section"><h3>Interface scale</h3><div className="scale-row"><span>Layout</span><input aria-label="Interface layout scale" type="range" min="75" max="125" step="5" value={uiScale} onChange={e => setUiScale(Number(e.target.value))}/><b>{uiScale}%</b></div><div className="scale-row text-scale-control"><span>Text</span><input aria-label="Interface text scale" type="range" min="85" max="125" step="5" value={textScale} onChange={e => setTextScale(Number(e.target.value))}/><b>{textScale}%</b></div></div>
          <button className="reset-background" onClick={resetAppearance} type="button">Reset appearance</button>
          <div className="appearance-section"><h3>Application</h3><label className="toggle-row"><span><strong>Start with Windows</strong><small>Launch quietly in the tray when you sign in.</small></span><input type="checkbox" checked={startWithWindows} onChange={e => void changeStartWithWindows(e.target.checked)}/></label><label className="toggle-row"><span><strong>Keep running in the tray</strong><small>Closing the window keeps shortcuts active. Right-click the tray icon to fully quit.</small></span><input type="checkbox" checked={minimizeToTray} onChange={e => setMinimizeToTray(e.target.checked)}/></label><label className="toggle-row"><span><strong>Show other connected mouse devices</strong><small>Include generic pointing devices in detection.</small></span><input checked={showOtherDevices} onChange={e => setShowOtherDevices(e.target.checked)} type="checkbox"/></label><p className="settings-saved-note">Appearance and profile changes save automatically on this PC.</p></div>
        </section>}
        </div>
      </main>
    </div>
    {renameTarget && <div className="modal-backdrop" onClick={() => setRenameTarget(null)}><form className="modal panel" role="dialog" aria-modal="true" aria-labelledby="rename-title" onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); renameProfile(); }} onKeyDown={e => e.key === "Escape" && setRenameTarget(null)}><h2 id="rename-title">Rename profile</h2><label className="form-field">Profile name<input autoFocus maxLength={40} value={renameText} onChange={e => setRenameText(e.target.value)}/></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setRenameTarget(null)}>Cancel</button><button className="primary-button" disabled={!renameText.trim()}>Save name</button></div></form></div>}
    {deleteTarget && <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}><section className="modal panel" role="dialog" aria-modal="true" aria-labelledby="delete-title" onClick={e => e.stopPropagation()} onKeyDown={e => e.key === "Escape" && setDeleteTarget(null)}><h2 id="delete-title">Delete {deleteTarget.name}?</h2><p>This removes its saved setup from this PC. Your other profiles will stay.</p><div className="modal-actions"><button autoFocus className="secondary-button" onClick={() => setDeleteTarget(null)}>Keep profile</button><button className="primary-button" onClick={() => deleteProfile(deleteTarget)}>Delete profile</button></div></section></div>}
  </div>;
}
