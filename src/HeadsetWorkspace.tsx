import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AudioLines, Battery, Bluetooth, Check, Headphones, Mic, Music2, RotateCcw, Save, SlidersHorizontal, Volume2, Waves } from "lucide-react";

type Preset = "Bass Cannon" | "Cloud Nine" | "Competitive" | "Custom";
type HeadsetStatus = { detected: boolean; name: string | null; outputAvailable: boolean; microphoneAvailable: boolean; mediaDeviceAvailable: boolean; batteryPercentage: number | null; charging: boolean | null; telemetryAgeSeconds: number | null; devices: Array<{ Status?: string; Class?: string; FriendlyName?: string; InstanceId?: string }> };
const bands = ["32 Hz", "63 Hz", "125 Hz", "250 Hz", "500 Hz", "1 kHz", "2 kHz", "4 kHz", "8 kHz", "16 kHz"];
const presets: Record<Exclude<Preset, "Custom">, number[]> = {
  "Bass Cannon": [7, 8, 6, 4, 2, 0, 1, 2, 2, 1],
  "Cloud Nine": [-2, 0, 1, 1, 0, 0, -1, -1, 0, 1],
  "Competitive": [-3, -2, -1, 0, 1, 2, 3, 4, 3, 2],
};
const initial = () => {
  try {
    const value = JSON.parse(localStorage.getItem("unnamed-stealth600x-eq") || "null");
    return Array.isArray(value) && value.length === 10 ? value.map((n: unknown) => Math.max(-9, Math.min(9, Number(n) || 0))) : presets["Cloud Nine"];
  } catch { return presets["Cloud Nine"]; }
};

function HeadsetArt() {
  return <svg viewBox="0 0 520 360" role="img" aria-label="Illustration of a black over-ear wireless gaming headset" className="stealth-art">
    <defs><linearGradient id="cup" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#454653"/><stop offset=".48" stopColor="#171821"/><stop offset="1" stopColor="#08090e"/></linearGradient><linearGradient id="band" x1="0" x2="1"><stop stopColor="#6d6b7b"/><stop offset=".5" stopColor="#171821"/><stop offset="1" stopColor="#555365"/></linearGradient></defs>
    <ellipse cx="260" cy="315" rx="172" ry="20" fill="#000" opacity=".32"/>
    <path d="M117 202 C103 80 159 32 260 32 C361 32 417 80 403 202" fill="none" stroke="url(#band)" strokeWidth="35" strokeLinecap="round"/>
    <path d="M139 183 C135 101 178 62 260 62 C342 62 385 101 381 183" fill="none" stroke="#777487" strokeOpacity=".3" strokeWidth="5"/>
    <path d="M111 165 L93 204 L93 264 Q93 292 120 292 L155 292 Q177 292 177 269 L177 191 Q177 168 155 168 Z" fill="url(#cup)" stroke="#777487" strokeOpacity=".55" strokeWidth="3"/>
    <path d="M409 165 L427 204 L427 264 Q427 292 400 292 L365 292 Q343 292 343 269 L343 191 Q343 168 365 168 Z" fill="url(#cup)" stroke="#777487" strokeOpacity=".55" strokeWidth="3"/>
    <rect x="104" y="183" width="61" height="91" rx="25" fill="#090a10" stroke="#8c8a9b" strokeOpacity=".45" strokeWidth="3"/>
    <rect x="355" y="183" width="61" height="91" rx="25" fill="#090a10" stroke="#8c8a9b" strokeOpacity=".45" strokeWidth="3"/>
    <path d="M121 207 Q134 194 148 207 M372 207 Q386 194 399 207" fill="none" stroke="#b7b2ca" strokeOpacity=".24" strokeWidth="4" strokeLinecap="round"/>
    <path d="M373 278 Q385 308 356 316" fill="none" stroke="#777487" strokeWidth="7" strokeLinecap="round"/>
    <circle cx="260" cy="49" r="8" fill="#a58cff" opacity=".9"/>
  </svg>;
}

export default function HeadsetWorkspace() {
  const [preset, setPreset] = useState<Preset>("Cloud Nine");
  const [eq, setEq] = useState<number[]>(initial);
  const [saved, setSaved] = useState(false);
  const [volume, setVolume] = useState(65);
  const [micMonitoring, setMicMonitoring] = useState(false);
  const [micLevel, setMicLevel] = useState(50);
  const [showNotice, setShowNotice] = useState(true);
  const [deviceStatus, setDeviceStatus] = useState<HeadsetStatus | null>(null);
  const [detectionError, setDetectionError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(true);
  const avg = useMemo(() => Math.round(eq.reduce((a, b) => a + b, 0) / eq.length * 10) / 10, [eq]);

  useEffect(() => { localStorage.setItem("unnamed-stealth600x-eq", JSON.stringify(eq)); }, [eq]);
  useEffect(() => {
    let active = true;
    const scan = async () => {
      try {
        const result = await invoke<HeadsetStatus>("detect_stealth_headset");
        if (active) { setDeviceStatus(result); setDetectionError(null); }
      } catch (error) {
        if (active) setDetectionError(String(error).replace(/^Error:\\s*/, ""));
      } finally { if (active) setScanning(false); }
    };
    void scan();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void scan(); }, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  const applyPreset = (name: Exclude<Preset, "Custom">) => { setPreset(name); setEq([...presets[name]]); setSaved(false); };
  const updateBand = (index: number, value: number) => { setEq(current => current.map((item, i) => i === index ? value : item)); setPreset("Custom"); setSaved(false); };

  return <div className="stealth-workspace">
    <style>{`
      .stealth-workspace{display:grid;gap:18px;color:var(--text-primary,#f4f2fb)}
      .stealth-workspace *{box-sizing:border-box}
      .stealth-hero{position:relative;display:grid;grid-template-columns:1.05fr .95fr;min-height:290px;overflow:hidden;border:1px solid rgba(255,255,255,.12);border-radius:24px;background:radial-gradient(ellipse at 78% 28%,rgba(139,105,255,.24),transparent 42%),linear-gradient(135deg,rgba(23,22,36,.86),rgba(10,12,20,.78));backdrop-filter:blur(24px);padding:28px;gap:12px}
      .stealth-hero-copy{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:12px;z-index:1}
      .stealth-kicker{font-size:10px;letter-spacing:.16em;color:#b8a6ff;font-weight:800}
      .stealth-hero h2{font-size:clamp(26px,3vw,38px);line-height:1.08;margin:0;letter-spacing:-.04em}
      .stealth-hero p{color:rgba(235,232,248,.68);font-size:13px;line-height:1.6;max-width:430px;margin:0}
      .stealth-status{display:inline-flex;align-items:center;gap:7px;padding:7px 11px;border-radius:99px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);font-size:11px;color:#d7d1e8}
      .stealth-status i{width:7px;height:7px;border-radius:50%;background:#a58cff;box-shadow:0 0 12px #a58cff}
      .stealth-hero-art{display:flex;align-items:center;justify-content:center;min-width:0}
      .stealth-art{width:min(100%,430px);height:auto;filter:drop-shadow(0 25px 30px rgba(0,0,0,.42))}
      .stealth-stat-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
      .stealth-stat,.stealth-panel{border:1px solid rgba(255,255,255,.1);background:rgba(20,20,30,.58);backdrop-filter:blur(22px);border-radius:19px;padding:17px}
      .stealth-stat{display:flex;align-items:center;gap:12px}
      .stealth-icon{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:rgba(157,130,255,.13);color:#b8a6ff;flex:none}
      .stealth-stat small,.stealth-label{font-size:10px;letter-spacing:.12em;color:rgba(229,225,243,.54);font-weight:800}
      .stealth-stat strong{display:block;font-size:14px;margin-top:4px}
      .stealth-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
      .stealth-panel-head h3{font-size:16px;margin:0 0 4px}
      .stealth-panel-head p{font-size:12px;color:rgba(229,225,243,.58);margin:0}
      .stealth-preset-row{display:flex;flex-wrap:wrap;gap:8px}
      .stealth-preset-row button,.stealth-save{border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.045);color:#e9e5f4;border-radius:11px;padding:9px 12px;font:inherit;font-size:12px;cursor:pointer}
      .stealth-preset-row button.active{background:rgba(153,126,255,.2);border-color:rgba(176,153,255,.6);color:#d6caff}
      .stealth-eq{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:10px;align-items:end;margin:20px 0 8px}
      .stealth-band{display:flex;flex-direction:column;align-items:center;gap:9px;min-width:0}
      .stealth-band input{writing-mode:vertical-lr;direction:rtl;height:126px;width:24px;accent-color:#a58cff;cursor:pointer}
      .stealth-band strong{font-size:11px;font-variant-numeric:tabular-nums}
      .stealth-band small{font-size:9px;color:rgba(229,225,243,.58);white-space:nowrap}
      .stealth-eq-foot{display:flex;justify-content:space-between;color:rgba(229,225,243,.48);font-size:10px}
      .stealth-control-row{display:grid;grid-template-columns:1fr auto;align-items:center;gap:18px;padding:13px 0;border-top:1px solid rgba(255,255,255,.07)}
      .stealth-control-row label{font-size:12px;color:#e5e1ef}
      .stealth-control-row input[type=range]{width:100%;accent-color:#a58cff;margin-top:10px}
      .stealth-note{display:flex;gap:9px;padding:12px 14px;border-radius:13px;background:rgba(159,133,255,.08);border:1px solid rgba(159,133,255,.15);color:rgba(232,227,247,.68);font-size:11px;line-height:1.5}
      .stealth-note strong{color:#d7cbff}
      .stealth-save{display:inline-flex;align-items:center;gap:8px;background:rgba(155,128,255,.16);border-color:rgba(177,154,255,.35)}
      @media(max-width:900px){.stealth-hero{grid-template-columns:1fr}.stealth-hero-art{max-height:180px}.stealth-stat-grid{grid-template-columns:1fr}.stealth-eq{gap:4px}.stealth-band small{font-size:8px}}
    `}</style>
    <section className="stealth-hero">
      <div className="stealth-hero-copy"><span className="stealth-status"><i style={{background:deviceStatus?.detected?"#53dfa1": "#a58cff",boxShadow:deviceStatus?.detected?"0 0 12px #53dfa1":"0 0 12px #a58cff"}}/> {scanning ? "Checking Windows devices…" : detectionError ? "Detection unavailable" : deviceStatus?.detected ? "Stealth 600X Gen 3 · Connected" : "Headset not detected"}</span><span className="stealth-kicker">TURTLE BEACH · WIRELESS AUDIO</span><h2>Stealth 600X</h2><p>Your headset gets its own dedicated space inside Unnamed Enhancements. Windows Plug and Play detection checks the wireless headset endpoints and refreshes automatically.</p><div className="stealth-preset-row"><button className={preset==="Bass Cannon"?"active":""} onClick={()=>applyPreset("Bass Cannon")}>Bass Cannon</button><button className={preset==="Cloud Nine"?"active":""} onClick={()=>applyPreset("Cloud Nine")}>Cloud Nine</button><button className={preset==="Competitive"?"active":""} onClick={()=>applyPreset("Competitive")}>Competitive</button></div></div>
      <div className="stealth-hero-art"><HeadsetArt/></div>
    </section>
    <div className="stealth-stat-grid">
      <article className="stealth-stat"><span className="stealth-icon"><Battery size={19}/></span><div><small>BATTERY</small><strong>{deviceStatus?.batteryPercentage != null ? `${deviceStatus.batteryPercentage}% · ${deviceStatus.charging === true ? "Charging" : deviceStatus.charging === false ? "Not charging" : "Charge state unavailable"}` : deviceStatus?.telemetryAgeSeconds != null ? "Swarm II telemetry is stale" : "Open Swarm II for live battery"}</strong></div></article>
      <article className="stealth-stat"><span className="stealth-icon"><Bluetooth size={19}/></span><div><small>CONNECTION</small><strong>Check Windows Bluetooth / USB receiver</strong></div></article>
      <article className="stealth-stat"><span className="stealth-icon"><Volume2 size={19}/></span><div><small>OUTPUT</small><strong>{volume}% · UI preview</strong></div></article>
    </div>
    <section className="stealth-panel">
      <div className="stealth-panel-head"><div><h3><AudioLines size={17} style={{verticalAlign:"-3px",marginRight:8}}/>10-band equalizer</h3><p>Personal listening profiles · {preset} · average {avg > 0 ? "+" : ""}{avg} dB</p></div><button className="stealth-save" onClick={()=>{localStorage.setItem("unnamed-stealth600x-eq",JSON.stringify(eq));setSaved(true);}}><Save size={15}/>{saved?"Saved":"Save EQ"}</button></div>
      <div className="stealth-preset-row">{(["Bass Cannon","Cloud Nine","Competitive"] as const).map(name=><button key={name} className={preset===name?"active":""} onClick={()=>applyPreset(name)}>{name}</button>)}<button className={preset==="Custom"?"active":""} onClick={()=>setPreset("Custom")}>Custom</button><button onClick={()=>{setEq(Array(10).fill(0));setPreset("Custom");setSaved(false);}}><RotateCcw size={13} style={{verticalAlign:"-2px"}}/> Reset</button></div>
      <div className="stealth-eq">{bands.map((band,index)=><label className="stealth-band" key={band}><strong>{eq[index]>0?"+":""}{eq[index]} dB</strong><input aria-label={band+" EQ gain"} type="range" min="-9" max="9" step="1" value={eq[index]} onChange={event=>updateBand(index,Number(event.target.value))}/><small>{band}</small></label>)}</div>
      <div className="stealth-eq-foot"><span>−9 dB · Reduce</span><span>0 dB · Flat</span><span>+9 dB · Boost</span></div>
    </section>
    <section className="stealth-panel">
      <div className="stealth-panel-head"><div><h3><Mic size={17} style={{verticalAlign:"-3px",marginRight:8}}/>Microphone & listening</h3><p>{deviceStatus?.microphoneAvailable ? "Windows microphone endpoint detected." : "Waiting for Windows microphone endpoint."} The sliders below are UI previews only.</p></div><Waves size={19} color="#b8a6ff"/></div>
      <div className="stealth-control-row"><div><label htmlFor="stealth-volume">Listening level · {volume}%</label><input id="stealth-volume" type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></div><Volume2 size={20}/></div>
      <div className="stealth-control-row"><div><label htmlFor="stealth-mic">Mic monitoring level · {micLevel}%</label><input id="stealth-mic" type="range" min="0" max="100" value={micLevel} onChange={e=>setMicLevel(Number(e.target.value))}/></div><button className={"stealth-preset-row "+(micMonitoring?"active":"")} onClick={()=>setMicMonitoring(v=>!v)}>{micMonitoring?"Monitoring on":"Monitoring off"}</button></div>
    </section>
    {detectionError && <div className="stealth-note"><SlidersHorizontal size={16}/><span><strong>Detection error:</strong> {detectionError}</span></div>}
    {showNotice && <div className="stealth-note"><SlidersHorizontal size={16}/><span><strong>Hardware status:</strong> headset and audio endpoint detection is live. Battery percentage and charging state are read from Swarm II's live MOSIT GSI telemetry (refreshed while Swarm II is running); stale readings are hidden. EQ, volume and microphone monitoring sliders still save/display local previews and are not yet applied to Windows audio or headset DSP.</span><button onClick={()=>setShowNotice(false)} aria-label="Dismiss note">×</button></div>}
  </div>;
}
