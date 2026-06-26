import { useState, useMemo, useEffect } from "react";
import {
  User, Dumbbell, BarChart2, Zap,
  Calendar, BookOpen, TrendingUp, Users, ClipboardList,
  Play, X, Plus, Minus, Check, ArrowLeft, Activity,
  Award, Flame, ChevronUp, Shield, DollarSign, CheckCircle2, AlertCircle,
  Mail, Lock, Link2, Copy, RefreshCw, Video, Upload, Trash2, Menu
} from "lucide-react";
import { supabaseConfigured } from "./lib/supabase";
import {
  getSessionAndProfile, signOut, adminExists, registerAdmin, login,
  inviteStatus, inviteRole, registerByInvite, createInvite, listInvites
} from "./lib/auth";
import {
  listExerciseVideos, setVideoLink, uploadVideoFile, removeVideo, embedFor
} from "./lib/videos";
import { createAthleteInvite, listMyAthletes, listMyAthleteInvites } from "./lib/students";
import { listMyExercises, addExercise, deleteExercise } from "./lib/exercises";
import {
  listCoachRoutines, listAthleteRoutines, createRoutine, updateRoutineExercises,
  deleteRoutine, listSessions, saveSession as saveSessionDB, sessionsToHistory
} from "./lib/training";

// ─── Paleta ───────────────────────────────────────────────────────────────────
const c = {
  bg:      "#0A0A0A",
  surface: "#111114",
  card:    "#18181B",
  card2:   "#1E1E22",
  border:  "#27272A",
  borderL: "#3F3F46",
  green:   "#22C55E",
  greenD:  "#16A34A",
  greenL:  "#4ADE80",
  greenBg: "#22C55E14",
  greenBd: "#22C55E33",
  text:    "#F5F5F5",
  sub:     "#A1A1AA",
  dim:     "#52525B",
  red:     "#EF4444",
  yellow:  "#EAB308",
};

// ─── Detector de pantalla de celular ──────────────────────────────────────────
// Devuelve true en pantallas angostas (≤ 760px) y reacciona al rotar/cambiar tamaño.
function useIsMobile(bp = 760) {
  const [m, setM] = useState(() => (typeof window !== "undefined" ? window.innerWidth <= bp : false));
  useEffect(() => {
    const on = () => setM(window.innerWidth <= bp);
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [bp]);
  return m;
}

// ─── Logo HITTO (V1: TT en verde) ─────────────────────────────────────────────
function HittoWordmark({ size = "md" }) {
  const fs = { sm: 18, md: 24, lg: 40 }[size] || 24;
  return (
    <span style={{
      fontFamily: "'SF Pro Display','Helvetica Neue',system-ui,Arial,sans-serif",
      fontWeight: 900, fontSize: fs, letterSpacing: -1.2, lineHeight: 1,
      userSelect: "none",
    }}>
      <span style={{ color: c.text }}>HI</span>
      <span style={{ color: c.green }}>TT</span>
      <span style={{ color: c.text }}>O</span>
    </span>
  );
}

// ─── Ícono TT standalone (para badge / avatar / favicon) ──────────────────────
function HittoIcon({ size = 32 }) {
  const s = size / 32;
  const tW = 9 * s, tH = 20 * s, barH = 3 * s, paloW = 3.2 * s, gap = 4 * s;
  const w = tW * 2 + gap, h = tH;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: "block", flexShrink: 0 }}>
      {/* fondo */}
      <rect width={size} height={size} rx={size * 0.22} fill={c.green}/>
      {/* T izquierda */}
      <g transform={`translate(${(size - w) / 2}, ${(size - h) / 2})`}>
        <rect x={0}            y={0}    width={tW}    height={barH}      rx={1.2*s} fill="#0A0A0A"/>
        <rect x={(tW-paloW)/2} y={barH} width={paloW} height={tH-barH}   rx={1*s}   fill="#0A0A0A"/>
        {/* T derecha */}
        <rect x={tW+gap}                y={0}    width={tW}    height={barH}    rx={1.2*s} fill="#0A0A0A"/>
        <rect x={tW+gap+(tW-paloW)/2}   y={barH} width={paloW} height={tH-barH} rx={1*s}   fill="#0A0A0A"/>
      </g>
    </svg>
  );
}

// ─── Data ─────────────────────────────────────────────────────────────────────
const EXERCISES_DB = [
  { id:"squat",  name:"Sentadilla",        muscle:"Piernas",  videoId:"ultWZbUMPL8" },
  { id:"bench",  name:"Press Banca",        muscle:"Pecho",    videoId:"SCVCLChPQEs" },
  { id:"rdl",    name:"Peso Muerto Rumano", muscle:"Isquios",  videoId:"JCXUYuzwNrM" },
  { id:"ohp",    name:"Press Militar",      muscle:"Hombros",  videoId:"2yjwXTZQDDI" },
  { id:"row",    name:"Remo con Barra",     muscle:"Espalda",  videoId:"9efgcAjQe7E" },
  { id:"pullup", name:"Dominadas",          muscle:"Espalda",  videoId:"eGo4IYlbE5g" },
  { id:"lunge",  name:"Zancadas",           muscle:"Piernas",  videoId:"QOVaHwm-Q6U" },
  { id:"dip",    name:"Fondos",             muscle:"Pecho",    videoId:"2z8JmcrW-As" },
  { id:"curl",   name:"Curl de Bíceps",     muscle:"Bíceps",   videoId:"ykJmrZ5v0Oo" },
  { id:"tricep", name:"Extensión Tríceps",  muscle:"Tríceps",  videoId:"2-LAMcpzODU" },
];
const exById = id => EXERCISES_DB.find(e => e.id === id);

// Info de un ejercicio dentro de una rutina. Prefiere el nombre/músculo guardados
// en la rutina (para ejercicios propios del entrenador) y cae al catálogo base.
// El videoId base solo existe para los ejercicios del catálogo.
const exInfo = ex => {
  const b = exById(ex?.exId);
  return {
    id: ex?.exId,
    name: ex?.name || b?.name || "Ejercicio",
    muscle: ex?.muscle || b?.muscle || "",
    videoId: b?.videoId || null,
  };
};

// Entrenadores registrados en HITTO (vista del admin/dueño)
const COACHES = [
  { id:1, name:"Miguel Ángel Soto", initials:"MS", email:"miguel@hitto.app", athletes:8,  fee:600, paid:true,  since:"Ene 2026", lastPayment:"01 Jun 2026" },
  { id:2, name:"Andrea Fuentes",     initials:"AF", email:"andrea@hitto.app", athletes:14, fee:600, paid:true,  since:"Feb 2026", lastPayment:"01 Jun 2026" },
  { id:3, name:"Roberto Caballero",  initials:"RC", email:"roberto@hitto.app",athletes:5,  fee:600, paid:false, since:"Mar 2026", lastPayment:"01 May 2026" },
  { id:4, name:"Daniela Reyes",      initials:"DR", email:"daniela@hitto.app",athletes:11, fee:600, paid:true,  since:"Abr 2026", lastPayment:"02 Jun 2026" },
  { id:5, name:"Jorge Medina",       initials:"JM", email:"jorge@hitto.app",  athletes:3,  fee:600, paid:false, since:"Jun 2026", lastPayment:"—" },
];

const DAYS      = ["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
const DAY_SHORT = ["L","M","X","J","V","S","D"];

// ─── PMC ──────────────────────────────────────────────────────────────────────
const NORM = 840;
const calcTSS = (logs,rpe)=>{ let v=0; Object.values(logs).forEach(s=>s.forEach(r=>{ v+=(parseFloat(r.kg)||0)*(parseInt(r.reps)||0); })); return Math.round((v*rpe)/NORM); };
const calcVol = logs=>{ let v=0; Object.values(logs).forEach(s=>s.forEach(r=>{ v+=(parseFloat(r.kg)||0)*(parseInt(r.reps)||0); })); return v; };
const buildPMC = history=>{
  const days=[]; let ctl=0,atl=0; const ck=1/42,ak=1/7;
  for(let i=83;i>=0;i--){
    const d=new Date(); d.setDate(d.getDate()-i);
    const ds=d.toISOString().slice(0,10);
    const tss=(history.find(h=>h.dateStr===ds)||{tss:0}).tss;
    const pc=ctl,pa=atl; ctl=pc+(tss-pc)*ck; atl=pa+(tss-pa)*ak;
    days.push({ date:d.toLocaleDateString("es-MX",{month:"short",day:"numeric"}), dateStr:ds, tss:Math.round(tss), ctl:Math.round(ctl*10)/10, atl:Math.round(atl*10)/10, tsb:Math.round((pc-pa)*10)/10 });
  }
  return days;
};
const buildInitHistory=()=>{
  const hist=[];
  for(let i=83;i>=3;i--){
    const d=new Date(); d.setDate(d.getDate()-i); const dow=d.getDay();
    if(dow===1) hist.push({dateStr:d.toISOString().slice(0,10),tss:48+Math.floor(Math.random()*18)});
    else if(dow===3) hist.push({dateStr:d.toISOString().slice(0,10),tss:42+Math.floor(Math.random()*15)});
    else if(dow===5) hist.push({dateStr:d.toISOString().slice(0,10),tss:55+Math.floor(Math.random()*20)});
  }
  return hist;
};
const tsbState=tsb=>tsb>10?{l:"Descansado",c:c.greenL}:tsb>-10?{l:"Equilibrio",c:c.yellow}:tsb>-30?{l:"Zona óptima",c:c.green}:{l:"Sobrecarga",c:c.red};

// ─── PMC Chart ────────────────────────────────────────────────────────────────
function PMCChart({ data, height=110 }) {
  const W=600, H=height;
  const allV=data.flatMap(d=>[d.ctl,d.atl,d.tsb]);
  const mn=Math.min(...allV)-2, mx=Math.max(...allV)+2, rng=mx-mn||1;
  const px=i=>(i/(data.length-1))*W;
  const py=v=>H-((v-mn)/rng)*(H-8)-2;
  const line=(key,col,w=1.8)=>{
    const pts=data.map((d,i)=>`${i===0?"M":"L"}${px(i)},${py(d[key])}`).join(" ");
    return <path key={key} d={pts} fill="none" stroke={col} strokeWidth={w} strokeLinejoin="round" opacity={.95}/>;
  };
  // área bajo CTL
  const areaD=data.map((d,i)=>`${i===0?"M":"L"}${px(i)},${py(d.ctl)}`).join(" ")+` L${px(data.length-1)},${H} L0,${H} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height}} preserveAspectRatio="none">
      <defs>
        <linearGradient id="gfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c.green} stopOpacity=".18"/>
          <stop offset="100%" stopColor={c.green} stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path d={areaD} fill="url(#gfill)"/>
      <line x1={0} y1={py(0)} x2={W} y2={py(0)} stroke={c.border} strokeWidth={1} strokeDasharray="3 4"/>
      {line("ctl",c.green,2.2)}
      {line("atl",c.red)}
      {line("tsb",c.yellow)}
    </svg>
  );
}

// ─── Shared ───────────────────────────────────────────────────────────────────
const INP={ background:c.surface, border:`1px solid ${c.border}`, borderRadius:6, padding:"9px 11px", color:c.text, fontSize:13, outline:"none", width:"100%", boxSizing:"border-box", fontFamily:"inherit" };

const Btn=({children,onClick,outline=false,small=false,full=false,disabled=false})=>(
  <button onClick={onClick} disabled={disabled} style={{
    background: outline?"none":c.green,
    border: outline?`1px solid ${c.border}`:"none",
    borderRadius:7, padding:small?"7px 14px":"10px 22px",
    color: outline?c.sub:"#0A0A0A",
    fontWeight:700, fontSize:small?12:13,
    cursor:disabled?"not-allowed":"pointer", opacity:disabled?.5:1,
    display:"inline-flex", alignItems:"center", gap:6, whiteSpace:"nowrap",
    fontFamily:"inherit", width:full?"100%":undefined, justifyContent:full?"center":undefined,
  }}>{children}</button>
);

// ─── CLIENT AVATAR ────────────────────────────────────────────────────────────
const Avatar=({initials,size=34})=>(
  <div style={{width:size,height:size,borderRadius:"50%",background:c.green,display:"flex",alignItems:"center",justifyContent:"center",fontSize:size*.35,fontWeight:800,color:"#0A0A0A",flexShrink:0}}>{initials}</div>
);

// ─── VIDEOS DE EJERCICIOS ─────────────────────────────────────────────────────
// Carga el mapa de videos personalizados { exId: {kind,url,...} } una sola vez.
function useExerciseVideos() {
  const [videoMap,setVideoMap]=useState({});
  const reload=()=>listExerciseVideos().then(setVideoMap).catch(()=>{});
  useEffect(()=>{ reload(); },[]);
  return [videoMap,reload];
}

// Decide qué video mostrar: el personalizado, o el de YouTube por defecto del catálogo.
function resolveVideo(info, videoMap) {
  const ov = videoMap?.[info.id];
  if (ov) return { kind: ov.kind, url: ov.url };
  if (info.videoId) return { kind: "youtube", url: info.videoId };
  return null;
}

// Reproductor que sirve para YouTube, Vimeo o archivo MP4.
function ExerciseVideo({ info, videoMap, height=200 }) {
  const v = resolveVideo(info, videoMap);
  if (!v) {
    return (
      <div style={{height,display:"flex",alignItems:"center",justifyContent:"center",color:c.dim,fontSize:12,background:c.surface}}>
        Aún no hay video para este ejercicio.
      </div>
    );
  }
  if (v.kind === "file") {
    return <video src={v.url} controls playsInline style={{width:"100%",height,display:"block",background:"#000",objectFit:"contain"}}/>;
  }
  return (
    <iframe width="100%" height={height} src={embedFor(v.kind, v.url)}
      title={info.name} frameBorder="0"
      allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen style={{display:"block"}}/>
  );
}

// ─── GESTOR DE VIDEOS (panel del entrenador) ──────────────────────────────────
function VideoRow({ ex, videoMap, reload, onDeleteExercise }) {
  const mob = useIsMobile();
  const current = videoMap?.[ex.id] || null;
  const [link,setLink]=useState("");
  const [busy,setBusy]=useState(null);   // 'link' | 'file' | 'remove' | null
  const [err,setErr]=useState(null);
  const [ok,setOk]=useState(null);
  const [preview,setPreview]=useState(false);

  const flash=msg=>{ setOk(msg); setTimeout(()=>setOk(o=>o===msg?null:o),1800); };
  const saveLink=async()=>{ setErr(null); setBusy("link"); try{ await setVideoLink(ex.id,link); setLink(""); await reload(); flash("Enlace guardado"); }catch(e){ setErr(e.message); } finally{ setBusy(null); } };
  const onFile=async(e)=>{ const f=e.target.files?.[0]; e.target.value=""; if(!f)return; setErr(null); setBusy("file"); try{ await uploadVideoFile(ex.id,f); await reload(); flash("Video subido"); }catch(er){ setErr(er.message); } finally{ setBusy(null); } };
  const remove=async()=>{ setErr(null); setBusy("remove"); try{ await removeVideo(ex.id,current?.storage_path); await reload(); flash("Video quitado"); }catch(er){ setErr(er.message); } finally{ setBusy(null); } };

  const source = current
    ? (current.kind==="file"?{l:"Archivo subido",col:c.green}:current.kind==="youtube"?{l:"YouTube",col:c.green}:{l:"Vimeo",col:c.green})
    : {l:"Video por defecto",col:c.dim};

  return (
    <div style={{background:c.card,borderRadius:10,border:`1px solid ${c.border}`,padding:"14px 16px",marginBottom:8}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}>
        <div style={{display:"flex",alignItems:"center",gap:10,minWidth:200}}>
          <div style={{width:30,height:30,borderRadius:7,background:c.surface,border:`1px solid ${c.border}`,display:"flex",alignItems:"center",justifyContent:"center"}}><Video size={14} color={c.green}/></div>
          <div>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <span style={{color:c.text,fontSize:13,fontWeight:600}}>{ex.name}</span>
              {ex.custom&&<span style={{background:c.greenBg,color:c.green,fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:20}}>Propio</span>}
            </div>
            <div style={{display:"flex",alignItems:"center",gap:5,marginTop:1}}>
              <div style={{width:6,height:6,borderRadius:"50%",background:source.col}}/>
              <span style={{color:source.col,fontSize:11}}>{source.l}</span>
            </div>
          </div>
        </div>
        <div style={{display:"flex",gap:6,alignItems:"center"}}>
          <button onClick={()=>setPreview(p=>!p)} style={{background:"none",border:`1px solid ${c.border}`,borderRadius:6,padding:"6px 11px",color:c.sub,fontSize:11,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5}}>
            {preview?<ChevronUp size={12}/>:<Play size={12}/>}Ver
          </button>
          {current&&<button onClick={remove} disabled={busy} style={{background:"none",border:`1px solid ${c.red}44`,borderRadius:6,padding:"6px 11px",color:c.red,fontSize:11,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5}}><Trash2 size={11}/>{busy==="remove"?"…":"Quitar"}</button>}
          {onDeleteExercise&&<button onClick={onDeleteExercise} title="Eliminar ejercicio" style={{background:"none",border:`1px solid ${c.red}44`,borderRadius:6,padding:"6px 9px",color:c.red,fontSize:11,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5}}><Trash2 size={11}/></button>}
        </div>
      </div>

      {preview&&(
        <div style={{borderRadius:8,overflow:"hidden",border:`1px solid ${c.border}`,marginTop:12}}>
          <ExerciseVideo info={ex} videoMap={videoMap} height={200}/>
        </div>
      )}

      <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr auto auto",gap:8,marginTop:12,alignItems:"center"}}>
        <input placeholder="Pega un enlace de YouTube o Vimeo…" value={link} onChange={e=>setLink(e.target.value)} onKeyDown={e=>e.key==="Enter"&&link.trim()&&saveLink()} style={INP}/>
        <Btn small onClick={saveLink} disabled={!link.trim()||busy==="link"}>{busy==="link"?"Guardando…":<><Link2 size={12}/>Guardar enlace</>}</Btn>
        <label style={{display:"inline-flex",alignItems:"center",gap:5,background:"none",border:`1px solid ${c.green}55`,borderRadius:7,padding:"7px 13px",color:c.green,fontSize:12,fontWeight:700,cursor:busy?"not-allowed":"pointer",whiteSpace:"nowrap"}}>
          <Upload size={12}/>{busy==="file"?"Subiendo…":"Subir MP4"}
          <input type="file" accept="video/*" onChange={onFile} disabled={!!busy} style={{display:"none"}}/>
        </label>
      </div>
      {err&&<div style={{color:c.red,fontSize:11,marginTop:8,display:"flex",gap:5,alignItems:"center"}}><AlertCircle size={12}/>{err}</div>}
      {ok&&<div style={{color:c.green,fontSize:11,marginTop:8,display:"flex",gap:5,alignItems:"center"}}><CheckCircle2 size={12}/>{ok}</div>}
    </div>
  );
}

function VideoManager({ videoMap, reload, exercises=EXERCISES_DB, reloadEx }) {
  const mob = useIsMobile();
  const [nName,setNName]=useState("");
  const [nMuscle,setNMuscle]=useState("");
  const [adding,setAdding]=useState(false);
  const [addErr,setAddErr]=useState(null);

  const customCount = exercises.filter(ex=>videoMap?.[ex.id]).length;

  const add=async()=>{
    setAddErr(null); setAdding(true);
    try{ await addExercise(nName,nMuscle); setNName(""); setNMuscle(""); await reloadEx?.(); }
    catch(e){ setAddErr(e.message); }
    finally{ setAdding(false); }
  };
  const removeEx=async(id)=>{ try{ await deleteExercise(id); await reloadEx?.(); }catch(e){ alert(e.message); } };

  return (
    <div>
      <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,marginBottom:4}}>Ejercicios y videos</h2>
      <p style={{color:c.sub,fontSize:13,marginBottom:16}}>Crea tus propios ejercicios y asígnales un video (enlace de YouTube/Vimeo o un MP4). Tus alumnos lo verán al pulsar “Tutorial”.</p>

      {/* Crear ejercicio nuevo */}
      <div style={{background:c.card,borderRadius:12,border:`1px solid ${c.green}33`,padding:18,marginBottom:18}}>
        <div style={{color:c.text,fontWeight:700,fontSize:13,marginBottom:12,display:"flex",alignItems:"center",gap:7}}><Plus size={14} color={c.green}/>Nuevo ejercicio</div>
        <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"2fr 1fr auto",gap:8,alignItems:"end"}}>
          <div>
            <label style={{color:c.dim,fontSize:10,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:.5}}>Nombre</label>
            <input placeholder="Ej: Hip Thrust" value={nName} onChange={e=>setNName(e.target.value)} style={INP}/>
          </div>
          <div>
            <label style={{color:c.dim,fontSize:10,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:.5}}>Músculo <span style={{textTransform:"none",letterSpacing:0}}>(opcional)</span></label>
            <input placeholder="Glúteos" value={nMuscle} onChange={e=>setNMuscle(e.target.value)} style={INP}/>
          </div>
          <Btn small onClick={add} disabled={!nName.trim()||adding}>{adding?"Agregando…":<><Plus size={13}/>Agregar</>}</Btn>
        </div>
        {addErr&&<div style={{color:c.red,fontSize:11,marginTop:10,display:"flex",gap:5,alignItems:"center"}}><AlertCircle size={12}/>{addErr}</div>}
      </div>

      <div style={{color:c.dim,fontSize:12,marginBottom:12}}>{customCount} de {exercises.length} ejercicios con video propio.</div>
      {exercises.map(ex=>(
        <VideoRow key={ex.id} ex={ex} videoMap={videoMap} reload={reload} onDeleteExercise={ex.custom?()=>removeEx(ex.id):null}/>
      ))}
    </div>
  );
}

// ─── SESSION LOGGER ───────────────────────────────────────────────────────────
function SessionLogger({ routine, savedLog, onSave, onClose, videoMap }) {
  const [logs, setLogs] = useState(()=>{
    const init={};
    routine.exercises.forEach(ex=>{ init[ex.exId]=savedLog?.[ex.exId]||Array.from({length:ex.sets},(_,i)=>({set:i+1,kg:"",reps:""})); });
    return init;
  });
  const [videoOpen,setVideoOpen]=useState(null);
  const [rpe,setRpe]=useState(7);
  const [notes,setNotes]=useState("");
  const upd=(exId,si,f,v)=>setLogs(p=>({...p,[exId]:p[exId].map((s,i)=>i===si?{...s,[f]:v}:s)}));
  const totalVol=useMemo(()=>calcVol(logs),[logs]);
  const tss=useMemo(()=>calcTSS(logs,rpe),[logs,rpe]);
  const setsD=Object.values(logs).reduce((s,sets)=>s+sets.filter(r=>r.kg&&r.reps).length,0);
  const setsMax=Object.values(logs).reduce((s,sets)=>s+sets.length,0);
  const pct=setsMax?setsD/setsMax:0;

  return (
    <div style={{position:"fixed",inset:0,background:"#000000e8",zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
      <div style={{background:c.card,borderRadius:16,width:"min(720px,100%)",maxHeight:"92vh",overflow:"hidden",display:"flex",flexDirection:"column",border:`1px solid ${c.border}`}}>
        <div style={{padding:"18px 24px",borderBottom:`1px solid ${c.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",background:c.surface}}>
          <div>
            <div style={{color:c.text,fontWeight:800,fontSize:17,letterSpacing:-.4}}>{routine.fullName||routine.name}</div>
            <div style={{color:c.sub,fontSize:12,marginTop:2}}>{routine.day}</div>
          </div>
          <div style={{display:"flex",alignItems:"center",gap:14}}>
            <div style={{width:140}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                <span style={{color:c.dim,fontSize:10,fontWeight:700,letterSpacing:.5,textTransform:"uppercase"}}>Progreso</span>
                <span style={{color:c.green,fontSize:10,fontWeight:700}}>{setsD}/{setsMax}</span>
              </div>
              <div style={{height:4,background:c.border,borderRadius:99}}>
                <div style={{height:"100%",width:`${pct*100}%`,background:c.green,borderRadius:99,transition:"width .2s"}}/>
              </div>
            </div>
            <button onClick={onClose} style={{background:"none",border:`1px solid ${c.border}`,borderRadius:6,padding:6,color:c.sub,cursor:"pointer",display:"flex"}}><X size={15}/></button>
          </div>
        </div>

        <div style={{overflowY:"auto",flex:1,padding:"20px 24px"}}>
          {routine.exercises.map(ex=>{
            const info=exInfo(ex);
            const exVol=(logs[ex.exId]||[]).reduce((s,r)=>s+(parseFloat(r.kg)||0)*(parseInt(r.reps)||0),0);
            const done=(logs[ex.exId]||[]).filter(r=>r.kg&&r.reps).length===ex.sets;
            return (
              <div key={ex.exId} style={{marginBottom:22}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                  <div>
                    <div style={{display:"flex",alignItems:"center",gap:8}}>
                      <span style={{color:c.text,fontWeight:700,fontSize:15}}>{info.name}</span>
                      <span style={{color:c.dim,fontSize:10,background:c.surface,padding:"2px 7px",borderRadius:4,border:`1px solid ${c.border}`}}>{info.muscle}</span>
                      {done&&<span style={{color:c.green,fontSize:11,display:"flex",alignItems:"center",gap:3,fontWeight:600}}><Check size={11}/>Listo</span>}
                    </div>
                    <div style={{color:c.sub,fontSize:12,marginTop:2}}>
                      {ex.sets} series · {ex.reps} reps · RIR {ex.rir}
                      {ex.notes&&<span style={{color:c.green}}> · {ex.notes}</span>}
                    </div>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    {exVol>0&&<span style={{color:c.green,fontSize:12,fontWeight:700}}>{exVol.toLocaleString()} kg</span>}
                    <button onClick={()=>setVideoOpen(videoOpen===ex.exId?null:ex.exId)} style={{
                      background:"none",border:`1px solid ${c.border}`,borderRadius:6,
                      padding:"5px 12px",color:c.sub,fontSize:11,cursor:"pointer",
                      display:"flex",alignItems:"center",gap:5,fontFamily:"inherit",
                    }}>
                      {videoOpen===ex.exId?<ChevronUp size={12}/>:<Play size={12}/>}Tutorial
                    </button>
                  </div>
                </div>
                {videoOpen===ex.exId&&(
                  <div style={{borderRadius:9,overflow:"hidden",marginBottom:10,border:`1px solid ${c.border}`}}>
                    <ExerciseVideo info={info} videoMap={videoMap}/>
                  </div>
                )}
                <div style={{border:`1px solid ${c.border}`,borderRadius:8,overflow:"hidden"}}>
                  <div style={{display:"grid",gridTemplateColumns:"40px 1fr 1fr 88px",background:c.surface}}>
                    {["#","Peso (kg)","Reps","Volumen"].map(h=>(
                      <div key={h} style={{padding:"6px 11px",color:c.dim,fontSize:10,fontWeight:700,letterSpacing:.8,textTransform:"uppercase",borderBottom:`1px solid ${c.border}`}}>{h}</div>
                    ))}
                  </div>
                  {(logs[ex.exId]||[]).map((row,si)=>{
                    const rv=(parseFloat(row.kg)||0)*(parseInt(row.reps)||0);
                    const done=row.kg&&row.reps;
                    return (
                      <div key={si} style={{display:"grid",gridTemplateColumns:"40px 1fr 1fr 88px",borderBottom:si<(logs[ex.exId]?.length||0)-1?`1px solid ${c.border}`:"none"}}>
                        <div style={{display:"flex",alignItems:"center",justifyContent:"center",color:done?c.green:c.dim,fontWeight:700,fontSize:13,background:done?c.greenBg:c.card}}>
                          {done?<Check size={13}/>:si+1}
                        </div>
                        <div style={{background:c.card,padding:5}}><input type="number" placeholder="—" value={row.kg} onChange={e=>upd(ex.exId,si,"kg",e.target.value)} style={{...INP,padding:"7px 9px"}}/></div>
                        <div style={{background:c.card,padding:5}}><input type="number" placeholder="—" value={row.reps} onChange={e=>upd(ex.exId,si,"reps",e.target.value)} style={{...INP,padding:"7px 9px"}}/></div>
                        <div style={{display:"flex",alignItems:"center",justifyContent:"center",color:done?c.green:c.dim,fontWeight:700,fontSize:13,background:done?c.greenBg:c.card}}>
                          {rv>0?rv.toLocaleString():"—"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div style={{background:c.surface,borderRadius:10,padding:18,border:`1px solid ${c.border}`}}>
            <div style={{color:c.text,fontWeight:700,fontSize:13,marginBottom:14,display:"flex",alignItems:"center",gap:7}}>
              <Activity size={14} color={c.green}/> Percepción de la sesión
            </div>
            <div style={{marginBottom:14}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
                <span style={{color:c.sub,fontSize:13}}>Esfuerzo percibido (RPE)</span>
                <span style={{color:c.green,fontWeight:800,fontSize:17}}>{rpe}<span style={{color:c.dim,fontSize:12,fontWeight:400}}>/10</span></span>
              </div>
              <input type="range" min={1} max={10} value={rpe} onChange={e=>setRpe(+e.target.value)} style={{width:"100%",accentColor:c.green}}/>
              <div style={{display:"flex",justifyContent:"space-between",color:c.dim,fontSize:10,marginTop:3}}>
                <span>Muy fácil</span><span>Moderado</span><span>Al límite</span>
              </div>
            </div>
            <div style={{border:`1px solid ${c.border}`,borderRadius:8,padding:14,marginBottom:14}}>
              <div style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8,marginBottom:10}}>TSS calculado automáticamente</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 20px 1fr 20px 1fr",alignItems:"center",gap:6,textAlign:"center"}}>
                <div style={{background:c.card,borderRadius:7,padding:"10px 8px"}}>
                  <div style={{color:c.dim,fontSize:10}}>Volumen</div>
                  <div style={{color:c.text,fontSize:16,fontWeight:800,marginTop:2}}>{totalVol.toLocaleString()}<span style={{fontSize:10,color:c.dim}}> kg</span></div>
                </div>
                <span style={{color:c.dim}}>×</span>
                <div style={{background:c.card,borderRadius:7,padding:"10px 8px"}}>
                  <div style={{color:c.dim,fontSize:10}}>RPE</div>
                  <div style={{color:c.text,fontSize:16,fontWeight:800,marginTop:2}}>{rpe}</div>
                </div>
                <span style={{color:c.dim}}>=</span>
                <div style={{background:c.greenBg,borderRadius:7,padding:"10px 8px",border:`1px solid ${c.greenBd}`}}>
                  <div style={{color:c.dim,fontSize:10}}>TSS</div>
                  <div style={{color:c.green,fontSize:20,fontWeight:800,marginTop:2}}>{tss}</div>
                </div>
              </div>
            </div>
            <textarea placeholder="Notas opcionales..." value={notes} onChange={e=>setNotes(e.target.value)} style={{...INP,minHeight:48,resize:"vertical"}}/>
          </div>
        </div>

        <div style={{padding:"14px 24px",borderTop:`1px solid ${c.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",background:c.surface}}>
          <div style={{display:"flex",gap:16}}>
            <span style={{color:c.dim,fontSize:12}}>TSS <strong style={{color:c.green}}>{tss}</strong></span>
            <span style={{color:c.dim,fontSize:12}}>Vol <strong style={{color:c.text}}>{totalVol.toLocaleString()} kg</strong></span>
          </div>
          <div style={{display:"flex",gap:8}}>
            <Btn outline onClick={onClose} small>Cancelar</Btn>
            <Btn onClick={()=>{onSave(routine.id,logs,rpe,tss,notes);onClose();}} small><Check size={13}/>Guardar sesión</Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────
function Sidebar({ tab, setTab, navItems, footer }) {
  const mob = useIsMobile();
  const [open, setOpen] = useState(false);

  const navButton = (n, onPick) => (
    <button key={n.id} onClick={()=>{ setTab(n.id); onPick?.(); }} style={{
      width:"100%",display:"flex",alignItems:"center",gap:9,
      padding:"11px 12px",borderRadius:7,border:"none",cursor:"pointer",marginBottom:2,
      background:tab===n.id?c.greenBg:"transparent",
      color:tab===n.id?c.green:c.sub,
      fontWeight:tab===n.id?600:400,fontSize:14,
      borderLeft:tab===n.id?`2px solid ${c.green}`:"2px solid transparent",
      fontFamily:"inherit",
    }}>
      <span style={{opacity:tab===n.id?1:.55}}>{n.icon}</span>{n.label}
    </button>
  );

  // ── Celular: barra superior + cajón desplegable ──
  if (mob) {
    return (
      <>
        <div style={{position:"sticky",top:0,zIndex:50,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"11px 16px",background:c.surface,borderBottom:`1px solid ${c.border}`}}>
          <div style={{display:"flex",alignItems:"center",gap:9}}>
            <HittoIcon size={26}/><HittoWordmark size="sm"/>
          </div>
          <button onClick={()=>setOpen(o=>!o)} aria-label="Menú" style={{background:"none",border:`1px solid ${c.border}`,borderRadius:8,padding:"8px 10px",color:c.text,cursor:"pointer",display:"flex"}}>
            {open?<X size={18}/>:<Menu size={18}/>}
          </button>
        </div>
        {open&&(
          <div onClick={()=>setOpen(false)} style={{position:"fixed",inset:0,zIndex:49,background:"#000000cc"}}>
            <div onClick={e=>e.stopPropagation()} style={{position:"absolute",top:49,left:0,right:0,maxHeight:"calc(100vh - 49px)",overflowY:"auto",background:c.surface,borderBottom:`1px solid ${c.border}`,padding:"10px 10px 14px"}}>
              <nav>{navItems.map(n=>navButton(n,()=>setOpen(false)))}</nav>
              <div style={{padding:"14px 12px 4px",borderTop:`1px solid ${c.border}`,marginTop:8}}>{footer}</div>
            </div>
          </div>
        )}
      </>
    );
  }

  // ── Escritorio: menú lateral fijo ──
  return (
    <div style={{width:196,minHeight:"100vh",background:c.surface,borderRight:`1px solid ${c.border}`,display:"flex",flexDirection:"column",flexShrink:0}}>
      <div style={{padding:"22px 18px 16px",borderBottom:`1px solid ${c.border}`,display:"flex",alignItems:"center",gap:10}}>
        <HittoIcon size={28}/>
        <HittoWordmark size="sm"/>
      </div>
      <nav style={{flex:1,padding:"10px 8px"}}>
        {navItems.map(n=>navButton(n))}
      </nav>
      <div style={{padding:"12px 14px",borderTop:`1px solid ${c.border}`}}>{footer}</div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ATHLETE APP
// ═══════════════════════════════════════════════════════════════════════════════
function AthleteApp({ client, onLogout }) {
  const [tab,setTab]=useState("week");
  const mob=useIsMobile();
  const [videoMap]=useExerciseVideos();
  const [activeSession,setActiveSession]=useState(null);
  const displayName = client.full_name || client.name || "Atleta";
  const firstName = displayName.split(" ")[0];
  const initials = displayName.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase();

  // Rutinas asignadas + sesiones registradas (reales, desde Supabase).
  const [myRoutines,setMyRoutines]=useState([]);
  const [sessions,setSessions]=useState([]);
  const [loadingData,setLoadingData]=useState(true);
  const loadData=async()=>{
    setLoadingData(true);
    try{ const [rts,sess]=await Promise.all([listAthleteRoutines(),listSessions()]); setMyRoutines(rts); setSessions(sess); }
    catch{/* ignore */} finally{ setLoadingData(false); }
  };
  useEffect(()=>{ loadData(); },[]);

  // Última sesión por rutina → estado de "completado", logs y meta.
  const latestByRoutine=useMemo(()=>{
    const m={};
    sessions.forEach(s=>{ if(s.routine_id){ const p=m[s.routine_id]; if(!p||s.date>=p.date) m[s.routine_id]=s; } });
    return m;
  },[sessions]);
  const completed=useMemo(()=>Object.fromEntries(Object.keys(latestByRoutine).map(k=>[k,true])),[latestByRoutine]);
  const sessionLogs=useMemo(()=>Object.fromEntries(Object.entries(latestByRoutine).map(([k,s])=>[k,s.logs||{}])),[latestByRoutine]);
  const sessionMeta=useMemo(()=>Object.fromEntries(Object.entries(latestByRoutine).map(([k,s])=>[k,{rpe:s.rpe,tss:s.tss,notes:s.notes,date:s.date}])),[latestByRoutine]);
  const tssHistory=useMemo(()=>sessionsToHistory(sessions),[sessions]);
  const streak=useMemo(()=>new Set(sessions.map(s=>s.date)).size,[sessions]);

  const saveSession=async(rId,logs,rpe,tss,notes)=>{
    try{ await saveSessionDB({athleteId:client.id,routineId:rId,rpe,tss,volume:calcVol(logs),logs,notes}); await loadData(); }
    catch(e){ alert("No se pudo guardar la sesión: "+e.message); }
  };

  const pmcData=useMemo(()=>buildPMC(tssHistory),[tssHistory]);
  const last=pmcData[pmcData.length-1];
  const tsbS=tsbState(last.tsb);

  const navItems=[
    {id:"week",    icon:<Calendar size={14}/>,   label:"Mi semana"},
    {id:"history", icon:<BookOpen size={14}/>,   label:"Historial"},
    {id:"pmc",     icon:<TrendingUp size={14}/>, label:"Rendimiento"},
  ];

  const footer=(
    <>
      <div style={{display:"flex",gap:8,alignItems:"center",marginBottom:10}}>
        <Avatar initials={initials} size={30}/>
        <div>
          <div style={{color:c.text,fontSize:12,fontWeight:600}}>{firstName}</div>
          <div style={{color:c.green,fontSize:10,display:"flex",alignItems:"center",gap:3}}><Flame size={10}/>{streak} días</div>
        </div>
      </div>
      {/* Mini PMC */}
      <div style={{background:c.card,borderRadius:6,padding:"7px 10px",marginBottom:10,border:`1px solid ${c.border}`}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:2,textAlign:"center"}}>
          {[{l:"CTL",v:last.ctl,col:c.green},{l:"ATL",v:last.atl,col:c.red},{l:"TSB",v:(last.tsb>0?"+":"")+last.tsb,col:tsbS.c}].map(m=>(
            <div key={m.l}>
              <div style={{color:c.dim,fontSize:9,fontWeight:700,letterSpacing:.3}}>{m.l}</div>
              <div style={{color:m.col,fontSize:13,fontWeight:800}}>{m.v}</div>
            </div>
          ))}
        </div>
      </div>
      <button onClick={onLogout} style={{width:"100%",background:"none",border:`1px solid ${c.border}`,borderRadius:6,padding:"6px",color:c.dim,fontSize:11,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
        <ArrowLeft size={12}/>Salir
      </button>
    </>
  );

  return (
    <div style={{display:"flex",flexDirection:mob?"column":"row",minHeight:"100vh",background:c.bg,fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",color:c.text}}>
      <Sidebar isCoach={false} tab={tab} setTab={setTab} navItems={navItems} footer={footer}/>
      <main style={{flex:1,padding:mob?"18px 14px 60px":"30px 36px",overflowY:"auto"}}>

        {/* ── MI SEMANA ── */}
        {tab==="week"&&(
          <div>
            <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,marginBottom:4}}>Mi semana</h2>
            <p style={{color:c.sub,fontSize:13,marginBottom:24}}>Rutinas asignadas por tu entrenador.</p>

            {loadingData&&<div style={{color:c.dim,fontSize:13,padding:"10px 0"}}>Cargando tus rutinas…</div>}
            {!loadingData&&myRoutines.length===0&&(
              <div style={{background:c.card,border:`1px dashed ${c.border}`,borderRadius:12,padding:"28px 20px",textAlign:"center"}}>
                <Calendar size={26} color={c.dim} style={{marginBottom:10}}/>
                <div style={{color:c.text,fontWeight:700,fontSize:14,marginBottom:4}}>Aún no tienes rutinas</div>
                <div style={{color:c.sub,fontSize:12}}>Tu entrenador te asignará rutinas pronto. Te aparecerán aquí.</div>
              </div>
            )}

            {/* Week strip */}
            <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:6,marginBottom:26}}>
              {DAY_SHORT.map((d,i)=>{
                const r=myRoutines.find(r=>r.day===DAYS[i]);
                const done=r&&completed[r.id];
                return (
                  <div key={d} style={{
                    background:done?c.greenBg:r?c.card:c.surface,
                    border:`1px solid ${done?c.green+"55":r?c.borderL:c.border}`,
                    borderRadius:9,padding:"10px 4px",textAlign:"center",
                  }}>
                    <div style={{color:c.dim,fontSize:10,fontWeight:700,letterSpacing:.5}}>{d}</div>
                    <div style={{margin:"7px 0",display:"flex",justifyContent:"center",alignItems:"center",height:20}}>
                      {done
                        ? <div style={{width:20,height:20,borderRadius:"50%",background:c.green,display:"flex",alignItems:"center",justifyContent:"center"}}><Check size={11} color="#0A0A0A" strokeWidth={2.5}/></div>
                        : r ? <Dumbbell size={16} color={c.green} opacity={.6}/>
                        : <div style={{width:4,height:4,borderRadius:"50%",background:c.border}}/>
                      }
                    </div>
                    {r&&<div style={{color:done?c.green:c.dim,fontSize:8,fontWeight:700,textTransform:"uppercase",letterSpacing:.5}}>{r.name}</div>}
                  </div>
                );
              })}
            </div>

            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {myRoutines.map(r=>{
                const done=completed[r.id];
                const log=sessionLogs[r.id];
                const meta=sessionMeta[r.id];
                const totalVol=log?calcVol(log):0;
                const bestByEx=log?Object.fromEntries(Object.entries(log).map(([k,sets])=>[k,Math.max(...sets.map(s=>parseFloat(s.kg)||0))])):{}; 
                return (
                  <div key={r.id} style={{background:c.card,borderRadius:12,border:`1px solid ${done?c.green+"33":c.border}`,overflow:"hidden"}}>
                    <div style={{padding:"14px 20px",borderBottom:`1px solid ${c.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",background:done?c.greenBg:"transparent"}}>
                      <div style={{display:"flex",alignItems:"center",gap:10}}>
                        <div style={{width:7,height:7,borderRadius:"50%",background:done?c.green:c.dim,boxShadow:done?`0 0 8px ${c.green}77`:"none"}}/>
                        <div>
                          <div style={{color:c.text,fontWeight:700,fontSize:14}}>{r.fullName||r.name}</div>
                          <div style={{color:c.sub,fontSize:12,marginTop:1}}>{r.day} · {r.exercises.length} ejercicios</div>
                        </div>
                      </div>
                      <div style={{display:"flex",alignItems:"center",gap:12}}>
                        {done&&meta&&(
                          <div style={{textAlign:"right"}}>
                            <div style={{color:c.green,fontSize:12,fontWeight:700}}>{totalVol.toLocaleString()} kg</div>
                            <div style={{color:c.dim,fontSize:11}}>TSS <strong style={{color:c.text}}>{meta.tss}</strong> · RPE {meta.rpe}</div>
                          </div>
                        )}
                        <Btn outline={done} onClick={()=>setActiveSession(r)} small>
                          {done?<><ClipboardList size={12}/>Editar</>:<><Play size={12}/>Iniciar</>}
                        </Btn>
                      </div>
                    </div>
                    <div style={{padding:"12px 20px 14px"}}>
                      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(176px,1fr))",gap:8}}>
                        {r.exercises.map(ex=>{
                          const info=exInfo(ex);
                          const best=bestByEx[ex.exId];
                          return (
                            <div key={ex.exId} style={{background:c.surface,borderRadius:7,padding:"10px 12px",borderLeft:`2px solid ${c.green}33`}}>
                              <div style={{color:c.text,fontSize:12,fontWeight:600}}>{info.name}</div>
                              <div style={{color:c.sub,fontSize:11,marginTop:2}}>{ex.sets}×{ex.reps} · RIR {ex.rir}</div>
                              {ex.notes&&<div style={{color:c.green,fontSize:10,marginTop:2}}>{ex.notes}</div>}
                              {best>0&&(
                                <div style={{color:c.green,fontSize:11,fontWeight:700,marginTop:6,display:"flex",alignItems:"center",gap:3}}>
                                  <Award size={10}/>{best} kg
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── HISTORIAL ── */}
        {tab==="history"&&(
          <div>
            <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,marginBottom:4}}>Historial</h2>
            <p style={{color:c.sub,fontSize:13,marginBottom:22}}>Registro de pesos y TSS por sesión.</p>
            {Object.keys(sessionLogs).length===0&&(
              <div style={{color:c.dim,fontSize:13,padding:"10px 0"}}>Aún no has registrado sesiones.</div>
            )}
            {Object.entries(sessionLogs).map(([rId,log])=>{
              const routine=myRoutines.find(r=>r.id===rId);
              const meta=sessionMeta[rId];
              if(!routine) return null;
              const exLookup=Object.fromEntries((routine.exercises||[]).map(e=>[e.exId,e]));
              return (
                <div key={rId} style={{background:c.card,borderRadius:12,border:`1px solid ${c.border}`,marginBottom:12,overflow:"hidden"}}>
                  <div style={{padding:"12px 18px",borderBottom:`1px solid ${c.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",background:c.surface}}>
                    <div style={{display:"flex",alignItems:"center",gap:8}}>
                      <div style={{width:6,height:6,borderRadius:"50%",background:c.green}}/>
                      <span style={{color:c.text,fontWeight:700,fontSize:13}}>{routine.fullName||routine.name}</span>
                      <span style={{color:c.dim,fontSize:11}}>· {meta?.date||"—"}</span>
                    </div>
                    {meta&&(
                      <div style={{display:"flex",gap:12,alignItems:"center"}}>
                        <span style={{color:c.dim,fontSize:11}}>RPE <strong style={{color:c.text}}>{meta.rpe}</strong></span>
                        <span style={{color:c.dim,fontSize:11}}>Vol <strong style={{color:c.text}}>{calcVol(log).toLocaleString()} kg</strong></span>
                        <div style={{background:c.greenBg,border:`1px solid ${c.greenBd}`,borderRadius:5,padding:"3px 10px"}}>
                          <span style={{color:c.green,fontSize:11,fontWeight:700}}>TSS {meta.tss}</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div style={{padding:"12px 18px"}}>
                    {Object.entries(log).map(([exId,sets])=>{
                      const info=exInfo(exLookup[exId]||{exId});
                      const exVol=sets.reduce((s,r)=>s+(parseFloat(r.kg)||0)*(parseInt(r.reps)||0),0);
                      const best=Math.max(...sets.map(s=>parseFloat(s.kg)||0));
                      return (
                        <div key={exId} style={{marginBottom:12}}>
                          <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
                            <span style={{color:c.text,fontWeight:600,fontSize:13}}>{info.name}</span>
                            <span style={{color:c.green,fontSize:11,fontWeight:700,display:"flex",alignItems:"center",gap:4}}>
                              {exVol.toLocaleString()} kg · <Award size={10}/>mejor {best} kg
                            </span>
                          </div>
                          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4}}>
                            {["Set","Peso","Reps","Vol."].map(h=><div key={h} style={{color:c.dim,fontSize:9,fontWeight:700,textTransform:"uppercase",letterSpacing:.5}}>{h}</div>)}
                            {sets.map((s,si)=>[
                              <div key={`s${si}`} style={{color:c.sub,fontSize:12}}>{s.set}</div>,
                              <div key={`k${si}`} style={{color:c.text,fontSize:12,fontWeight:600}}>{s.kg||"—"} kg</div>,
                              <div key={`r${si}`} style={{color:c.text,fontSize:12}}>{s.reps||"—"}</div>,
                              <div key={`v${si}`} style={{color:c.green,fontSize:12}}>{s.kg&&s.reps?(parseFloat(s.kg)*parseInt(s.reps)).toLocaleString():"—"}</div>,
                            ])}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── PMC ── */}
        {tab==="pmc"&&(
          <div>
            <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,marginBottom:4}}>Rendimiento</h2>
            <div style={{background:c.greenBg,border:`1px solid ${c.greenBd}`,borderRadius:8,padding:"9px 14px",marginBottom:20,display:"flex",gap:8,alignItems:"center"}}>
              <Zap size={13} color={c.green}/>
              <span style={{color:c.sub,fontSize:12}}><strong style={{color:c.green}}>TSS = Volumen × RPE / 840</strong> — Cada sesión guardada actualiza tu PMC en tiempo real.</span>
            </div>
            <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"repeat(3,1fr)",gap:10,marginBottom:18}}>
              {[
                {label:"Fitness",sub:"CTL · 42 días",value:last.ctl,color:c.green,icon:<TrendingUp size={16} color={c.green}/>},
                {label:"Fatiga", sub:"ATL · 7 días", value:last.atl,color:c.red,  icon:<Flame size={16} color={c.red}/>},
                {label:"Forma",  sub:"CTL − ATL",    value:(last.tsb>0?"+":"")+last.tsb,color:tsbS.c,icon:<Zap size={16} color={tsbS.c}/>},
              ].map((m,i)=>(
                <div key={i} style={{background:c.card,borderRadius:10,padding:"14px 16px",border:`1px solid ${i===0?c.green+"33":c.border}`}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                    <div>
                      <div style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8}}>{m.label}</div>
                      <div style={{color:c.dim,fontSize:10,marginTop:1}}>{m.sub}</div>
                    </div>
                    {m.icon}
                  </div>
                  <div style={{color:m.color,fontSize:28,fontWeight:800,marginTop:8,letterSpacing:-.5}}>{m.value}</div>
                </div>
              ))}
            </div>
            <div style={{background:c.card,borderRadius:12,padding:20,border:`1px solid ${c.border}`,marginBottom:10}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
                <span style={{color:c.text,fontWeight:700,fontSize:13}}>PMC — 6 semanas</span>
                <div style={{display:"flex",gap:14}}>
                  {[{col:c.green,l:"Fitness CTL"},{col:c.red,l:"Fatiga ATL"},{col:c.yellow,l:"Forma TSB"}].map((x,i)=>(
                    <div key={i} style={{display:"flex",alignItems:"center",gap:4}}>
                      <div style={{width:14,height:2,background:x.col,borderRadius:1}}/>
                      <span style={{color:c.dim,fontSize:10}}>{x.l}</span>
                    </div>
                  ))}
                </div>
              </div>
              <PMCChart data={pmcData.slice(-42)} height={120}/>
              <div style={{display:"flex",justifyContent:"space-between",marginTop:5}}>
                {[0,10,20,30,41].map(i=><span key={i} style={{color:c.dim,fontSize:9}}>{pmcData.slice(-42)[i]?.date}</span>)}
              </div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:mob?"repeat(2,1fr)":"repeat(4,1fr)",gap:6}}>
              {[
                {r:"TSB > +10",label:"Descansado",  d:"Fitness decrece",   col:c.greenL},
                {r:"−10 a +10",label:"Equilibrio",  d:"Zona de transición",col:c.yellow},
                {r:"−10 a −30",label:"Zona óptima", d:"Adaptación ideal",  col:c.green},
                {r:"< −30",    label:"Sobrecarga",  d:"Riesgo de lesión",  col:c.red},
              ].map((z,i)=>(
                <div key={i} style={{background:c.surface,borderRadius:7,padding:"10px 12px",borderLeft:`2px solid ${z.col}`}}>
                  <div style={{color:z.col,fontSize:9,fontWeight:700,letterSpacing:.5}}>{z.r}</div>
                  <div style={{color:c.text,fontSize:11,fontWeight:600,marginTop:2}}>{z.label}</div>
                  <div style={{color:c.dim,fontSize:10,marginTop:1}}>{z.d}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
      {activeSession&&<SessionLogger routine={activeSession} savedLog={sessionLogs[activeSession.id]} onSave={saveSession} onClose={()=>setActiveSession(null)} videoMap={videoMap}/>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// COACH APP
// ═══════════════════════════════════════════════════════════════════════════════
function CoachApp({ onLogout }) {
  const [tab,setTab]=useState("clients");
  const mob=useIsMobile();
  const [selClient,setSelClient]=useState(null);   // id (uuid) del alumno seleccionado
  const [editId,setEditId]=useState(null);
  const [showAddEx,setShowAddEx]=useState(false);
  const [showNewR,setShowNewR]=useState(false);
  const [newEx,setNewEx]=useState({exId:"squat",sets:3,reps:"8-10",rir:2,notes:""});
  const [newR,setNewR]=useState({name:"",day:"Lunes",athleteId:""});

  const [videoMap,reloadVideos]=useExerciseVideos();

  // ── Ejercicios propios (se suman a los 10 base del catálogo) ──
  const [customEx,setCustomEx]=useState([]);
  const reloadEx=()=>listMyExercises().then(setCustomEx).catch(()=>{});
  const allExercises=useMemo(()=>[
    ...EXERCISES_DB,
    ...customEx.map(e=>({id:e.id,name:e.name,muscle:e.muscle||"General",videoId:null,custom:true})),
  ],[customEx]);
  const exAll=id=>allExercises.find(e=>e.id===id)||exById(id);

  // ── Alumnos + invitaciones + sesiones (para el PMC real) ──
  const [athletes,setAthletes]=useState([]);
  const [athInvites,setAthInvites]=useState([]);
  const [allSessions,setAllSessions]=useState([]);
  const [loadingAth,setLoadingAth]=useState(false);
  const [athNote,setAthNote]=useState("");
  const [genAth,setGenAth]=useState(false);
  const [athLink,setAthLink]=useState(null);
  const [copiedAth,setCopiedAth]=useState(null);
  const linkFor=token=>`${window.location.origin}${window.location.pathname}?invite=${token}`;
  const loadAthletes=async()=>{ setLoadingAth(true); try{ const [a,inv,sess]=await Promise.all([listMyAthletes(),listMyAthleteInvites(),listSessions()]); setAthletes(a); setAthInvites(inv); setAllSessions(sess); }catch{/* ignore */} finally{ setLoadingAth(false); } };
  const genAthlete=async()=>{ setGenAth(true); try{ const t=await createAthleteInvite(athNote.trim()); setAthLink(linkFor(t)); setAthNote(""); await loadAthletes(); }catch(e){ alert(e.message); } finally{ setGenAth(false); } };
  const copyA=async(text,id)=>{ try{ await navigator.clipboard.writeText(text); setCopiedAth(id); setTimeout(()=>setCopiedAth(x=>x===id?null:x),1600); }catch{/* ignore */} };
  const athName=id=>{ const a=athletes.find(x=>x.id===id); return a?(a.full_name||a.email||"Alumno"):"Alumno"; };

  // ── Rutinas reales (asignadas por este entrenador) ──
  const [routines,setRoutines]=useState([]);
  const reloadRoutines=()=>listCoachRoutines().then(setRoutines).catch(()=>{});
  useEffect(()=>{ reloadEx(); reloadRoutines(); loadAthletes(); },[]);

  const addEx=async()=>{
    const r=routines.find(x=>x.id===editId); if(!r)return;
    const info=exAll(newEx.exId)||{};
    const item={exId:newEx.exId,name:info.name||"Ejercicio",muscle:info.muscle||"",sets:+newEx.sets,reps:newEx.reps,rir:+newEx.rir,notes:newEx.notes};
    try{ await updateRoutineExercises(editId,[...(r.exercises||[]),item]); await reloadRoutines(); }catch(e){ alert(e.message); }
    setShowAddEx(false); setNewEx({exId:"squat",sets:3,reps:"8-10",rir:2,notes:""});
  };
  const delEx=async(rId,exId)=>{
    const r=routines.find(x=>x.id===rId); if(!r)return;
    try{ await updateRoutineExercises(rId,(r.exercises||[]).filter(e=>e.exId!==exId)); await reloadRoutines(); }catch(e){ alert(e.message); }
  };
  const createR=async()=>{
    if(!newR.name.trim()||!newR.athleteId) return;
    try{ await createRoutine(newR.athleteId,newR.name.trim(),newR.day); await reloadRoutines(); }catch(e){ alert(e.message); }
    setShowNewR(false); setNewR({name:"",day:"Lunes",athleteId:""});
  };
  const removeRoutine=async(id)=>{ try{ await deleteRoutine(id); await reloadRoutines(); }catch(e){ alert(e.message); } };

  const navItems=[
    {id:"clients", icon:<Users size={14}/>,        label:"Alumnos"},
    {id:"routines",icon:<ClipboardList size={14}/>,label:"Rutinas"},
    {id:"videos",  icon:<Video size={14}/>,        label:"Videos"},
    {id:"pmc",     icon:<BarChart2 size={14}/>,    label:"PMC Atletas"},
  ];

  const footer=(
    <>
      <div style={{color:c.text,fontSize:12,fontWeight:600,marginBottom:1}}>Tu gimnasio</div>
      <div style={{color:c.sub,fontSize:11,marginBottom:10}}>{athletes.length} alumno{athletes.length===1?"":"s"}</div>
      <button onClick={onLogout} style={{width:"100%",background:"none",border:`1px solid ${c.border}`,borderRadius:6,padding:"6px",color:c.dim,fontSize:11,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
        <ArrowLeft size={12}/>Salir
      </button>
    </>
  );

  return (
    <div style={{display:"flex",flexDirection:mob?"column":"row",minHeight:"100vh",background:c.bg,fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",color:c.text}}>
      <Sidebar isCoach tab={tab} setTab={setTab} navItems={navItems} footer={footer}/>
      <main style={{flex:1,padding:mob?"18px 14px 60px":"30px 36px",overflowY:"auto"}}>

        {tab==="clients"&&(
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
              <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,margin:0}}>Mis alumnos</h2>
              <Btn outline small onClick={loadAthletes}><RefreshCw size={12}/>Actualizar</Btn>
            </div>
            <p style={{color:c.sub,fontSize:13,marginBottom:20}}>Genera un enlace, mándaselo a tu alumno y, cuando se registre, aparecerá aquí automáticamente. Cada enlace sirve una sola vez.</p>

            {/* Generar enlace de alumno */}
            <div style={{background:c.card,borderRadius:12,border:`1px solid ${c.green}33`,padding:18,marginBottom:18}}>
              <div style={{color:c.text,fontWeight:700,fontSize:13,marginBottom:12,display:"flex",alignItems:"center",gap:7}}><Link2 size={14} color={c.green}/>Nuevo enlace de alumno</div>
              <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr auto",gap:8,alignItems:"end"}}>
                <div>
                  <label style={{color:c.dim,fontSize:10,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:.5}}>Nombre del alumno <span style={{textTransform:"none",letterSpacing:0}}>(opcional)</span></label>
                  <input placeholder="Ej: Carlos Ramírez" value={athNote} onChange={e=>setAthNote(e.target.value)} style={INP}/>
                </div>
                <Btn small onClick={genAthlete} disabled={genAth}>{genAth?"Generando…":<><Plus size={13}/>Generar enlace</>}</Btn>
              </div>
              {athLink&&(
                <div style={{marginTop:14,background:c.greenBg,border:`1px solid ${c.greenBd}`,borderRadius:8,padding:"10px 12px"}}>
                  <div style={{color:c.green,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.5,marginBottom:6}}>Enlace creado — mándaselo a tu alumno</div>
                  <div style={{display:"flex",gap:8,alignItems:"center",flexDirection:mob?"column":"row"}}>
                    <input readOnly value={athLink} onFocus={e=>e.target.select()} style={{...INP,fontSize:12}}/>
                    <Btn small onClick={()=>copyA(athLink,"last")}>{copiedAth==="last"?<><Check size={13}/>Copiado</>:<><Copy size={13}/>Copiar</>}</Btn>
                  </div>
                </div>
              )}
            </div>

            {/* Enlaces de alumno activos (aún sin usar) */}
            {athInvites.filter(i=>!i.used_by).length>0&&(
              <div style={{marginBottom:18}}>
                <div style={{color:c.dim,fontSize:11,fontWeight:700,textTransform:"uppercase",letterSpacing:.6,marginBottom:8}}>Enlaces pendientes</div>
                <div style={{display:"flex",flexDirection:"column",gap:6}}>
                  {athInvites.filter(i=>!i.used_by).map(inv=>(
                    <div key={inv.token} style={{background:c.card,border:`1px solid ${c.border}`,borderRadius:8,padding:"10px 14px",display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}>
                      <span style={{color:c.text,fontSize:12}}>{inv.note||"Alumno sin nombre"}</span>
                      <button onClick={()=>copyA(linkFor(inv.token),inv.token)} style={{background:copiedAth===inv.token?c.greenBg:"none",border:`1px solid ${copiedAth===inv.token?c.green:c.border}`,borderRadius:6,padding:"6px 12px",color:copiedAth===inv.token?c.green:c.sub,fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5,whiteSpace:"nowrap"}}>{copiedAth===inv.token?<><Check size={11}/>Copiado</>:<><Copy size={11}/>Copiar enlace</>}</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Lista de alumnos registrados */}
            <div style={{color:c.dim,fontSize:11,fontWeight:700,textTransform:"uppercase",letterSpacing:.6,marginBottom:8}}>Registrados ({athletes.length})</div>
            {loadingAth&&<div style={{color:c.dim,fontSize:12,padding:"10px 0"}}>Cargando…</div>}
            {!loadingAth&&athletes.length===0&&(
              <div style={{background:c.card,border:`1px dashed ${c.border}`,borderRadius:12,padding:"26px 20px",textAlign:"center"}}>
                <Users size={24} color={c.dim} style={{marginBottom:10}}/>
                <div style={{color:c.text,fontWeight:700,fontSize:14,marginBottom:4}}>Aún no tienes alumnos</div>
                <div style={{color:c.sub,fontSize:12}}>Genera un enlace arriba y compártelo para que se registren.</div>
              </div>
            )}
            <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"repeat(3,1fr)",gap:12}}>
              {athletes.map(a=>{
                const nm=a.full_name||"Alumno";
                const ini=nm.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase();
                return (
                  <div key={a.id} style={{background:c.card,borderRadius:12,border:`1px solid ${c.border}`,padding:"16px 18px"}}>
                    <div style={{display:"flex",gap:12,alignItems:"center"}}>
                      <Avatar initials={ini} size={38}/>
                      <div style={{minWidth:0}}>
                        <div style={{color:c.text,fontWeight:700,fontSize:14}}>{nm}</div>
                        <div style={{color:c.sub,fontSize:11,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{a.email}</div>
                        <div style={{color:c.dim,fontSize:11,marginTop:2}}>{routines.filter(r=>r.athlete_id===a.id).length} rutinas · desde {new Date(a.created_at).toLocaleDateString("es-MX",{day:"numeric",month:"short"})}</div>
                      </div>
                    </div>
                    <button onClick={()=>{setSelClient(a.id);setNewR(p=>({...p,athleteId:a.id}));setTab("routines");}} style={{marginTop:12,width:"100%",background:"none",border:`1px solid ${c.green}44`,borderRadius:7,padding:"8px",color:c.green,fontWeight:600,fontSize:12,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>Ver rutinas</button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab==="routines"&&(
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
              <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,margin:0}}>Rutinas</h2>
              <Btn onClick={()=>setShowNewR(true)} small><Plus size={13}/>Nueva</Btn>
            </div>
            <p style={{color:c.sub,fontSize:13,marginBottom:16}}>Crea rutinas y asígnalas a un alumno. Él las verá en su teléfono y registrará sus sesiones.</p>
            {athletes.length===0&&(
              <div style={{background:c.card,border:`1px dashed ${c.border}`,borderRadius:10,padding:"14px 16px",marginBottom:14,color:c.sub,fontSize:12}}>
                Primero registra alumnos (pestaña <strong style={{color:c.text}}>Alumnos</strong>) para poder asignarles rutinas.
              </div>
            )}
            <div style={{display:"flex",gap:6,marginBottom:16,flexWrap:"wrap"}}>
              {[{id:null,name:"Todos"},...athletes.map(a=>({id:a.id,name:(a.full_name||a.email||"Alumno").split(" ")[0]}))].map(f=>(
                <button key={f.id??'all'} onClick={()=>setSelClient(f.id)} style={{
                  background:selClient===f.id?c.greenBg:"none",border:`1px solid ${selClient===f.id?c.green:c.border}`,
                  borderRadius:6,padding:"5px 12px",color:selClient===f.id?c.green:c.sub,
                  fontSize:11,cursor:"pointer",fontWeight:600,fontFamily:"inherit"
                }}>{f.name}</button>
              ))}
            </div>

            {showNewR&&(
              <div style={{background:c.card,borderRadius:10,border:`1px solid ${c.green}33`,padding:18,marginBottom:14}}>
                <div style={{color:c.text,fontWeight:700,fontSize:13,marginBottom:12}}>Nueva rutina</div>
                <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"2fr 1fr 1fr auto",gap:8,alignItems:"end"}}>
                  <div>
                    <label style={{color:c.dim,fontSize:10,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:.5}}>Nombre</label>
                    <input placeholder="Ej: Push A" value={newR.name} onChange={e=>setNewR(p=>({...p,name:e.target.value}))} style={INP}/>
                  </div>
                  <div>
                    <label style={{color:c.dim,fontSize:10,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:.5}}>Día</label>
                    <select value={newR.day} onChange={e=>setNewR(p=>({...p,day:e.target.value}))} style={INP}>{DAYS.map(d=><option key={d}>{d}</option>)}</select>
                  </div>
                  <div>
                    <label style={{color:c.dim,fontSize:10,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:.5}}>Alumno</label>
                    <select value={newR.athleteId} onChange={e=>setNewR(p=>({...p,athleteId:e.target.value}))} style={INP}>
                      <option value="">Elegir…</option>
                      {athletes.map(a=><option key={a.id} value={a.id}>{a.full_name||a.email}</option>)}
                    </select>
                  </div>
                  <Btn onClick={createR} small disabled={!newR.name.trim()||!newR.athleteId}>Crear</Btn>
                </div>
                <button onClick={()=>setShowNewR(false)} style={{marginTop:8,background:"none",border:"none",color:c.dim,fontSize:11,cursor:"pointer",fontFamily:"inherit"}}>Cancelar</button>
              </div>
            )}

            {routines.length===0&&athletes.length>0&&(
              <div style={{color:c.dim,fontSize:13,padding:"6px 0 14px"}}>Aún no has creado rutinas. Pulsa “Nueva”.</div>
            )}
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              {routines.filter(r=>!selClient||r.athlete_id===selClient).map(r=>{
                const editing=editId===r.id;
                return (
                  <div key={r.id} style={{background:c.card,borderRadius:10,border:`1px solid ${editing?c.green+"44":c.border}`}}>
                    <div style={{padding:"12px 18px",borderBottom:`1px solid ${c.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,background:editing?c.greenBg:undefined}}>
                      <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                        <div style={{width:6,height:6,borderRadius:"50%",background:editing?c.green:c.dim,boxShadow:editing?`0 0 6px ${c.green}`:""}}/>
                        <span style={{color:c.text,fontWeight:700,fontSize:13}}>{r.name}</span>
                        <span style={{color:c.sub,fontSize:11}}>{r.day}</span>
                        <span style={{background:c.greenBg,color:c.green,fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:600}}>{athName(r.athlete_id).split(" ")[0]}</span>
                      </div>
                      <div style={{display:"flex",gap:6,alignItems:"center"}}>
                        <button onClick={()=>setEditId(editing?null:r.id)} style={{
                          background:editing?c.greenBg:"none",border:`1px solid ${editing?c.green:c.border}`,
                          borderRadius:6,padding:"5px 12px",color:editing?c.green:c.sub,
                          fontSize:11,cursor:"pointer",fontWeight:700,fontFamily:"inherit",
                          display:"flex",alignItems:"center",gap:5
                        }}>{editing?<><Check size={11}/>Listo</>:"Editar"}</button>
                        <button onClick={()=>{ if(confirm("¿Eliminar esta rutina?")) removeRoutine(r.id); }} title="Eliminar rutina" style={{background:"none",border:`1px solid ${c.red}44`,borderRadius:6,padding:"5px 9px",color:c.red,fontSize:11,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center"}}><Trash2 size={12}/></button>
                      </div>
                    </div>
                    <div style={{padding:"10px 18px"}}>
                      {(r.exercises||[]).length===0&&<div style={{color:c.dim,fontSize:12,textAlign:"center",padding:"8px 0"}}>Sin ejercicios — pulsa Editar para añadir</div>}
                      {(r.exercises||[]).map(ex=>{
                        const info=exAll(ex.exId)||{name:"(ejercicio)",muscle:""};
                        return (
                          <div key={ex.exId} style={{display:"flex",alignItems:"center",gap:10,padding:"7px 0",borderBottom:`1px solid ${c.border}`}}>
                            <div style={{flex:1}}>
                              <span style={{color:c.text,fontSize:12,fontWeight:600}}>{info.name}</span>
                              <span style={{color:c.sub,fontSize:11,marginLeft:8}}>{ex.sets}×{ex.reps} · RIR {ex.rir}</span>
                              {ex.notes&&<span style={{color:c.green,fontSize:10,marginLeft:8}}>{ex.notes}</span>}
                            </div>
                            <div style={{display:"flex",gap:6,alignItems:"center"}}>
                              <span style={{background:c.surface,borderRadius:4,padding:"2px 8px",color:c.dim,fontSize:10,display:"flex",alignItems:"center",gap:3}}><Dumbbell size={8}/>{info.muscle||"—"}</span>
                              {editing&&<button onClick={()=>delEx(r.id,ex.exId)} style={{background:"none",border:`1px solid ${c.red}44`,borderRadius:5,padding:"3px 8px",color:c.red,fontSize:10,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:3}}><Minus size={9}/>Quitar</button>}
                            </div>
                          </div>
                        );
                      })}
                      {editing&&!showAddEx&&(
                        <button onClick={()=>setShowAddEx(true)} style={{marginTop:10,background:"none",border:`1px dashed ${c.green}44`,borderRadius:7,padding:"7px 14px",color:c.green,fontSize:11,cursor:"pointer",fontWeight:600,fontFamily:"inherit",display:"flex",alignItems:"center",gap:5}}>
                          <Plus size={12}/>Añadir ejercicio
                        </button>
                      )}
                      {editing&&showAddEx&&(
                        <div style={{marginTop:10,background:c.surface,borderRadius:8,padding:14,border:`1px solid ${c.border}`}}>
                          <div style={{color:c.text,fontWeight:600,marginBottom:10,fontSize:12}}>Nuevo ejercicio</div>
                          <div style={{display:"grid",gridTemplateColumns:mob?"1fr 1fr":"2fr 55px 75px 55px 1fr",gap:6,marginBottom:8}}>
                            <select value={newEx.exId} onChange={e=>setNewEx(p=>({...p,exId:e.target.value}))} style={INP}>{allExercises.map(e=><option key={e.id} value={e.id}>{e.name} ({e.muscle})</option>)}</select>
                            <input type="number" placeholder="Sets" value={newEx.sets} onChange={e=>setNewEx(p=>({...p,sets:e.target.value}))} style={INP}/>
                            <input placeholder="Reps" value={newEx.reps} onChange={e=>setNewEx(p=>({...p,reps:e.target.value}))} style={INP}/>
                            <input type="number" placeholder="RIR" value={newEx.rir} onChange={e=>setNewEx(p=>({...p,rir:e.target.value}))} style={INP}/>
                            <input placeholder="Nota al atleta" value={newEx.notes} onChange={e=>setNewEx(p=>({...p,notes:e.target.value}))} style={INP}/>
                          </div>
                          <div style={{color:c.dim,fontSize:10,marginBottom:8}}>{exAll(newEx.exId)?.videoId?<>Video base incluido</>:<span style={{color:c.green}}>Configura su video en la pestaña “Videos”</span>}</div>
                          <div style={{display:"flex",gap:6}}>
                            <Btn onClick={addEx} small><Check size={11}/>Añadir</Btn>
                            <Btn outline onClick={()=>setShowAddEx(false)} small>Cancelar</Btn>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab==="videos"&&<VideoManager videoMap={videoMap} reload={reloadVideos} exercises={allExercises} reloadEx={reloadEx}/>}

        {tab==="pmc"&&(
          <div>
            <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,marginBottom:4}}>PMC Atletas</h2>
            <div style={{background:c.greenBg,border:`1px solid ${c.greenBd}`,borderRadius:8,padding:"9px 14px",marginBottom:20,display:"flex",gap:8,alignItems:"center"}}>
              <Zap size={13} color={c.green}/>
              <span style={{color:c.sub,fontSize:12}}><strong style={{color:c.green}}>TSS = Volumen × RPE / 840</strong> — Se actualiza cada vez que un atleta guarda su sesión.</span>
            </div>
            {athletes.length===0&&(
              <div style={{color:c.dim,fontSize:13,padding:"6px 0"}}>Aún no tienes alumnos. Sus métricas aparecerán aquí cuando registren sesiones.</div>
            )}
            {athletes.map(a=>{
              const hist=sessionsToHistory(allSessions.filter(s=>s.athlete_id===a.id));
              const hasData=hist.length>0;
              const pmc=buildPMC(hist);
              const lp=pmc[pmc.length-1];
              const ts=tsbState(lp.tsb);
              const nm=a.full_name||a.email||"Alumno";
              const ini=nm.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase();
              return (
                <div key={a.id} style={{background:c.card,borderRadius:12,border:`1px solid ${c.border}`,marginBottom:10,overflow:"hidden"}}>
                  <div style={{padding:"12px 20px",borderBottom:`1px solid ${c.border}`,display:"flex",justifyContent:"space-between",alignItems:mob?"flex-start":"center",flexDirection:mob?"column":"row",gap:12,background:c.surface}}>
                    <div style={{display:"flex",gap:10,alignItems:"center"}}>
                      <Avatar initials={ini} size={30}/>
                      <div style={{minWidth:0}}>
                        <div style={{color:c.text,fontWeight:700,fontSize:13}}>{nm}</div>
                        <div style={{color:c.sub,fontSize:11}}>{a.email}</div>
                      </div>
                    </div>
                    <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
                      {[{l:"Fitness",v:lp.ctl,col:c.green},{l:"Fatiga",v:lp.atl,col:c.red},{l:"Forma",v:(lp.tsb>0?"+":"")+lp.tsb,col:ts.c}].map((m,i)=>(
                        <div key={i} style={{background:c.card,borderRadius:7,padding:"6px 12px",textAlign:"center",minWidth:66,border:`1px solid ${i===0?c.green+"33":c.border}`}}>
                          <div style={{color:c.dim,fontSize:9,textTransform:"uppercase",letterSpacing:.4}}>{m.l}</div>
                          <div style={{color:m.col,fontSize:16,fontWeight:800,marginTop:1}}>{m.v}</div>
                        </div>
                      ))}
                      <div style={{background:c.greenBg,border:`1px solid ${c.greenBd}`,borderRadius:7,padding:"6px 12px"}}>
                        <span style={{color:ts.c,fontSize:11,fontWeight:600}}>{ts.l}</span>
                      </div>
                    </div>
                  </div>
                  <div style={{padding:"14px 20px"}}>
                    {hasData?<PMCChart data={pmc.slice(-42)} height={72}/>:<div style={{color:c.dim,fontSize:12,textAlign:"center",padding:"14px 0"}}>Sin sesiones registradas aún.</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADMIN APP (dueño de HITTO)
// ═══════════════════════════════════════════════════════════════════════════════
function AdminApp({ onLogout }) {
  const [tab,setTab]=useState("coaches");
  const mob=useIsMobile();
  const [coaches,setCoaches]=useState(COACHES);
  const [feeInput,setFeeInput]=useState(600);
  const [editingFee,setEditingFee]=useState(false);

  // ── Invitaciones de entrenadores ──
  const [invites,setInvites]=useState([]);
  const [loadingInv,setLoadingInv]=useState(false);
  const [invEmail,setInvEmail]=useState("");
  const [invNote,setInvNote]=useState("");
  const [creating,setCreating]=useState(false);
  const [invErr,setInvErr]=useState(null);
  const [lastLink,setLastLink]=useState(null);
  const [copied,setCopied]=useState(null);

  const inviteLink=token=>`${window.location.origin}${window.location.pathname}?invite=${token}`;
  const loadInvites=async()=>{ setLoadingInv(true); setInvErr(null); try{ setInvites(await listInvites()); }catch(e){ setInvErr(e.message); } finally{ setLoadingInv(false); } };
  useEffect(()=>{ if(tab==="invites") loadInvites(); },[tab]);
  const genInvite=async()=>{
    setCreating(true); setInvErr(null);
    try{ const token=await createInvite(invEmail.trim(),invNote.trim()); setLastLink(inviteLink(token)); setInvEmail(""); setInvNote(""); await loadInvites(); }
    catch(e){ setInvErr(e.message); }
    finally{ setCreating(false); }
  };
  const copy=async(text,id)=>{ try{ await navigator.clipboard.writeText(text); setCopied(id); setTimeout(()=>setCopied(c=>c===id?null:c),1600); }catch{ setInvErr("No se pudo copiar al portapapeles."); } };
  const inviteState=inv=> inv.used_by ? {l:"Usada",col:c.dim} : (inv.expires_at && new Date(inv.expires_at)<new Date()) ? {l:"Expirada",col:c.red} : {l:"Activa",col:c.green};

  // Aplica tarifa global a todos
  const applyFee=()=>{ setCoaches(p=>p.map(co=>({...co,fee:+feeInput}))); setEditingFee(false); };
  const togglePaid=(id)=>setCoaches(p=>p.map(co=>co.id===id?{...co,paid:!co.paid}:co));

  const totalCoaches=coaches.length;
  const totalAthletes=coaches.reduce((s,co)=>s+co.athletes,0);
  const monthlyRevenue=coaches.reduce((s,co)=>s+co.fee,0);
  const collected=coaches.filter(co=>co.paid).reduce((s,co)=>s+co.fee,0);
  const pending=monthlyRevenue-collected;
  const payingCount=coaches.filter(co=>co.paid).length;

  const navItems=[
    {id:"coaches", icon:<Users size={14}/>,     label:"Entrenadores"},
    {id:"invites", icon:<Link2 size={14}/>,     label:"Invitaciones"},
    {id:"billing", icon:<DollarSign size={14}/>,label:"Cobros"},
  ];

  const footer=(
    <>
      <div style={{display:"flex",gap:8,alignItems:"center",marginBottom:10}}>
        <div style={{width:30,height:30,borderRadius:8,background:c.greenBg,border:`1px solid ${c.greenBd}`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
          <Shield size={15} color={c.green}/>
        </div>
        <div>
          <div style={{color:c.text,fontSize:12,fontWeight:600}}>Admin HITTO</div>
          <div style={{color:c.dim,fontSize:10}}>Cuenta principal</div>
        </div>
      </div>
      <button onClick={onLogout} style={{width:"100%",background:"none",border:`1px solid ${c.border}`,borderRadius:6,padding:"6px",color:c.dim,fontSize:11,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
        <ArrowLeft size={12}/>Salir
      </button>
    </>
  );

  return (
    <div style={{display:"flex",flexDirection:mob?"column":"row",minHeight:"100vh",background:c.bg,fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",color:c.text}}>
      <Sidebar isCoach tab={tab} setTab={setTab} navItems={navItems} footer={footer}/>
      <main style={{flex:1,padding:mob?"18px 14px 60px":"30px 36px",overflowY:"auto"}}>

        {/* ── ENTRENADORES ── */}
        {tab==="coaches"&&(
          <div>
            <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,marginBottom:4}}>Entrenadores</h2>
            <p style={{color:c.sub,fontSize:13,marginBottom:22}}>Todos los entrenadores registrados en HITTO y cuántos atletas maneja cada uno.</p>

            {/* Resumen */}
            <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"repeat(3,1fr)",gap:10,marginBottom:22}}>
              {[
                {label:"Entrenadores",sub:"Cuentas activas", value:totalCoaches, icon:<Users size={16} color={c.green}/>, hl:true},
                {label:"Atletas totales",sub:"Suma de todos", value:totalAthletes, icon:<Dumbbell size={16} color={c.sub}/>},
                {label:"Promedio atletas",sub:"Por entrenador", value:(totalAthletes/totalCoaches).toFixed(1), icon:<BarChart2 size={16} color={c.sub}/>},
              ].map((m,i)=>(
                <div key={i} style={{background:c.card,borderRadius:10,padding:"14px 16px",border:`1px solid ${m.hl?c.green+"33":c.border}`}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                    <div>
                      <div style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8}}>{m.label}</div>
                      <div style={{color:c.dim,fontSize:10,marginTop:1}}>{m.sub}</div>
                    </div>
                    {m.icon}
                  </div>
                  <div style={{color:m.hl?c.green:c.text,fontSize:28,fontWeight:800,marginTop:8,letterSpacing:-.5}}>{m.value}</div>
                </div>
              ))}
            </div>

            {/* Lista */}
            <div style={{background:c.card,borderRadius:12,border:`1px solid ${c.border}`,overflowX:mob?"auto":"hidden",overflowY:"hidden"}}>
              <div style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr 1fr",minWidth:mob?560:undefined,padding:"10px 18px",background:c.surface,borderBottom:`1px solid ${c.border}`}}>
                {["Entrenador","Atletas","Cliente desde","Estado"].map(h=>(
                  <div key={h} style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8}}>{h}</div>
                ))}
              </div>
              {coaches.map((co,i)=>(
                <div key={co.id} style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr 1fr",minWidth:mob?560:undefined,padding:"12px 18px",alignItems:"center",borderBottom:i<coaches.length-1?`1px solid ${c.border}`:"none"}}>
                  <div style={{display:"flex",alignItems:"center",gap:10}}>
                    <Avatar initials={co.initials} size={32}/>
                    <div>
                      <div style={{color:c.text,fontSize:13,fontWeight:600}}>{co.name}</div>
                      <div style={{color:c.dim,fontSize:11}}>{co.email}</div>
                    </div>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:6}}>
                    <div style={{display:"flex",alignItems:"center",gap:5,background:c.greenBg,borderRadius:6,padding:"4px 10px"}}>
                      <Dumbbell size={11} color={c.green}/>
                      <span style={{color:c.green,fontSize:14,fontWeight:800}}>{co.athletes}</span>
                    </div>
                  </div>
                  <div style={{color:c.sub,fontSize:12}}>{co.since}</div>
                  <div>
                    {co.paid
                      ? <span style={{display:"inline-flex",alignItems:"center",gap:5,color:c.green,fontSize:12,fontWeight:600}}><CheckCircle2 size={13}/>Al corriente</span>
                      : <span style={{display:"inline-flex",alignItems:"center",gap:5,color:c.red,fontSize:12,fontWeight:600}}><AlertCircle size={13}/>Pago pendiente</span>
                    }
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── INVITACIONES ── */}
        {tab==="invites"&&(
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
              <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,margin:0}}>Invitaciones</h2>
              <Btn outline small onClick={loadInvites}><RefreshCw size={12}/>Actualizar</Btn>
            </div>
            <p style={{color:c.sub,fontSize:13,marginBottom:20}}>Genera un enlace único para cada entrenador. Solo quien tenga un enlace válido podrá registrarse. Cada enlace funciona una sola vez.</p>

            {/* Generador */}
            <div style={{background:c.card,borderRadius:12,border:`1px solid ${c.green}33`,padding:18,marginBottom:18}}>
              <div style={{color:c.text,fontWeight:700,fontSize:13,marginBottom:12,display:"flex",alignItems:"center",gap:7}}><Link2 size={14} color={c.green}/>Nuevo enlace de invitación</div>
              <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr 1fr auto",gap:8,alignItems:"end"}}>
                <div>
                  <label style={{color:c.dim,fontSize:10,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:.5}}>Nombre del entrenador <span style={{textTransform:"none",letterSpacing:0}}>(opcional)</span></label>
                  <input placeholder="Ej: Andrea Fuentes" value={invNote} onChange={e=>setInvNote(e.target.value)} style={INP}/>
                </div>
                <div>
                  <label style={{color:c.dim,fontSize:10,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:.5}}>Restringir a correo <span style={{textTransform:"none",letterSpacing:0}}>(opcional)</span></label>
                  <input placeholder="correo@ejemplo.com" value={invEmail} onChange={e=>setInvEmail(e.target.value)} style={INP}/>
                </div>
                <Btn small onClick={genInvite} disabled={creating}>{creating?"Generando…":<><Plus size={13}/>Generar enlace</>}</Btn>
              </div>

              {lastLink&&(
                <div style={{marginTop:14,background:c.greenBg,border:`1px solid ${c.greenBd}`,borderRadius:8,padding:"10px 12px"}}>
                  <div style={{color:c.green,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.5,marginBottom:6}}>Enlace creado — cópialo y envíaselo al entrenador</div>
                  <div style={{display:"flex",gap:8,alignItems:"center"}}>
                    <input readOnly value={lastLink} onFocus={e=>e.target.select()} style={{...INP,fontSize:12,color:c.text}}/>
                    <Btn small onClick={()=>copy(lastLink,"last")}>{copied==="last"?<><Check size={13}/>Copiado</>:<><Copy size={13}/>Copiar</>}</Btn>
                  </div>
                </div>
              )}
              {invErr&&<div style={{marginTop:12,color:c.red,fontSize:12,display:"flex",gap:6,alignItems:"center"}}><AlertCircle size={14}/>{invErr}</div>}
            </div>

            {/* Lista de invitaciones */}
            <div style={{background:c.card,borderRadius:12,border:`1px solid ${c.border}`,overflowX:mob?"auto":"hidden",overflowY:"hidden"}}>
              <div style={{display:"grid",gridTemplateColumns:"1.4fr 1.6fr 1fr auto",minWidth:mob?520:undefined,padding:"10px 18px",background:c.surface,borderBottom:`1px solid ${c.border}`}}>
                {["Entrenador / correo","Creada","Estado","Enlace"].map(h=>(
                  <div key={h} style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8}}>{h}</div>
                ))}
              </div>
              {loadingInv&&<div style={{padding:"18px",color:c.dim,fontSize:12,textAlign:"center"}}>Cargando…</div>}
              {!loadingInv&&invites.length===0&&<div style={{padding:"22px",color:c.dim,fontSize:12,textAlign:"center"}}>Aún no has generado invitaciones.</div>}
              {!loadingInv&&invites.map((inv,i)=>{
                const st=inviteState(inv);
                const active=st.l==="Activa";
                return (
                  <div key={inv.token} style={{display:"grid",gridTemplateColumns:"1.4fr 1.6fr 1fr auto",minWidth:mob?520:undefined,padding:"12px 18px",alignItems:"center",borderBottom:i<invites.length-1?`1px solid ${c.border}`:"none"}}>
                    <div>
                      <div style={{color:c.text,fontSize:13,fontWeight:600}}>{inv.note||"—"}</div>
                      <div style={{color:c.dim,fontSize:11}}>{inv.email||"cualquier correo"}</div>
                    </div>
                    <div style={{color:c.sub,fontSize:12}}>{new Date(inv.created_at).toLocaleDateString("es-MX",{day:"numeric",month:"short",year:"numeric"})}</div>
                    <div><span style={{display:"inline-flex",alignItems:"center",gap:5,color:st.col,fontSize:12,fontWeight:600}}><div style={{width:6,height:6,borderRadius:"50%",background:st.col}}/>{st.l}</span></div>
                    <div>
                      {active
                        ? <button onClick={()=>copy(inviteLink(inv.token),inv.token)} style={{background:copied===inv.token?c.greenBg:"none",border:`1px solid ${copied===inv.token?c.green:c.border}`,borderRadius:6,padding:"6px 12px",color:copied===inv.token?c.green:c.sub,fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5}}>{copied===inv.token?<><Check size={11}/>Copiado</>:<><Copy size={11}/>Copiar enlace</>}</button>
                        : <span style={{color:c.dim,fontSize:11}}>—</span>
                      }
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── COBROS ── */}
        {tab==="billing"&&(
          <div>
            <h2 style={{fontSize:20,fontWeight:800,letterSpacing:-.5,marginBottom:4}}>Cobros</h2>
            <p style={{color:c.sub,fontSize:13,marginBottom:22}}>Tarifa fija mensual por entrenador. Marca quién ya pagó este mes.</p>

            {/* Tarifa configurable */}
            <div style={{background:c.card,borderRadius:12,border:`1px solid ${c.border}`,padding:"16px 20px",marginBottom:18,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8,marginBottom:4}}>Tarifa mensual por entrenador</div>
                {editingFee
                  ? <div style={{display:"flex",alignItems:"center",gap:8}}>
                      <span style={{color:c.text,fontSize:24,fontWeight:800}}>$</span>
                      <input type="number" value={feeInput} onChange={e=>setFeeInput(e.target.value)} style={{...INP,width:120,fontSize:20,fontWeight:800,padding:"6px 10px"}}/>
                      <span style={{color:c.dim,fontSize:13}}>MXN</span>
                    </div>
                  : <div style={{color:c.text,fontSize:28,fontWeight:800,letterSpacing:-.5}}>${coaches[0]?.fee||0} <span style={{color:c.dim,fontSize:14,fontWeight:400}}>MXN / mes</span></div>
                }
              </div>
              {editingFee
                ? <div style={{display:"flex",gap:8}}>
                    <Btn onClick={applyFee} small><Check size={13}/>Aplicar a todos</Btn>
                    <Btn outline onClick={()=>setEditingFee(false)} small>Cancelar</Btn>
                  </div>
                : <Btn outline onClick={()=>{setFeeInput(coaches[0]?.fee||600);setEditingFee(true);}} small>Cambiar tarifa</Btn>
              }
            </div>

            {/* KPIs de cobro */}
            <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"repeat(3,1fr)",gap:10,marginBottom:22}}>
              <div style={{background:c.card,borderRadius:10,padding:"14px 16px",border:`1px solid ${c.green}33`}}>
                <div style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8}}>Cobrado este mes</div>
                <div style={{color:c.green,fontSize:26,fontWeight:800,marginTop:8}}>${collected.toLocaleString()}</div>
                <div style={{color:c.dim,fontSize:11,marginTop:2}}>{payingCount} de {totalCoaches} entrenadores</div>
              </div>
              <div style={{background:c.card,borderRadius:10,padding:"14px 16px",border:`1px solid ${pending>0?c.red+"33":c.border}`}}>
                <div style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8}}>Por cobrar</div>
                <div style={{color:pending>0?c.red:c.text,fontSize:26,fontWeight:800,marginTop:8}}>${pending.toLocaleString()}</div>
                <div style={{color:c.dim,fontSize:11,marginTop:2}}>{totalCoaches-payingCount} pendientes</div>
              </div>
              <div style={{background:c.card,borderRadius:10,padding:"14px 16px",border:`1px solid ${c.border}`}}>
                <div style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8}}>Total esperado</div>
                <div style={{color:c.text,fontSize:26,fontWeight:800,marginTop:8}}>${monthlyRevenue.toLocaleString()}</div>
                <div style={{color:c.dim,fontSize:11,marginTop:2}}>Ingreso mensual completo</div>
              </div>
            </div>

            {/* Tabla de cobro */}
            <div style={{background:c.card,borderRadius:12,border:`1px solid ${c.border}`,overflowX:mob?"auto":"hidden",overflowY:"hidden"}}>
              <div style={{display:"grid",gridTemplateColumns:"2fr 1fr 1.2fr 1fr 1fr",minWidth:mob?600:undefined,padding:"10px 18px",background:c.surface,borderBottom:`1px solid ${c.border}`}}>
                {["Entrenador","Cobro","Último pago","Estado","Acción"].map(h=>(
                  <div key={h} style={{color:c.dim,fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:.8}}>{h}</div>
                ))}
              </div>
              {coaches.map((co,i)=>(
                <div key={co.id} style={{display:"grid",gridTemplateColumns:"2fr 1fr 1.2fr 1fr 1fr",minWidth:mob?600:undefined,padding:"12px 18px",alignItems:"center",borderBottom:i<coaches.length-1?`1px solid ${c.border}`:"none"}}>
                  <div style={{display:"flex",alignItems:"center",gap:10}}>
                    <Avatar initials={co.initials} size={30}/>
                    <div>
                      <div style={{color:c.text,fontSize:13,fontWeight:600}}>{co.name}</div>
                      <div style={{color:c.dim,fontSize:11}}>{co.athletes} atletas</div>
                    </div>
                  </div>
                  <div style={{color:c.text,fontSize:14,fontWeight:700}}>${co.fee}</div>
                  <div style={{color:c.sub,fontSize:12}}>{co.lastPayment}</div>
                  <div>
                    {co.paid
                      ? <span style={{display:"inline-flex",alignItems:"center",gap:5,color:c.green,fontSize:12,fontWeight:600}}><CheckCircle2 size={13}/>Pagado</span>
                      : <span style={{display:"inline-flex",alignItems:"center",gap:5,color:c.red,fontSize:12,fontWeight:600}}><AlertCircle size={13}/>Debe</span>
                    }
                  </div>
                  <div>
                    <button onClick={()=>togglePaid(co.id)} style={{
                      background:co.paid?"none":c.green,
                      border:co.paid?`1px solid ${c.border}`:"none",
                      borderRadius:6,padding:"6px 12px",
                      color:co.paid?c.sub:"#0A0A0A",
                      fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit",
                    }}>{co.paid?"Marcar deuda":"Marcar pagado"}</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOGIN
// ═══════════════════════════════════════════════════════════════════════════════
function Login({ onSelect }) {
  const mob = useIsMobile();
  return (
    <div style={{minHeight:"100vh",background:c.bg,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",padding:20}}>
      {/* Hero */}
      <div style={{marginBottom:48,textAlign:"center"}}>
        <div style={{display:"flex",justifyContent:"center",marginBottom:18}}>
          <HittoIcon size={56}/>
        </div>
        <HittoWordmark size="lg"/>
        <div style={{width:28,height:2,background:c.green,borderRadius:1,margin:"14px auto 0"}}/>
        <div style={{color:c.sub,fontSize:14,marginTop:14,letterSpacing:.2}}>Donde nacen los hitos.</div>
      </div>

      <div style={{color:c.dim,fontSize:10,fontWeight:700,letterSpacing:2,textTransform:"uppercase",marginBottom:16}}>Selecciona tu rol</div>

      <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr 1fr 1fr",gap:12,width:"min(720px,100%)"}}>
        {[
          { role:"admin",  icon:<Shield size={26} color={c.green}/>,   title:"Admin",      desc:"Cuenta principal de HITTO. Controla cuántos entrenadores hay y administra los cobros mensuales.", items:["Ver entrenadores","Atletas por coach","Control de cobros"] },
          { role:"coach",  icon:<User size={26} color={c.green}/>,    title:"Entrenador", desc:"Crea rutinas con videos, asígnalas a tus atletas y monitorea su Fitness, Fatiga y Forma en tiempo real.", items:["Gestión de atletas","Crear rutinas","PMC en tiempo real"] },
          { role:"athlete",icon:<Dumbbell size={26} color={c.green}/>, title:"Atleta",     desc:"Consulta tus rutinas, registra pesos por set, ve los tutoriales y sigue tu rendimiento con PMC.",         items:["Ver rutinas asignadas","Registrar pesos","Mi rendimiento PMC"] },
        ].map(({role,icon,title,desc,items})=>(
          <button key={role} onClick={()=>onSelect(role)} style={{
            background:c.card,border:`1px solid ${c.border}`,borderRadius:14,
            padding:"26px 22px",cursor:"pointer",textAlign:"left",transition:"border .12s, background .12s",fontFamily:"inherit"
          }}
            onMouseEnter={e=>{e.currentTarget.style.border=`1px solid ${c.green}55`;e.currentTarget.style.background=c.greenBg;}}
            onMouseLeave={e=>{e.currentTarget.style.border=`1px solid ${c.border}`;e.currentTarget.style.background=c.card;}}>
            <div style={{width:44,height:44,borderRadius:10,background:c.greenBg,border:`1px solid ${c.greenBd}`,display:"flex",alignItems:"center",justifyContent:"center",marginBottom:14}}>
              {icon}
            </div>
            <div style={{color:c.text,fontSize:16,fontWeight:800,letterSpacing:-.4,marginBottom:6}}>{title}</div>
            <div style={{color:c.sub,fontSize:12,lineHeight:1.6,marginBottom:16}}>{desc}</div>
            <div style={{display:"flex",flexDirection:"column",gap:5}}>
              {items.map(item=>(
                <div key={item} style={{display:"flex",alignItems:"center",gap:7}}>
                  <div style={{width:14,height:14,borderRadius:"50%",background:c.greenBg,border:`1px solid ${c.greenBd}`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                    <Check size={8} color={c.green} strokeWidth={2.5}/>
                  </div>
                  <span style={{color:c.sub,fontSize:11}}>{item}</span>
                </div>
              ))}
            </div>
            {/* Botón entrar */}
            <div style={{marginTop:20,background:c.green,borderRadius:7,padding:"9px 0",textAlign:"center",color:"#0A0A0A",fontWeight:700,fontSize:13}}>
              Entrar →
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// AUTENTICACIÓN (Admin / Entrenador)
// ═══════════════════════════════════════════════════════════════════════════════
function AuthShell({ subtitle, onBack, children }) {
  return (
    <div style={{minHeight:"100vh",background:c.bg,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",padding:20}}>
      <div style={{display:"flex",justifyContent:"center",marginBottom:12}}><HittoIcon size={46}/></div>
      <HittoWordmark size="md"/>
      <div style={{color:c.sub,fontSize:13,margin:"10px 0 22px",textAlign:"center",maxWidth:340}}>{subtitle}</div>
      <div style={{width:"min(390px,100%)",background:c.card,border:`1px solid ${c.border}`,borderRadius:14,padding:24}}>
        {children}
      </div>
      <button onClick={onBack} style={{marginTop:18,background:"none",border:"none",color:c.dim,fontSize:12,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5}}>
        <ArrowLeft size={12}/>Volver al inicio
      </button>
    </div>
  );
}

function Field({ icon, ...props }) {
  return (
    <div style={{position:"relative",marginBottom:11}}>
      <span style={{position:"absolute",left:11,top:"50%",transform:"translateY(-50%)",display:"flex",color:c.dim}}>{icon}</span>
      <input {...props} style={{...INP,paddingLeft:34}}/>
    </div>
  );
}

function Msg({ type, children }) {
  if (!children) return null;
  const err = type === "error";
  return (
    <div style={{background:err?`${c.red}14`:c.greenBg,border:`1px solid ${err?`${c.red}44`:c.greenBd}`,color:err?c.red:c.green,borderRadius:8,padding:"9px 12px",fontSize:12,marginBottom:12,display:"flex",gap:7,alignItems:"flex-start",lineHeight:1.45}}>
      {err?<AlertCircle size={14} style={{flexShrink:0,marginTop:1}}/>:<CheckCircle2 size={14} style={{flexShrink:0,marginTop:1}}/>}
      <span>{children}</span>
    </div>
  );
}

const Tabs = ({ value, onChange, items }) => (
  <div style={{display:"flex",gap:6,marginBottom:18,background:c.surface,padding:4,borderRadius:9,border:`1px solid ${c.border}`}}>
    {items.map(it=>(
      <button key={it.id} onClick={()=>onChange(it.id)} style={{
        flex:1,padding:"8px 0",borderRadius:6,border:"none",cursor:"pointer",fontFamily:"inherit",fontWeight:700,fontSize:12,
        background:value===it.id?c.green:"transparent",color:value===it.id?"#0A0A0A":c.sub,
      }}>{it.label}</button>
    ))}
  </div>
);

function ConfigWarning({ onBack }) {
  return (
    <AuthShell subtitle="Configuración pendiente" onBack={onBack}>
      <Msg type="error">Falta conectar Supabase. Crea el archivo <strong>.env.local</strong> con tu URL y clave anon (ver SUPABASE_SETUP.md) y reinicia el servidor.</Msg>
    </AuthShell>
  );
}

// ─── Admin: registro (1ª vez) o login ────────────────────────────────────────
function AdminAuth({ onBack, onAuthed }) {
  const [exists,setExists]=useState(null);          // ¿ya hay admin?
  const [tab,setTab]=useState("login");
  const [email,setEmail]=useState("");
  const [pass,setPass]=useState("");
  const [name,setName]=useState("");
  const [err,setErr]=useState(null);
  const [busy,setBusy]=useState(false);

  useEffect(()=>{ let a=true; adminExists().then(v=>{ if(!a)return; setExists(v); setTab(v?"login":"register"); }).catch(()=>a&&setExists(false)); return ()=>{a=false;}; },[]);

  if(!supabaseConfigured) return <ConfigWarning onBack={onBack}/>;

  const submit=async()=>{
    setErr(null); setBusy(true);
    try{
      const p = tab==="register"
        ? await registerAdmin(email.trim(),pass,name.trim())
        : await login(email.trim(),pass);
      onAuthed(p);
    }catch(e){ setErr(e.message); }
    finally{ setBusy(false); }
  };

  const canRegister = exists===false;

  return (
    <AuthShell subtitle="Cuenta principal de HITTO" onBack={onBack}>
      <div style={{display:"flex",alignItems:"center",gap:9,marginBottom:16}}>
        <div style={{width:34,height:34,borderRadius:9,background:c.greenBg,border:`1px solid ${c.greenBd}`,display:"flex",alignItems:"center",justifyContent:"center"}}><Shield size={17} color={c.green}/></div>
        <div style={{color:c.text,fontWeight:800,fontSize:16}}>Administrador</div>
      </div>

      {canRegister
        ? <Tabs value={tab} onChange={setTab} items={[{id:"register",label:"Registrarme"},{id:"login",label:"Entrar"}]}/>
        : exists===true && <Msg type="ok">El administrador ya fue registrado. Solo esa cuenta puede entrar aquí.</Msg>
      }

      {tab==="register"&&canRegister&&(
        <Field icon={<User size={14}/>} placeholder="Tu nombre" value={name} onChange={e=>setName(e.target.value)}/>
      )}
      <Field icon={<Mail size={14}/>} type="email" placeholder="Correo electrónico" value={email} onChange={e=>setEmail(e.target.value)}/>
      <Field icon={<Lock size={14}/>} type="password" placeholder="Contraseña" value={pass} onChange={e=>setPass(e.target.value)} onKeyDown={e=>e.key==="Enter"&&submit()}/>

      <Msg type="error">{err}</Msg>
      <Btn full onClick={submit} disabled={busy||exists===null}>
        {busy?"Un momento…":tab==="register"?"Crear cuenta de admin":"Entrar"}
      </Btn>

      {tab==="register"&&canRegister&&(
        <div style={{color:c.dim,fontSize:11,marginTop:12,textAlign:"center",lineHeight:1.5}}>
          Eres el primer administrador. Tras registrarte, <strong style={{color:c.sub}}>nadie más</strong> podrá crear una cuenta de admin.
        </div>
      )}
    </AuthShell>
  );
}

// ─── Entrenador: login o registro con invitación ─────────────────────────────
function InviteAuth({ kind="coach", initialInvite, onBack, onAuthed }) {
  const isAthlete = kind==="athlete";
  const titulo = isAthlete ? "Alumno" : "Entrenador";
  const subt   = isAthlete ? "Acceso para alumnos" : "Acceso para entrenadores";
  const quien  = isAthlete ? "tu entrenador" : "el administrador de HITTO";

  const [tab,setTab]=useState(initialInvite?"register":"login");
  const [invite,setInvite]=useState(initialInvite||"");
  const [invState,setInvState]=useState(null);      // valid/used/expired/invalid/checking
  const [email,setEmail]=useState("");
  const [pass,setPass]=useState("");
  const [name,setName]=useState("");
  const [err,setErr]=useState(null);
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    if(tab!=="register"||!invite.trim()){ setInvState(null); return; }
    let a=true; setInvState("checking");
    inviteStatus(invite.trim()).then(s=>a&&setInvState(s)).catch(()=>a&&setInvState("invalid"));
    return ()=>{a=false;};
  },[invite,tab]);

  if(!supabaseConfigured) return <ConfigWarning onBack={onBack}/>;

  const submit=async()=>{
    setErr(null); setBusy(true);
    try{
      const p = tab==="register"
        ? await registerByInvite(email.trim(),pass,name.trim(),invite.trim())
        : await login(email.trim(),pass);
      onAuthed(p);
    }catch(e){ setErr(e.message); }
    finally{ setBusy(false); }
  };

  const invMsg={ checking:null, valid:null,
    used:"Esta invitación ya fue utilizada.",
    expired:"Esta invitación expiró.",
    invalid:`Invitación no válida. Pide un enlace nuevo a ${quien}.` }[invState];
  const canRegister = invState==="valid";

  return (
    <AuthShell subtitle={subt} onBack={onBack}>
      <div style={{display:"flex",alignItems:"center",gap:9,marginBottom:16}}>
        <div style={{width:34,height:34,borderRadius:9,background:c.greenBg,border:`1px solid ${c.greenBd}`,display:"flex",alignItems:"center",justifyContent:"center"}}>
          {isAthlete?<Dumbbell size={17} color={c.green}/>:<User size={17} color={c.green}/>}
        </div>
        <div style={{color:c.text,fontWeight:800,fontSize:16}}>{titulo}</div>
      </div>

      <Tabs value={tab} onChange={setTab} items={[{id:"login",label:"Entrar"},{id:"register",label:"Registrarme"}]}/>

      {tab==="register"&&(
        <>
          <Field icon={<Link2 size={14}/>} placeholder="Pega aquí tu enlace o código de invitación" value={invite} onChange={e=>setInvite(extractToken(e.target.value))}/>
          {invState==="checking"&&<div style={{color:c.dim,fontSize:11,margin:"-4px 0 11px",paddingLeft:2}}>Verificando invitación…</div>}
          {invState==="valid"&&<div style={{color:c.green,fontSize:11,margin:"-4px 0 11px",paddingLeft:2,display:"flex",alignItems:"center",gap:5}}><CheckCircle2 size={12}/>Invitación válida</div>}
          {invMsg&&<Msg type="error">{invMsg}</Msg>}
          {canRegister&&<Field icon={<User size={14}/>} placeholder="Tu nombre" value={name} onChange={e=>setName(e.target.value)}/>}
        </>
      )}

      {(tab==="login"||canRegister)&&(
        <>
          <Field icon={<Mail size={14}/>} type="email" placeholder="Correo electrónico" value={email} onChange={e=>setEmail(e.target.value)}/>
          <Field icon={<Lock size={14}/>} type="password" placeholder="Contraseña" value={pass} onChange={e=>setPass(e.target.value)} onKeyDown={e=>e.key==="Enter"&&submit()}/>
        </>
      )}

      <Msg type="error">{err}</Msg>

      {tab==="login"
        ? <Btn full onClick={submit} disabled={busy}>{busy?"Un momento…":"Entrar"}</Btn>
        : <Btn full onClick={submit} disabled={busy||!canRegister}>{busy?"Creando cuenta…":"Crear mi cuenta"}</Btn>
      }

      {tab==="register"&&!invite.trim()&&(
        <div style={{color:c.dim,fontSize:11,marginTop:12,textAlign:"center",lineHeight:1.5}}>
          Necesitas un enlace de invitación que te envíe {quien}.
        </div>
      )}
    </AuthShell>
  );
}

// Acepta tanto un enlace completo (…?invite=XXXX) como el código pelón.
function extractToken(value){
  const v=(value||"").trim();
  const m=v.match(/[?&]invite=([^&\s]+)/i);
  return m?decodeURIComponent(m[1]):v;
}

function Splash(){
  return (
    <div style={{minHeight:"100vh",background:c.bg,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16}}>
      <HittoIcon size={52}/>
      <div style={{color:c.dim,fontSize:12,display:"flex",alignItems:"center",gap:8}}><RefreshCw size={13} className="spin"/>Cargando…</div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROOT
// ═══════════════════════════════════════════════════════════════════════════════
export default function App() {
  const [booting,setBooting]=useState(true);
  const [profile,setProfile]=useState(null);     // perfil real (admin/coach/athlete) si hay sesión
  const [mode,setMode]=useState(null);           // tarjeta de rol elegida
  const [initialInvite,setInitialInvite]=useState(null);
  const [histories]=useState({1:buildInitHistory(),2:buildInitHistory(),3:buildInitHistory()});

  useEffect(()=>{
    let active=true;
    const inv=new URLSearchParams(window.location.search).get("invite");

    const boot=async()=>{
      if(!supabaseConfigured){ setBooting(false); return; }
      // Si llega un enlace de invitación, vamos directo al registro del rol correcto.
      if(inv){
        setInitialInvite(inv);
        const role=await inviteRole(inv).catch(()=>null);
        if(active) setMode(role==="athlete"?"athlete":"coach");
      }
      const { profile }=await getSessionAndProfile().catch(()=>({profile:null}));
      if(!active) return;
      if(profile){ setProfile(profile); setMode(profile.role); }
      setBooting(false);
    };
    boot();
    return ()=>{ active=false; };
  },[]);

  const logout=async()=>{
    await signOut();
    setProfile(null); setMode(null);
    window.history.replaceState({},"",window.location.pathname);
  };

  const onAuthed=p=>{ setProfile(p); setMode(p.role); };

  if(booting) return <Splash/>;

  // Sesión real → ruta según el perfil
  if(profile?.role==="admin")   return <AdminApp onLogout={logout}/>;
  if(profile?.role==="coach")   return <CoachApp onLogout={logout} clientTssHistories={histories}/>;
  if(profile?.role==="athlete") return <AthleteApp client={profile} onLogout={logout}/>;

  // Sin sesión
  if(!mode) return <Login onSelect={setMode}/>;
  if(mode==="admin")   return <AdminAuth onBack={()=>setMode(null)} onAuthed={onAuthed}/>;
  if(mode==="coach")   return <InviteAuth kind="coach"   initialInvite={initialInvite} onBack={()=>{setMode(null);setInitialInvite(null);}} onAuthed={onAuthed}/>;
  if(mode==="athlete") return <InviteAuth kind="athlete" initialInvite={initialInvite} onBack={()=>{setMode(null);setInitialInvite(null);}} onAuthed={onAuthed}/>;
  return <Login onSelect={setMode}/>;
}