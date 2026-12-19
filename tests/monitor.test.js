"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const {cargarCategoriasMx}=require("./test-helpers");

function crearFirebase() {
  const state = { sala: {}, pilotos: {}, campeonato:{}, avisos:{}, version: { sala: 0 }, ahora: 1000000, fallar: false, timers:[] };
  const context = {
    console, Promise, Math, JSON, Number, Object, Array, Infinity, encodeURIComponent,
    setTimeout: fn => state.timers.push(fn),
    ahoraSrv: () => state.ahora,
    mxCategoriaParticipante: p => p && p.disc || "SIN_CLASIFICAR",
    esPilotoActivo: p => !!p && p.enPista !== false && !!p.tsActivo,
    fmt: ms => ms ? (ms / 1000).toFixed(2) + "s" : "--",
    fetch: async (url, options = {}) => {
      if (state.fallar) return { ok:false, status:503 };
      const aviso = url.match(/\/sala\/avisosMaximos\/([^/]+)\.json$/);
      if (aviso && options.method === "PUT") {
        state.avisos[decodeURIComponent(aviso[1])] = JSON.parse(options.body);
        return {ok:true,status:200};
      }
      const match = url.match(/\/(sala|pilotos\/[^/]+|campeonato\/[^/]+)\.json$/);
      if (!match) throw new Error("Ruta inesperada: " + url);
      const key = match[1];
      const get = () => key === "sala" ? state.sala : key.startsWith("campeonato/") ? state.campeonato[decodeURIComponent(key.slice(11))] : state.pilotos[decodeURIComponent(key.slice(8))];
      const set = value => {
        if (key === "sala") state.sala = value;
        else if (key.startsWith("campeonato/")) state.campeonato[decodeURIComponent(key.slice(11))] = value;
        else state.pilotos[decodeURIComponent(key.slice(8))] = value;
      };
      const revision = state.version[key] || 0;
      if (!options.method) {
        const snapshot = structuredClone(get() || null);
        return { ok: true, headers: { get: () => String(revision) }, json: async () => snapshot };
      }
      if (options.headers["if-match"] !== String(revision)) return { ok: false, status: 412 };
      set(JSON.parse(options.body));
      state.version[key] = revision + 1;
      return { ok: true, status: 200 };
    }
  };
  vm.createContext(context);
  cargarCategoriasMx(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "mx-monitor.js"), "utf8"), context);
  return { state, monitor: context.mxMonitor };
}

function iniciar(env, modo = "ENTRENAMIENTO", minutos = 5, conPaso = true) {
  const p = { nombre: "Ana", dorsal: "42", tsActivo: env.state.ahora, enPista: true, ubicacion:{estado:"GPS", ts:env.state.ahora} };
  env.state.pilotos.ana = p;
  const inicio = env.state.ahora + 30000;
  const m = env.monitor.crear(inicio, minutos, modo, env.state.pilotos);
  if (conPaso) { m.inicioCrono = inicio; m.participantes.ana.tsUltimoPaso = inicio; }
  env.state.sala = { estado: "VALLA_MX", tsInicio: inicio, modoJuego: modo, duracionMin: minutos, monitor: m };
  return { inicio, id: m.id, p };
}
test("cada piloto inicia su vuelta al primer paso en todos los modos, también con salida sincronizada", async () => {
  for (const modo of ["NORMAL","ENTRENAMIENTO","VIDAS3","CAIDA10","RACHA","CONSISTENCIA","BOMBA","ELIM","REY","SUPERPOLE","RULETA"]) {
    const e=crearFirebase(),{inicio,p}=iniciar(e,modo,5,false);
    e.state.sala.monitor=e.monitor.crear(inicio,5,modo,e.state.pilotos,null,null,true);
    const id=e.state.sala.monitor.id;
    const b={nombre:"Bea",dorsal:"7",enPista:true,tsActivo:inicio};
    await e.monitor.unirse("/circuito",id,"bea",b);
    assert.equal(e.monitor.inicioCrono(e.state.sala.monitor),0,modo);
    assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,inicio-1,5000)).cambiado,false,modo);
    await e.monitor.registrar("/circuito",id,"ana",p,inicio+1000,5000);
    await e.monitor.registrar("/circuito",id,"bea",b,inicio+3000,5000);
    assert.equal(e.state.sala.monitor.participantes.ana.vueltas,0,modo);
    assert.equal(e.state.sala.monitor.participantes.bea.vueltas,0,modo);
    await e.monitor.registrar("/circuito",id,"ana",p,inicio+7000,5000);
    await e.monitor.registrar("/circuito",id,"bea",b,inicio+11000,5000);
    assert.equal(e.state.sala.monitor.participantes.ana.ultimaMs,6000,modo);
    assert.equal(e.state.sala.monitor.participantes.bea.ultimaMs,8000,modo);
  }
});
test("incidentes quedan asociados a la base de vuelta y rechazan pasos concurrentes",async()=>{
  const e=crearFirebase(),{inicio,id,p}=iniciar(e);
  e.state.ahora=inicio+6000;
  await e.monitor.marcarIncidente("/circuito",id,"ana",inicio,"caida");
  await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,5000);
  const piloto=e.state.sala.monitor.participantes.ana;
  assert.equal(piloto.incidentesRadio[String(inicio)],"caida");
  assert.equal(piloto.tiempos[0].ms,6000);
  await assert.rejects(e.monitor.marcarIncidente("/circuito",id,"ana",inicio,"trafico"),/vuelta ha cambiado/);
  e.state.pilotos.ana={nombre:"Ana",tsUltimoPaso:inicio};
  await e.monitor.marcarIncidenteAmistoso("/amistosa","ana",inicio,"trafico");
  assert.equal(e.state.pilotos.ana.incidentesRadio[String(inicio)],"trafico");
  e.state.pilotos.ana.tsUltimoPaso=inicio+6000;
  await assert.rejects(e.monitor.marcarIncidenteAmistoso("/amistosa","ana",inicio,"caida"),/vuelta ha cambiado/);
});
test("detener entrenamiento congela solo al piloto y rechaza pasos posteriores",async()=>{
  const e=crearFirebase(),{inicio,id,p}=iniciar(e);
  const otro={nombre:"Luis",dorsal:"9",tsActivo:inicio,enPista:true};
  await e.monitor.unirse("/circuito",id,"luis",otro);
  await e.monitor.registrar("/circuito",id,"luis",otro,inicio,4000);
  e.state.ahora=inicio+6000;
  await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,4000);
  e.state.ahora=inicio+7000;
  const moto={modelo:"Losi",dorsal:"42",disc:"MX",colores:[],setup:{ficha:{ganancia:"37"}}};
  const cierre=await e.monitor.detenerEntrenamiento("/circuito",id,"ana",moto);
  assert.equal(cierre.sala.monitor.participantes.ana.detencionTs,inicio+7000);
  assert.equal(cierre.sala.monitor.participantes.ana.setup_snapshot.ficha.ganancia,"37");
  e.state.ahora=inicio+12000;
  assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,4000)).cambiado,false);
  assert.equal((await e.monitor.registrar("/circuito",id,"luis",otro,e.state.ahora,4000)).cambiado,true);
  e.state.ahora=inicio+18000;
  const paso=await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:e.state.ahora,pilotoUid:"luis"},"luis",otro,4000,false);
  assert.equal(paso.cambiado,true);assert.equal(paso.resultado.pilotoId,"luis");
  assert.equal(e.state.sala.monitor.estado,"ACTIVO");
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,1);
  assert.equal(e.state.sala.monitor.participantes.luis.vueltas,2);
  const carrera=crearFirebase(),c=iniciar(carrera,"NORMAL");carrera.state.ahora=c.inicio+1000;
  await assert.rejects(carrera.monitor.detenerEntrenamiento("/circuito",c.id,"ana",moto),/entrenamiento activa/);
});
test("el paso manual usa el mínimo configurado sin alterar la sesión oficial",async()=>{
  const e=crearFirebase(),{inicio,id,p}=iniciar(e);
  e.state.sala.minLapSec=7;e.state.ahora=inicio+6999;
  assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,900,true)).cambiado,false);
  e.state.ahora=inicio+7000;
  assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,900,true)).cambiado,true);
});
test("el mínimo configurado también limita los pasos automáticos",async()=>{
  const e=crearFirebase(),{inicio,id,p}=iniciar(e);
  e.state.sala.minLapSec=7;e.state.ahora=inicio+6999;
  assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,5000,false)).cambiado,false);
  e.state.ahora=inicio+7000;
  assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,5000,false)).cambiado,true);
});
test("mínimo y máximo se aplican en todos los modos oficiales",async()=>{
  for(const modo of ["NORMAL","ENTRENAMIENTO","VIDAS3","CAIDA10","RACHA","CONSISTENCIA","BOMBA","ELIM","REY","SUPERPOLE","RULETA"]){
    const e=crearFirebase(),{inicio,id,p}=iniciar(e,modo);
    e.state.sala.minLapSec=7;e.state.sala.maxLapSec=10;
    e.state.ahora=inicio+6999;
    assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,5000,false)).cambiado,false,modo);
    e.state.ahora=inicio+7000;
    assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,5000,false)).cambiado,true,modo);
    e.state.ahora=inicio+17000;
    assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,5000,false)).cambiado,true,modo);
    e.state.ahora=inicio+27001;
    const vencida=await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,5000,false);
    assert.equal(vencida.resultado.reinicio,true,modo);
    assert.equal(e.state.sala.monitor.participantes.ana.vueltas,2,modo);
  }
});
test("un piloto inscrito sin señal conserva sus tiempos y registra pasos de antena",async()=>{
  const e=crearFirebase(),{inicio,id,p}=iniciar(e,"NORMAL");
  p.enPista=false;p.tsActivo=0;e.state.ahora=inicio+6234;
  const res=await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:e.state.ahora,pilotoUid:"ana"},"ana",null,5000,false);
  assert.equal(res.cambiado,true);
  assert.equal(e.state.sala.monitor.participantes.ana.ultimaMs,6234);
  e.state.ahora+=4999;
  const rebote=await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:e.state.ahora,pilotoUid:"ana"},"ana",p,5000,false);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,1);
  e.state.ahora+=1;
  const paso=await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:e.state.ahora,pilotoUid:"ana"},"ana",p,5000,false);
  assert.equal(paso.cambiado,true);assert.equal(e.state.sala.monitor.participantes.ana.ultimaMs,5000);
});

test("un paso anterior al límite se acepta si llega tarde mientras el monitor sigue activo", async () => {
  const e=crearFirebase(), {inicio,id,p}=iniciar(e,"ENTRENAMIENTO",1);
  e.state.sala.maxLapSec=0;
  e.state.ahora=inicio+60050;
  const paso=await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:inicio+59999,pilotoUid:"ana"},"ana",p,5000,false);
  assert.equal(paso.cambiado,true);
  assert.equal(e.state.sala.monitor.participantes.ana.ultimaMs,59999);
  await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:inicio+60000,pilotoUid:"ana"},"ana",p,5000,false);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,1);
});

test("un paso identificado de la manga cerrada se incorpora una sola vez", async () => {
  const e=crearFirebase(),{inicio,id,p}=iniciar(e,"ENTRENAMIENTO",0);
  e.state.ahora=inicio+20000;
  await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:inicio+6000,sesionMonitor:id,pilotoUid:"ana"},"ana",p,5000,false);
  await e.monitor.finalizar("/circuito",id,true);
  e.state.ahora=inicio+80000;
  await e.monitor.finalizar("/circuito",id,false);
  const ev={antId:"ant_1",ts:inicio+12000,sesionMonitor:id,pilotoUid:"ana"};
  const res=await e.monitor.registrarEvento("/circuito",id,ev,"ana",p,5000,false);
  assert.equal(res.cambiado,true);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,2);
  assert.equal(e.monitor.pendientes(e.state.sala.monitor).length,0);
  assert.equal((await e.monitor.registrarEvento("/circuito",id,ev,"ana",p,5000,false)).cambiado,false);
  const fuera=await e.monitor.registrarEvento("/circuito",id,{...ev,ts:inicio+20000},"ana",p,5000,false);
  assert.equal(fuera.resultado.ignorado,true);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,2);
  assert.equal((await e.monitor.registrarEvento("/circuito",id,{...ev,ts:inicio+15000,sesionMonitor:"otra"},"ana",p,5000,false)).cambiado,false);
});

test("sustituir una manga archiva su monitor y aplica pasos tardíos identificados",async()=>{
  const e=crearFirebase(),{inicio,id,p}=iniciar(e,"ENTRENAMIENTO",0);
  e.state.sala.maxLapSec=0;e.state.sala.minLapSec=2;
  await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:inicio+5000,pilotoUid:"ana"},"ana",p,2000,false);
  await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:inicio+10000,pilotoUid:"ana"},"ana",p,2000,false);
  e.state.ahora=inicio+12000;
  await e.monitor.finalizar("/circuito",id,true);
  e.state.ahora=inicio+72001;
  await e.monitor.finalizar("/circuito",id,false);
  const nueva=e.monitor.crear(e.state.ahora+30000,5,"NORMAL",e.state.pilotos);
  nueva.esperarPrimerPaso=false;nueva.inicioCrono=nueva.inicio;
  const reemplazo=await e.monitor.reemplazarManga("/circuito",{estado:"VALLA_MX",monitor:nueva});
  assert.equal(reemplazo.sala.monitorHistorial[id].participantes.ana.vueltas,2);
  e.state.sala.minLapSec=10;e.state.sala.maxLapSec=1;
  const tardio=await e.monitor.registrarEvento("/circuito",id,{antId:"ant_2",ts:inicio+7500,sesionMonitor:id,pilotoUid:"ana"},"ana",p,2000,false);
  assert.equal(tardio.resultado.revisionTardia,true);
  assert.equal(tardio.resultado.archivo,true);
  assert.equal(e.state.sala.monitorHistorial[id].participantes.ana.vueltas,3);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,0);
});

test("un paso identificado fuera de orden se incorpora automáticamente si respeta el mínimo", async () => {
  const e=crearFirebase(),{inicio,id,p}=iniciar(e,"ENTRENAMIENTO",0);
  e.state.ahora=inicio+25000;
  await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:inicio+18000,sesionMonitor:id,pilotoUid:"ana"},"ana",p,5000,false);
  const res=await e.monitor.registrarEvento("/circuito",id,{antId:"ant_2",ts:inicio+12000,sesionMonitor:id,pilotoUid:"ana"},"ana",p,5000,false);
  assert.equal(res.resultado.revisionTardia,true);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,2);
  assert.deepEqual(e.state.sala.monitor.participantes.ana.tiempos.map(x=>x.ms),[12000,6000]);
  assert.equal(e.monitor.pendientes(e.state.sala.monitor).length,0);
});

test("cierre manual conserva el corte y acepta pasos anteriores durante 60 segundos", async () => {
  const e=crearFirebase(),{inicio,id,p}=iniciar(e,"ENTRENAMIENTO",0);
  e.state.sala.maxLapSec=0;
  e.state.ahora=inicio+10000;
  const solicitud=await e.monitor.finalizar("/circuito",id,true);
  assert.equal(solicitud.resultado.cierrePendiente,true);
  assert.equal(e.state.sala.monitor.cierreTs,inicio+10000);
  e.state.ahora=inicio+69999;
  assert.equal((await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:inicio+9000,pilotoUid:"ana"},"ana",p,5000,false)).cambiado,true);
  await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:inicio+10000,pilotoUid:"ana"},"ana",p,5000,false);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,1);
  assert.equal((await e.monitor.finalizar("/circuito",id,false)).cambiado,false);
  e.state.ahora++;
  assert.equal((await e.monitor.finalizar("/circuito",id,false)).cambiado,true);
  assert.equal(e.state.sala.monitor.fin,inicio+10000);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,1);
});

test("excluir un participante impide que vuelva a registrarse en el monitor", async () => {
  const e=crearFirebase(),{inicio,id,p}=iniciar(e,"NORMAL");
  e.state.ahora=inicio+6000;
  await e.monitor.excluirPiloto("/circuito",id,"ana");
  assert.equal(e.state.sala.excluidos.ana,true);
  const paso=await e.monitor.registrarEvento("/circuito",id,{antId:"ant_1",ts:e.state.ahora,pilotoUid:"ana"},"ana",p,5000,false);
  assert.equal(paso.resultado.ignorado,true);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,0);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,0);
  assert.equal(e.monitor.lista(e.state.pilotos,e.state.sala).length,0);
});

test("solicitar cierre amistoso conserva el primer corte ante varias peticiones", async () => {
  const e=crearFirebase();
  e.state.sala={estado:"EN_CURSO",heatId:"h",tsInicio:1000,duracionMin:0};
  e.state.ahora=10000;
  assert.equal((await e.monitor.solicitarCierreAmistoso("/amistosa","h")).cambiado,true);
  e.state.ahora=20000;
  assert.equal((await e.monitor.solicitarCierreAmistoso("/amistosa","h")).cambiado,false);
  assert.equal(e.state.sala.cierreTs,10000);
  await assert.rejects(e.monitor.solicitarCierreAmistoso("/amistosa","otra"),/ya no está activa/);
});

test("los pasos amistosos tardíos quedan en revisión y pueden añadirse al resultado histórico",async()=>{
  const estado={id:"room_h",heatId:"h",inicio:1000,corte:20000,final:80000,diaKey:"2026-01-01",modo:"NORMAL",
    pilotos:{ana:{nombre:"Ana",dorsal:"7",vueltas:1,ultimaMs:5000,mejorMs:5000,tsUltimoPaso:6000,tiempos:[{ms:5000,ts:6000}]}},
    res:[{id:"ana",nombre:"Ana",dorsal:"7",posicion:1,vueltas:1,ultimaMs:5000,mejorMs:5000}]};
  let version=0;
  const contexto={console,Promise,ahoraSrv:()=>90000,fetch:async(url,opt)=>{
    if(opt&&opt.method==="PUT"){
      if(opt.headers["if-match"]!==String(version))return {ok:false,status:412};
      version++;Object.assign(estado,JSON.parse(opt.body));return {ok:true,status:200};
    }
    return {ok:true,headers:{get:()=>String(version)},json:async()=>JSON.parse(JSON.stringify(estado))};
  }};
  vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-monitor.js"),"utf8"),contexto);
  const ev={antId:"ant_1",ts:12000,pilotoUid:"ana"};
  const encolado=await contexto.mxMonitor.encolarPasoAmistoso("/room","h",ev);
  assert.equal(encolado.cambiado,true);
  assert.equal(estado.pasosRevision.ant_1_12000.estado,"PENDIENTE");
  assert.equal((await contexto.mxMonitor.encolarPasoAmistoso("/room","h",ev)).cambiado,false);
  const resuelto=await contexto.mxMonitor.resolverPasoAmistoso("/room","h","ant_1_12000","ana",false,3000);
  assert.equal(resuelto.sala.pilotos.ana.vueltas,2);
  assert.equal(resuelto.sala.pasosRevision.ant_1_12000.estado,"ASIGNADO");
  await contexto.mxMonitor.encolarPasoAmistoso("/room","h",{antId:"ant_2",ts:9000,pilotoUid:"ana"});
  const corregido=await contexto.mxMonitor.resolverPasoAmistoso("/room","h","ant_2_9000","ana",false,3000);
  assert.equal(corregido.sala.pilotos.ana.vueltas,3);
  assert.equal(corregido.sala.pilotos.ana.tiempos.length,3);
});

test("antes de cerrar se recuperan los pasos del servidor en orden", async () => {
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-core.js"),"utf8"), vistos=[];
  const root={}, ctx={
    fbJson:async url=>url.indexOf("/sala.json")>=0?{monitor:{id:"h",estado:"ACTIVO"}}:
      url.indexOf("/pilotos.json")>=0?{ana:{}}:{ant_1:{antId:"ant_1",ts:12000},paso_2:{antId:"ant_1",ts:12000},paso_1:{antId:"ant_1",ts:6000}},
    Date
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function mxEventosOrdenados("),codigo.indexOf("function applySsePatch(")),ctx);
  await ctx.mxRecuperarPasosAntesDeCerrar("/circuito","h",()=>root,ev=>vistos.push(ev.ts));
  assert.deepEqual(vistos,[6000,12000,12000]);
  assert.equal(root.sala.monitor.id,"h");
  await assert.rejects(ctx.mxRecuperarPasosAntesDeCerrar("/circuito","otra",()=>root,()=>{}),/sesión ha cambiado/);
});

test("Dirección no limpia una manga todavía activa o sincronizando", () => {
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-director-carrera.js"),"utf8"), avisos=[];
  const ctx={_monitorResetPendiente:false,rootCache:{sala:{monitor:{id:"m",estado:"ACTIVO",cierreTs:1000}}},verSubtabDireccion(){},alert:t=>avisos.push(t)};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function nuevaMangaDir()"),codigo.indexOf("function guardarMangaCamp()")),ctx);
  ctx.nuevaMangaDir();
  assert.match(avisos[0],/Finaliza primero/);
  assert.equal(ctx._monitorResetPendiente,false);
});

test("los pasos oficiales reintentan en orden sin duplicar la vuelta", async () => {
  const e=crearFirebase(),{inicio,id,p}=iniciar(e);
  e.state.ahora=inicio+12000; e.state.fallar=true;
  const errores=[];
  const primero=e.monitor.registrarEventoConReintento("/circuito",id,{antId:"ant_1",ts:inicio+6000,pilotoUid:"ana"},"ana",p,5000,false,err=>errores.push(err.message));
  const repetido=e.monitor.registrarEventoConReintento("/circuito",id,{antId:"ant_1",ts:inicio+6000,pilotoUid:"ana"},"ana",p,5000,false,()=>{});
  const segundo=e.monitor.registrarEventoConReintento("/circuito",id,{antId:"ant_1",ts:inicio+12000,pilotoUid:"ana"},"ana",p,5000,false,()=>{});
  assert.equal(primero,repetido);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(errores.length,1); assert.equal(e.state.timers.length,1);
  await assert.rejects(e.monitor.finalizar("/circuito",id,false),/pasos pendientes/);
  e.state.fallar=false; e.state.timers.shift()();
  await Promise.all([primero,segundo]);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas,2);
  assert.deepEqual(e.state.sala.monitor.participantes.ana.tiempos.map(x=>x.ms),[6000,6000]);
});

test("campeonato exige finalización y reutiliza la clave de la misma manga", async () => {
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-director-carrera.js"),"utf8");
  const avisos=[],rutas=[],monitor={id:"m1",estado:"ACTIVO",modo:"NORMAL"};
  const ctx={
    rootCache:{sala:{modoJuego:"NORMAL",monitor},pilotos:{}},FB:"/circuito",
    mxMonitor:{pendientes:()=>[]},alert:t=>avisos.push(t),ordenarPilotos:()=>[{id:"ana",nombre:"Ana",vueltas:1}],
    mxCategoriaParticipante:p=>p.disc||"SIN_CLASIFICAR",
    ahoraSrv:()=>1000+rutas.length,fbJson:async url=>rutas.push(url),hablarYAntenas(){},console
  };
  vm.createContext(ctx);
  ctx.jsonCarreraFirebase=async url=>{rutas.push(url);return true;};
  vm.runInContext(codigo.slice(codigo.indexOf("function guardarMangaCamp()"),codigo.indexOf("function guardarDistRadar()")),ctx);
  ctx.guardarMangaCamp(); assert.match(avisos[0],/Finaliza/); assert.equal(rutas.length,0);
  monitor.estado="FINALIZADO";
  ctx.guardarMangaCamp();ctx.guardarMangaCamp();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(rutas[0],"/circuito/campeonato/m_m1.json");
  assert.equal(rutas[1],rutas[0]);
});

test("al cerrar se guarda la clasificación una sola vez y se actualiza al resolver Holeshot y sanciones", async () => {
  const e=crearFirebase(), {inicio,id,p}=iniciar(e,"NORMAL");
  const bea={nombre:"Bea",dorsal:"7",tsActivo:inicio,enPista:true};
  await e.monitor.unirse("/circuito",id,"bea",bea);
  e.state.ahora=inicio+6000;
  await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,5000,false);
  e.state.sala.monitor.holeshot={id:"ana",ts:e.state.ahora,provisional:true};
  await e.monitor.finalizar("/circuito",id,true);
  e.state.ahora+=60000;
  await e.monitor.finalizar("/circuito",id,false);
  const errores=[];
  e.monitor.guardarClasificacionAutomatica("/circuito",e.state.sala.monitor,err=>errores.push(err));
  await new Promise(resolve=>setImmediate(resolve));
  let guardado=e.state.campeonato["m_"+id];
  assert.equal(Object.prototype.hasOwnProperty.call(guardado,"provisional"),false);
  assert.equal(guardado.res[0].id,"ana");
  const revision=guardado.revision;
  await e.monitor.holeshotManual("/circuito",id,"bea");
  e.monitor.guardarClasificacionAutomatica("/circuito",e.state.sala.monitor,err=>errores.push(err));
  await new Promise(resolve=>setImmediate(resolve));
  guardado=e.state.campeonato["m_"+id];
  assert.equal(Object.prototype.hasOwnProperty.call(guardado,"provisional"),false);
  assert.ok(guardado.revision>revision);
  assert.equal(guardado.res.find(x=>x.id==="bea").puntosHoleshot,1);
  await e.monitor.ajustar("/circuito",id,"ana","descalificar",0,p);
  await e.monitor.guardarClasificacion("/circuito",id);
  guardado=e.state.campeonato["m_"+id];
  assert.equal(guardado.res.find(x=>x.id==="ana").puntos,0);
  assert.equal(Object.keys(e.state.campeonato).length,1);
  assert.deepEqual(errores,[]);
});

test("no se sustituye una manga si su clasificación no se puede guardar", async () => {
  const e=crearFirebase(), {inicio,id}=iniciar(e,"NORMAL");
  e.state.ahora=inicio+1000;
  await e.monitor.finalizar("/circuito",id,true);
  e.state.ahora+=60000;
  await e.monitor.finalizar("/circuito",id,false);
  e.state.fallar=true;
  await assert.rejects(e.monitor.reemplazarManga("/circuito",{monitor:{id:"nueva"}}),/HTTP 503/);
  assert.equal(e.state.sala.monitor.id,id);
});

test("una revisión antigua no sobrescribe la clasificación más reciente", async () => {
  const e=crearFirebase(), {inicio,id}=iniciar(e,"NORMAL");
  e.state.ahora=inicio+1000;
  await e.monitor.finalizar("/circuito",id,true);
  e.state.ahora+=60000;
  await e.monitor.finalizar("/circuito",id,false);
  e.state.campeonato["m_"+id]={revision:99,res:[{id:"actual",puntos:25}]};
  await assert.rejects(e.monitor.guardarClasificacion("/circuito",id),/revisión más reciente/);
  assert.equal(e.state.campeonato["m_"+id].res[0].id,"actual");
});

test("todas las mangas publicadas cuentan en el campeonato sin estado provisional", () => {
  const core=fs.readFileSync(path.join(__dirname,"..","mx-core.js"),"utf8");
  const ctx={};vm.createContext(ctx);
  cargarCategoriasMx(ctx);
  vm.runInContext(core.slice(core.indexOf("function mxCategoriaParticipante("),core.indexOf("function descargarPodioPngCore(")),ctx);
  const resultado=ctx.calcularCampeonato({
    primera:{res:[{id:"ana",puntos:25}]},
    segunda:{res:[{id:"bea",puntos:22}]}
  });
  assert.equal(resultado.nMangas,2);
  assert.equal(resultado.tabla.length,2);
  assert.equal(resultado.tabla.find(p=>p.id==="ana").pts,25);
  assert.equal(resultado.tabla.find(p=>p.id==="bea").pts,22);
});

test("Dirección conserva automáticamente una copia local actualizada al cerrar", () => {
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-director-monitor.js"),"utf8");
  let guardado="[]", escrituras=0;
  const m={id:"m1",estado:"FINALIZADO",modo:"NORMAL",participantes:{}};
  const ctx={
    rootCache:{sala:{monitor:m}},FB:"/circuito",mxMonitor:{guardarClasificacionAutomatica(){}},
    _historialAutoFirma:"",_historialAutoReintento:0,_estadoGuardadoAutoId:"",
    historialMonitor:()=>JSON.parse(guardado),localStorage:{setItem:(k,v)=>{guardado=v;escrituras++;}},
    document:{getElementById:()=>null},pintarHistorialMonitor(){},errorMonitorDir(err){throw err;},Date,JSON
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function guardarResultadosAutomaticosDir()"),codigo.indexOf("function ahoraMonotonoDir()")),ctx);
  ctx.guardarResultadosAutomaticosDir();ctx.guardarResultadosAutomaticosDir();
  assert.equal(escrituras,1);
  m.participantes.ana={nombre:"Ana",vueltas:1};
  ctx.guardarResultadosAutomaticosDir();
  assert.equal(escrituras,2);
  assert.equal(JSON.parse(guardado)[0].participantes.ana.vueltas,1);
});

test("la señal actual prevalece sobre datos antiguos guardados en la manga",()=>{
  const e=crearFirebase(),{p}=iniciar(e,"NORMAL");
  Object.assign(e.state.sala.monitor.participantes.ana,{enPista:false,tsActivo:0});
  let piloto=e.monitor.lista(e.state.pilotos,e.state.sala)[0];
  assert.equal(piloto.activo,true);
  assert.equal(piloto.enPista,true);
  assert.equal(piloto.tsActivo,p.tsActivo);
  p.enPista=false;p.tsActivo=0;
  Object.assign(e.state.sala.monitor.participantes.ana,{enPista:true,tsActivo:999});
  piloto=e.monitor.lista(e.state.pilotos,e.state.sala)[0];
  assert.equal(piloto.activo,false);
  assert.equal(piloto.enPista,false);
  assert.equal(piloto.tsActivo,0);
});

test("valla, escritura simultánea y fin congelado con corte exacto", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e);
  assert.equal((await e.monitor.registrar("/circuito", id, "ana", p, inicio - 1, 5000)).cambiado, false);
  e.state.ahora = inicio + 6000;
  const dos = await Promise.all([
    e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000),
    e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000)
  ]);
  assert.equal(dos.filter(x => x.cambiado).length, 1);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas, 1);
  e.state.ahora = inicio + 300000;
  assert.equal((await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000)).cambiado, false);
  assert.equal((await e.monitor.finalizar("/circuito", id, false)).cambiado, false);
  e.state.ahora += 60000;
  const cierres = await Promise.all([e.monitor.finalizar("/circuito", id, false), e.monitor.finalizar("/circuito", id, false)]);
  assert.equal(cierres.filter(x => x.cambiado).length, 1);
  assert.equal(e.state.sala.estado, "FINISHED");
  assert.equal(e.state.sala.bandera, "CUADROS");
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas, 1);
  assert.equal((await e.monitor.registrar("/circuito", id, "ana", p, inicio + 12000, 5000)).cambiado, false);
  await assert.rejects(e.monitor.ajustar("/circuito", id, "ana", "mas", 0), /no está en curso/);
});

test("al volver de segundo plano la salida y el fin respetan los tiempos de la valla", async () => {
  const e = crearFirebase(), { inicio, id } = iniciar(e, "NORMAL", 5);
  assert.equal((await e.monitor.marcarInicio("/circuito", id)).cambiado, false);
  e.state.ahora = inicio + 1000;
  assert.equal((await e.monitor.marcarInicio("/circuito", id)).cambiado, true);
  assert.equal(e.state.sala.estado, "EN_CURSO");
  const dormida = crearFirebase(), otra = iniciar(dormida, "NORMAL", 5);
  dormida.state.ahora = otra.inicio + 360000;
  assert.equal((await dormida.monitor.marcarInicio("/circuito", otra.id)).cambiado, false);
  assert.equal((await dormida.monitor.finalizar("/circuito", otra.id, false)).cambiado, true);
  assert.equal(dormida.state.sala.monitor.fin, otra.inicio + 300000);
});

test("al unir a un piloto congela una copia del setup y de la moto en la tanda", async () => {
  const e=crearFirebase(),{inicio,id,p}=iniciar(e);
  e.state.sala.monitor.participantes={};
  const moto={modelo:"Losi SM",dorsal:"81",disc:"SM",colores:[{hex:"#d500f9"}],setup:{ficha:{ganancia:"42"}}};
  const res=await e.monitor.unirse("/circuito",id,"ana",p,moto);
  moto.setup.ficha.ganancia="90";
  const snapshot=res.sala.monitor.participantes.ana;
  assert.equal(snapshot.setup_snapshot.ficha.ganancia,"42");
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot.moto_snapshot)),{modelo:"Losi SM",dorsal:"81",disc:"SM",colores:[{hex:"#d500f9"}]});
});

test("fija el primer snapshot disponible del participante y no lo reemplaza", async () => {
  const e=crearFirebase(),{id}=iniciar(e);
  const moto={modelo:"Losi",dorsal:"12",disc:"MX",setup:{ficha:{ganancia:"37"}}};
  const first=await e.monitor.fijarSetup("/circuito",id,"ana",moto);
  moto.setup.ficha.ganancia="80";
  assert.equal(first.cambiado,true);
  assert.equal(first.sala.monitor.participantes.ana.setup_snapshot.ficha.ganancia,"37");
  const second=await e.monitor.fijarSetup("/circuito",id,"ana",moto);
  assert.equal(second.cambiado,false);
  assert.equal(second.sala.monitor.participantes.ana.setup_snapshot.ficha.ganancia,"37");
});

test("corrección manual no inventa tiempos y marca aproximada la siguiente vuelta", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e);
  e.state.ahora = inicio + 6000;
  await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  e.state.ahora += 6000;
  await e.monitor.ajustar("/circuito", id, "ana", "mas", 0);
  let piloto = e.state.sala.monitor.participantes.ana;
  assert.equal(piloto.vueltas, 2);
  assert.equal(piloto.tiempos.length, 1);
  assert.equal(piloto.correccionTs, e.state.ahora);
  e.state.ahora += 7000;
  p.ubicacion.ts = e.state.ahora;
  await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  piloto = e.state.sala.monitor.participantes.ana;
  assert.equal(piloto.tiempos[1].manual, true);
  assert.equal(piloto.mejorMs, 6000);
  await assert.rejects(e.monitor.ajustar("/circuito", id, "ana", "segundos", 3), /No se aplican sanciones/);
});

test("entrenamiento ilimitado y sanciones de carrera posteriores al final", async () => {
  const libre = crearFirebase(), sesion = iniciar(libre, "ENTRENAMIENTO", 0);
  libre.state.ahora = sesion.inicio + 100000000;
  assert.equal((await libre.monitor.finalizar("/circuito", sesion.id, false)).cambiado, false);
  assert.equal((await libre.monitor.finalizar("/circuito", sesion.id, true)).cambiado, true);
  assert.equal(libre.state.sala.monitor.estado, "ACTIVO");
  libre.state.ahora += 60000;
  assert.equal((await libre.monitor.finalizar("/circuito", sesion.id, false)).cambiado, true);
  const carrera = crearFirebase(), otra = iniciar(carrera, "NORMAL", 5);
  carrera.state.ahora = otra.inicio + 6000;
  await carrera.monitor.registrar("/circuito", otra.id, "ana", otra.p, carrera.state.ahora, 5000);
  await carrera.monitor.finalizar("/circuito", otra.id, true);
  carrera.state.ahora += 60000;
  await carrera.monitor.finalizar("/circuito", otra.id, false);
  await carrera.monitor.ajustar("/circuito", otra.id, "ana", "segundos", 5);
  await carrera.monitor.ajustar("/circuito", otra.id, "ana", "vueltas", 1);
  await carrera.monitor.ajustar("/circuito", otra.id, "ana", "descalificar", 0);
  const piloto = carrera.monitor.lista(carrera.state.pilotos, carrera.state.sala)[0];
  assert.equal(piloto.sancionMs, 5000);
  assert.equal(piloto.vueltasClasificacion, 0);
  assert.equal(piloto.situacion, "DESCALIFICADO");
});

test("clasificación provisional aplica segundos, vueltas y hora de corrección", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e, "NORMAL");
  const b = { nombre:"Bea", dorsal:"7", enPista:true, tsActivo:inicio, ubicacion:{estado:"MANUAL", ts:inicio} };
  await e.monitor.unirse("/circuito", id, "bea", b);
  await e.monitor.registrar("/circuito", id, "bea", b, inicio, 5000);
  e.state.ahora = inicio + 6000;
  await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  e.state.ahora += 1000;
  await e.monitor.registrar("/circuito", id, "bea", b, e.state.ahora, 5000);
  e.state.pilotos.bea = b;
  assert.equal(e.monitor.lista(e.state.pilotos, e.state.sala)[0].id, "ana");
  await e.monitor.ajustar("/circuito", id, "ana", "segundos", 3);
  assert.equal(e.monitor.lista(e.state.pilotos, e.state.sala)[0].id, "bea");
  await e.monitor.ajustar("/circuito", id, "bea", "vueltas", 1);
  assert.equal(e.monitor.lista(e.state.pilotos, e.state.sala)[0].id, "ana");
  e.state.ahora += 1000;
  await e.monitor.ajustar("/circuito", id, "ana", "menos", 0);
  assert.equal(e.state.sala.monitor.participantes.ana.tsClasificacion, e.state.ahora);
  await assert.rejects(e.monitor.ajustar("/circuito", id, "ana", "vueltas", -1), /inválida/);
});

test("fallos de Firebase no se presentan como vuelta o descarte correctos", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e);
  e.state.ahora = inicio + 6000;
  e.state.fallar = true;
  await assert.rejects(e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000), /503/);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas, 0);
  await assert.rejects(e.monitor.finalizar("/circuito", id, true), /503/);
  assert.equal(e.state.sala.monitor.estado, "ACTIVO");
});

test("pilotos retirados de la lista no registran vueltas oficiales", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e, "NORMAL");
  e.state.ahora = inicio + 6000;
  e.state.sala.excluidos = { ana:true };
  assert.equal((await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000)).cambiado, false);
  assert.equal(e.monitor.lista(e.state.pilotos, e.state.sala).length, 0);
  delete e.state.sala.excluidos.ana;
  assert.equal((await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000)).cambiado, true);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas, 1);
});

test("tiempo máximo respeta límite exacto, invalida sin sumar y reinicia al siguiente paso", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e);
  e.state.ahora = inicio + 60000;
  assert.equal((await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000)).resultado.lap, 60000);
  e.state.ahora += 60001;
  const cambios = await Promise.all([e.monitor.invalidarCaducadas("/circuito", id), e.monitor.invalidarCaducadas("/circuito", id)]);
  assert.equal(cambios.filter(x => x.cambiado).length, 1);
  let piloto = e.state.sala.monitor.participantes.ana;
  assert.equal(piloto.vueltaInvalidada, true);
  assert.equal(piloto.vueltas, 1);
  await e.monitor.ajustar("/circuito", id, "ana", "mas", 0);
  assert.equal(e.state.sala.monitor.participantes.ana.tsUltimoPaso, inicio + 60000);
  e.state.ahora += 1000;
  const reinicio = await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  assert.equal(reinicio.resultado.reinicio, true);
  piloto = e.state.sala.monitor.participantes.ana;
  assert.equal(piloto.vueltaInvalidada, false);
  assert.equal(piloto.vueltas, 2);
  assert.equal(piloto.tiempos.length, 1);
  assert.equal(piloto.mejorMs, 60000);
  e.state.ahora += 7000;
  await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  assert.equal(e.state.sala.monitor.participantes.ana.ultimaMs, 7000);
});
test("un paso manual que supera el tiempo máximo no cuenta ni reinicia la base",async()=>{
  const e=crearFirebase(),{inicio,id,p}=iniciar(e);
  e.state.sala.maxLapSec=10;e.state.ahora=inicio+10001;
  assert.equal((await e.monitor.registrar("/circuito",id,"ana",p,e.state.ahora,5000,true)).cambiado,false);
  const piloto=e.state.sala.monitor.participantes.ana;
  assert.equal(piloto.vueltas,0);assert.equal(piloto.tsUltimoPaso,inicio);
});

test("un paso tardío invalida aunque no se haya ejecutado el vigilante y 0 desactiva el límite", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e);
  e.state.ahora = inicio + 60001;
  const reinicio = await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  assert.equal(reinicio.resultado.reinicio, true);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas, 0);
  assert.equal(e.state.sala.monitor.participantes.ana.mejorMs, 0);
  e.state.sala.maxLapSec = 0;
  e.state.ahora += 100000;
  const valido = await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  assert.equal(valido.resultado.lap, 100000);
});

test("antes del primer paso de una salida no caduca la vuelta individual", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e, "NORMAL", 5, false);
  e.state.sala.monitor.esperarPrimerPaso = true;
  e.state.sala.monitor.inicioCrono = 0;
  e.state.ahora = inicio + 120000;
  assert.equal((await e.monitor.invalidarCaducadas("/circuito", id)).cambiado, false);
  const primero = await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  assert.equal(primero.resultado.inicio, true);
  assert.equal(primero.sala.monitor.participantes.ana.vueltas, 0);
});

test("una vuelta que supera un límite menor que el antirrebote se reinicia sin sumarse", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e);
  e.state.sala.maxLapSec = 2;
  e.state.ahora = inicio + 3000;
  const res = await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  assert.equal(res.resultado.reinicio, true);
  assert.equal(res.sala.monitor.participantes.ana.vueltas, 0);
});

test("vigilancia amistosa invalida sin sumar y notifica a la antena", async () => {
  const e = crearFirebase(), { inicio } = iniciar(e);
  e.state.pilotos.ana.tsUltimoPaso = inicio;
  const sala = { estado:"EN_CURSO", maxLapSec:60 };
  e.state.ahora = inicio + 60000;
  e.monitor.vigilarAmistosa("/amistosa", sala, e.state.pilotos, err => { throw err; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(e.state.pilotos.ana.vueltaInvalidada, undefined);
  e.state.ahora++;
  e.monitor.vigilarAmistosa("/amistosa", sala, e.state.pilotos, err => { throw err; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(e.state.pilotos.ana.vueltaInvalidada, true);
  assert.equal(e.state.pilotos.ana.vueltas, undefined);
  assert.equal(e.state.avisos.ana.ts, inicio + 60000);
});

test("valla espera el primer paso y asigna una sola vez el Holeshot", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e, "NORMAL", 5, false);
  const m = e.state.sala.monitor;
  m.esperarPrimerPaso = true; m.inicioCrono = 0;
  e.state.ahora = inicio + 1000;
  assert.equal(e.monitor.limite(m), 0);
  assert.equal((await e.monitor.registrar("/circuito", id, "ana", p, inicio - 1, 5000, false, true)).cambiado, false);
  assert.equal((await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 900, true, true)).cambiado, false);
  const primero = await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000, false, true);
  assert.equal(primero.sala.monitor.inicioCrono, e.state.ahora);
  assert.equal(primero.sala.monitor.participantes.ana.vueltas, 0);
  assert.equal(primero.sala.monitor.holeshot.id, "ana");
  assert.match(primero.sala.megafonia.texto, /Holeshot.*42.*Ana/);
  e.state.ahora += 6000;
  const siguiente = await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000, false, true);
  assert.equal(siguiente.sala.monitor.participantes.ana.vueltas, 1);
  assert.equal(siguiente.sala.monitor.participantes.ana.ultimaMs, 6000);
  assert.equal(e.monitor.limite(siguiente.sala.monitor), inicio + 1000 + 300000);
});

test("Holeshot anónimo queda pendiente de elección única de Dirección", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e, "NORMAL", 5, false);
  e.state.sala.monitor.esperarPrimerPaso = true; e.state.sala.monitor.inicioCrono = 0;
  e.state.ahora = inicio + 1000;
  await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000, false, false);
  assert.equal(e.state.sala.monitor.holeshotPendienteManual, true);
  assert.equal(e.state.sala.monitor.holeshotAsignado, false);
  const resultado = await e.monitor.holeshotManual("/circuito", id, "ana");
  assert.equal(resultado.sala.monitor.holeshot.id, "ana");
  await assert.rejects(e.monitor.holeshotManual("/circuito", id, "ana"), /pendiente/);
});

test("pasos simultáneos de dos pilotos conservan un solo Holeshot y sus bases individuales", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e, "NORMAL", 5, false);
  const b = { nombre:"Bea", dorsal:"7", enPista:true, tsActivo:inicio };
  e.state.sala.monitor.esperarPrimerPaso = true; e.state.sala.monitor.inicioCrono = 0;
  e.state.ahora = inicio + 1000;
  await Promise.all([
    e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000, false, true),
    e.monitor.registrar("/circuito", id, "bea", b, e.state.ahora, 5000, false, true)
  ]);
  assert.ok(["ana", "bea"].includes(e.state.sala.monitor.holeshot.id));
  assert.equal(e.state.sala.monitor.participantes.ana.tsUltimoPaso, e.state.ahora);
  assert.equal(e.state.sala.monitor.participantes.bea.tsUltimoPaso, e.state.ahora);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas, 0);
  assert.equal(e.state.sala.monitor.participantes.bea.vueltas, 0);
});

test("Holeshot identificado se asigna automáticamente con varios participantes", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e, "NORMAL", 5, false);
  const bea = { nombre:"Bea", dorsal:"7", enPista:true, tsActivo:inicio };
  await e.monitor.unirse("/circuito", id, "bea", bea);
  e.state.sala.monitor.esperarPrimerPaso = true; e.state.sala.monitor.inicioCrono = 0;
  e.state.ahora = inicio + 1000;
  await e.monitor.registrarEvento("/circuito", id, { antId:"ant_1", ts:e.state.ahora, pilotoUid:"ana" }, "ana", p, 5000, false);
  assert.equal(e.state.sala.monitor.holeshot.id, "ana");
  assert.equal(e.state.sala.monitor.holeshot.provisional, false);
  assert.equal(e.state.sala.monitor.holeshot.ts, e.state.ahora);
});

test("guardar manga añade un punto al ganador y bloquea un Holeshot pendiente", async () => {
  const codigo = fs.readFileSync(path.join(__dirname, "..", "mx-director-carrera.js"), "utf8");
  const guardar = codigo.slice(codigo.indexOf("function guardarMangaCamp()"), codigo.indexOf("function guardarDistRadar()"));
  const escritos = [], avisos = [];
  const context = {
    rootCache:{ sala:{ modoJuego:"NORMAL", monitor:{ estado:"FINALIZADO", holeshot:{ id:"bea" } } }, pilotos:{} },
    ordenarPilotos:() => [{ id:"ana", nombre:"Ana", dorsal:"1" }, { id:"bea", nombre:"Bea", dorsal:"7" }],
    mxCategoriaParticipante:p=>p.disc||"SIN_CLASIFICAR",
    FB:"/circuito", ahoraSrv:() => 1000, JSON, alert:msg => avisos.push(msg), hablarYAntenas(){}, mxMonitor:{ pendientes:m => Object.keys((m && m.pasosPendientes) || {}) },
    fbJson:(url, opciones) => { escritos.push(JSON.parse(opciones.body)); return Promise.resolve(); }
  };
  vm.createContext(context);
  context.jsonCarreraFirebase=(url,opciones)=>{escritos.push(JSON.parse(opciones.body));return Promise.resolve();};
  vm.runInContext(guardar, context);
  context.guardarMangaCamp(); await Promise.resolve();
  assert.equal(escritos[0].res[0].puntos, 25);
  assert.equal(escritos[0].res[1].puntos, 23);
  assert.equal(escritos[0].res[1].puntosHoleshot, 1);
  context.rootCache.sala.monitor.holeshotPendienteManual = true;
  context.guardarMangaCamp();
  assert.equal(escritos.length, 1);
  assert.match(avisos.at(-1), /Confirma primero/);
});

test("pasos anónimos no inician el crono ni bloquean los pasos identificados", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e, "NORMAL", 5, false);
  e.state.sala.monitor.esperarPrimerPaso = true; e.state.sala.monitor.inicioCrono = 0;
  const bea = { nombre:"Bea", dorsal:"7", enPista:true, tsActivo:inicio };
  await e.monitor.unirse("/circuito", id, "bea", bea);
  e.state.ahora = inicio + 1000;
  const ev1 = { antId:"ant_1", ts:e.state.ahora };
  const dos = await Promise.all([
    e.monitor.registrarEvento("/circuito", id, ev1, "", null, 5000, true),
    e.monitor.registrarEvento("/circuito", id, ev1, "", null, 5000, true)
  ]);
  assert.equal(dos.filter(x => x.cambiado).length, 1);
  assert.ok(dos.some(x=>x.resultado&&x.resultado.ignorado));
  assert.equal(e.state.sala.monitor.inicioCrono, 0);
  assert.equal(e.state.sala.monitor.participantes.ana.vueltas, 0);
  e.state.ahora += 7000;
  await e.monitor.registrarEvento("/circuito", id, { antId:"ant_1", ts:e.state.ahora, pilotoUid:"bea" }, "bea", bea, 5000, false);
  assert.equal(e.state.sala.monitor.participantes.bea.tsUltimoPaso, e.state.ahora);
  assert.equal(e.state.sala.monitor.inicioCrono, e.state.ahora);
  assert.equal(e.monitor.pendientes(e.state.sala.monitor).length, 0);
  assert.equal((await e.monitor.registrarEvento("/circuito", id, ev1, "", null, 5000, true)).cambiado, false);
});

test("los pasos antiguos se procesan automáticamente sin atribuir anónimos", async () => {
  const e = crearFirebase(), { inicio, id } = iniciar(e, "NORMAL", 5, false);
  e.state.sala.monitor.esperarPrimerPaso = true; e.state.sala.monitor.inicioCrono = 0;
  e.state.ahora = inicio + 1000;
  const anonimo=e.state.ahora, identificado=anonimo+7000;
  e.state.sala.monitor.inicioCrono=anonimo;
  e.state.sala.monitor.holeshotPendienteManual=true;
  e.state.sala.monitor.pasosPendientes={
    ["ant_1_"+anonimo]:{antId:"ant_1",ts:anonimo,pilotoId:""},
    ["ant_1_"+identificado]:{antId:"ant_1",ts:identificado,pilotoId:"ana"}
  };
  await e.monitor.depurarPasosAntiguos("/circuito");
  assert.equal(e.monitor.pendientes(e.state.sala.monitor).length,0);
  assert.equal(e.state.sala.monitor.pasosResueltos["ant_1_"+anonimo].descartado,true);
  assert.equal(e.state.sala.monitor.participantes.ana.tsUltimoPaso,identificado);
  assert.equal(e.state.sala.monitor.inicioCrono, identificado);
  assert.equal(e.state.sala.monitor.holeshotPendienteManual, false);
});

test("un primer paso antiguo anónimo no deja el crono iniciado", async () => {
  const e=crearFirebase(),{inicio}=iniciar(e,"NORMAL",5,false), ts=inicio+1000;
  e.state.sala.monitor.inicioCrono=ts;
  e.state.sala.monitor.holeshotPendienteManual=true;
  e.state.sala.monitor.pasosPendientes={["ant_1_"+ts]:{antId:"ant_1",ts,pilotoId:""}};
  await e.monitor.depurarPasosAntiguos("/circuito");
  assert.equal(e.state.sala.monitor.inicioCrono, 0);
  assert.equal(e.state.sala.monitor.holeshotPendienteManual, false);
});

test("Dirección recupera pasos antes del cierre automático de una manga", async () => {
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-director-monitor.js"),"utf8");
  const inicio=codigo.indexOf("function finalizarMonitorDir(forzar) {");
  const fin=codigo.indexOf("function marcarInicioMonitorDir(id) {",inicio);
  const llamadas=[], elementos={};
  const ctx={
    rootCache:{sala:{monitor:{id:"m1",estado:"ACTIVO"}}},_monitorFinPendiente:false,_monitorFinReintento:0,
    _esperaCierreReintentoDir:0,FB:"/circuito",Date,Promise,Math,Object,Number,
    mxMonitor:{
      limite:()=>1000,
      finalizar:async()=>{llamadas.push("finalizar");return {cambiado:true,sala:{monitor:{id:"m1",estado:"FINALIZADO"}}};}
    },
    mxRecuperarPasosAntesDeCerrar:async()=>{llamadas.push("recuperar");},
    manejarEventoAntena(){},ahoraSrv:()=>100000,
    document:{getElementById:id=>elementos[id]||(elementos[id]={})},
    pintarDirUI(){},guardarResultadosAutomaticosDir(){},errorMonitorDir(err){throw err;},alert(){}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.finalizarMonitorDir(false);
  await new Promise(setImmediate);
  assert.deepEqual(llamadas,["recuperar","finalizar"]);
});

test("Esperar cierre sincroniza pasos pendientes antes de iniciar la espera final", async () => {
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-director-monitor.js"),"utf8");
  const inicio=codigo.indexOf("function finalizarMonitorDir(forzar) {");
  const fin=codigo.indexOf("function marcarInicioMonitorDir(id) {",inicio);
  const llamadas=[], ctx={
    rootCache:{sala:{monitor:{id:"m1",estado:"ACTIVO",participantes:{ana:{},bea:{}}}}},
    _monitorFinPendiente:false,_monitorFinReintento:0,_esperaCierreReintentoDir:0,
    FB:"/circuito",Date,Promise,Math,Object,Number,
    mxRecuperarPasosAntesDeCerrar:async()=>{llamadas.push("recuperar");},
    manejarEventoAntena(){},
    mxMonitor:{
      esperarCola:async()=>{llamadas.push("cola");},
      esperarCierre:async(base,id,candidatos)=>{llamadas.push(["esperar",candidatos]);return {sala:{monitor:{id,estado:"ACTIVO",esperaFinal:{}}}};}
    },
    radioEnBoxesVista:p=>p.id==="bea",pintarDirUI(){},
    document:{getElementById:()=>({})},errorMonitorDir(err){throw err;},alert(){}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.esperarCierreMonitorDir();
  await new Promise(setImmediate);
  assert.deepEqual(llamadas,["recuperar","cola",["esperar",["ana"]]]);
});

test("el cierre de Dirección anuncia, recupera y confirma en orden", async () => {
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-director-monitor.js"),"utf8");
  const inicio=codigo.indexOf("function finalizarMonitorDir(forzar) {");
  const fin=codigo.indexOf("function marcarInicioMonitorDir(id) {",inicio);
  const llamadas=[], ctx={
    rootCache:{sala:{monitor:{id:"m1",estado:"ACTIVO"}}},
    _monitorFinPendiente:false,_monitorFinReintento:0,_esperaCierreReintentoDir:0,
    FB:"/circuito",Date,Promise,Math,Object,Number,console,
    mxMonitor:{
      solicitarCierreDireccion:async(base,id)=>{llamadas.push("anunciar");return {sala:{monitor:{id,estado:"ACTIVO",cierreTs:1000}}};},
      esperarCola:async()=>{llamadas.push("cola");},
      confirmarCierre:async()=>{llamadas.push("confirmar");return {cambiado:true,sala:{monitor:{id:"m1",estado:"FINALIZADO"}}};}
    },
    mxRecuperarPasosAntesDeCerrar:async()=>{llamadas.push("recuperar");},
    manejarEventoAntena(){},ahoraSrv:()=>2000,setTimeout:fn=>{fn();},
    document:{getElementById:()=>({})},pintarDirUI(){},guardarResultadosAutomaticosDir(){},
    errorMonitorDir(err){throw err;},alert(){}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.confirmarCierreMonitorDir(false);
  await new Promise(setImmediate);
  assert.deepEqual(llamadas,["anunciar","recuperar","cola","confirmar"]);
});

test("preparar reloj conserva resultados y rechaza sesiones activas", async () => {
  const e=crearFirebase(),{id}=iniciar(e);
  await assert.rejects(e.monitor.prepararReloj("/circuito"),/Finaliza/);
  e.state.sala.monitor.estado="FINALIZADO";
  e.state.sala.estado="WARMUP";
  await assert.rejects(e.monitor.prepararReloj("/circuito"),/Finaliza/);
  e.state.sala.estado="ESPERA";
  const res=await e.monitor.prepararReloj("/circuito");
  assert.equal(res.sala.relojPreparado,true);
  assert.equal(res.sala.monitor.id,id);
  assert.equal(res.sala.monitor.estado,"FINALIZADO");
});

test("la proyección anterior no sobrescribe otra sesión ni una limpieza", async () => {
  const e = crearFirebase(), { inicio, id, p } = iniciar(e, "NORMAL");
  e.state.ahora = inicio + 6000;
  const res = await e.monitor.registrar("/circuito", id, "ana", p, e.state.ahora, 5000);
  await e.monitor.proyectar("/circuito", res.sala.monitor, "ana");
  await e.monitor.limpiarPiloto("/circuito", "ana", res.sala.monitor);
  await e.monitor.proyectar("/circuito", res.sala.monitor, "ana");
  assert.equal(e.state.pilotos.ana.vueltas, 0);
  e.state.pilotos.ana.monitorInicio = inicio + 500;
  e.state.pilotos.ana.vueltas = 7;
  await e.monitor.limpiarPiloto("/circuito", "ana", res.sala.monitor);
  assert.equal(e.state.pilotos.ana.vueltas, 7);
});

test("las vueltas de entrenamiento no escriben ni en historial personal ni en el ranking", () => {
  const elementos = {};
  const hist = [], peticiones = [], voces = [];
  const root = { sala: { monitor: { modo: "ENTRENAMIENTO", participantes: { ana: { vueltas: 2, mejorMs: 5000, tiempos: [{ms:6000},{ms:5000}] } } } } };
  const context = {
    mxGar: { _s: { hist, cfg: { uid:"ana", getRoot:() => root, onSpeak: t => voces.push(t) } } },
    document: { getElementById: id => elementos[id] ||= { textContent:"" } },
    fmt: ms => String(ms), fmtVoz: ms => String(ms), fetch: (...args) => { peticiones.push(args); },
    localStorage: { setItem: () => { throw new Error("No debe guardar historial"); } }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "mx-tiempos.js"), "utf8"), context);
  context.mxGar.procesarMiVuelta(5000, 5000, [], "ultima", "bolsillo");
  assert.equal(peticiones.length, 0);
  assert.equal(hist.length, 0);
  assert.match(voces[0], /mejor vuelta personal/);
  assert.doesNotMatch(voces[0], /líder|posición|del mejor/);
});

test("el crono muestra transcurrido y restante en entrenamiento, y restante en carrera", () => {
  const elementos = {};
  const m = { id:"sesion", inicio:1000, duracionMin:5, modo:"ENTRENAMIENTO", estado:"ACTIVO" };
  let ahora = 61000;
  const context = {
    rootCache:{ sala:{ monitor:m }, pilotos:{}, garaje:{} },
    document:{ visibilityState:"visible",addEventListener(){},getElementById:id => elementos[id] ||= { style:{}, value:"", textContent:"", innerHTML:"", querySelectorAll:() => [] }, querySelectorAll:()=>[] },
    localStorage:{ getItem:() => null }, ordenarPilotos:() => [],
    mxMonitor:{ inicioCrono:x => x.inicio, limite:x => x.duracionMin ? x.inicio + x.duracionMin * 60000 : 0, pendientes:() => [] },
    ahoraSrv:() => ahora, Date:class extends Date {static now(){return ahora;}}, performance:{now:()=>ahora}, _offSrv:0,
    formatearMinutosSegundos:ms => String(ms), mxCabeceraTv:() => "", circNom:"Circuito",
    esc:String, console
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "mx-director-monitor.js"), "utf8"), context);
  context.vocesMonitorDir = () => {};
  context.pintarMonitorDir();
  assert.equal(elementos.monitorReloj.textContent, "60000");
  assert.match(elementos.monitorEstado.textContent, /Tiempo transcurrido · Restante 240000/);
  m.estado = "FINALIZADO"; m.fin = 301000; ahora = 301000;
  context.pintarMonitorDir();
  assert.equal(elementos.monitorReloj.textContent, "300000");
  assert.match(elementos.monitorEstado.textContent, /Manga finalizada.*Restante 0/);
  context.rootCache.sala.relojPreparado = true;
  context.pintarMonitorDir();
  assert.equal(elementos.monitorReloj.textContent, "0");
  assert.equal(elementos.monitorModo.textContent, "ESPERANDO MANGA");
  assert.equal(context.rootCache.sala.monitor.id, "sesion");
  context.rootCache.sala.relojPreparado = false;
  m.modo = "NORMAL"; m.estado = "ACTIVO"; ahora = 61000;
  context.pintarMonitorDir();
  assert.equal(elementos.monitorReloj.textContent, "240000");
  context.rootCache.sala.estado = "WARMUP"; context.rootCache.sala.tsInicio = ahora + 120000;
  context.pintarMonitorDir();
  assert.equal(elementos.monitorModo.textContent, "WARM-UP");
  assert.equal(elementos.monitorReloj.textContent, "120000");
  assert.match(elementos.monitorEstado.textContent, /Warm-Up/);
});
test("el reloj usa tiempo monotónico entre fotogramas y resincroniza al volver a primer plano",()=>{
  let reloj=1000000,mono=50,visible;
  const elementos={monitorReloj:{style:{}},monitorEstado:{}};
  const ctx={_dirIniciado:true,rootCache:{sala:{monitor:{inicio:990000,inicioCrono:990000,estado:"ACTIVO",modo:"ENTRENAMIENTO",duracionMin:0}}},
    Date:class extends Date{static now(){return reloj;}},performance:{now:()=>mono},_offSrv:0,
    document:{visibilityState:"visible",getElementById:id=>elementos[id],querySelectorAll:()=>[],addEventListener:(event,fn)=>{if(event==="visibilitychange")visible=fn;}},
    mxMonitor:{inicioCrono:m=>m.inicioCrono,limite:()=>0},formatearMinutosSegundos:ms=>Math.round(ms),requestAnimationFrame:()=>1};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-director-monitor.js"),"utf8"),ctx);
  ctx.iniciarRelojMonitorDir();ctx.actualizarRelojMonitorDir();assert.equal(elementos.monitorReloj.textContent,10000);
  reloj+=60000;mono+=123.4;ctx.actualizarRelojMonitorDir();assert.equal(elementos.monitorReloj.textContent,10123);
  visible();ctx.actualizarRelojMonitorDir();assert.equal(elementos.monitorReloj.textContent,70000);
});

test("el cronómetro integrado espera el primer paso aunque el piloto conserve una marca anterior",()=>{
  const elementos={
    vivoRelojP:{textContent:""},relBol:{textContent:""},barLipoP:{style:{}},lblLipoP:{},
    pilotoIntegradoDir:{getAttribute:()=>""}
  };
  const ctx={dirPilotoOn:true,uid:"ana",rootCache:{sala:{estado:"EN_CURSO",tsInicio:90000,modoJuego:"ENTRENAMIENTO",
      monitor:{estado:"ACTIVO",esperarPrimerPaso:true,participantes:{}}},pilotos:{ana:{tsUltimoPaso:95000}}},
    document:{getElementById:id=>elementos[id]},ahoraSrv:()=>100000,fmtCrono:String,
    mxMonitor:{caducada:()=>false},actualizarCronosDir(){}};
  vm.createContext(ctx);
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-director-main.js"),"utf8");
  vm.runInContext(codigo.slice(codigo.indexOf("function actualizarTandaDirector("),codigo.indexOf("function sincronizarCronosDireccion()")),ctx);
  ctx.actualizarTandaDirector(true);
  assert.equal(elementos.vivoRelojP.textContent,"00:00.000");
  assert.equal(elementos.relBol.textContent,"EN ESPERA");
});

test("las diferencias de clasificación de dirección conservan milésimas y signo", () => {
  const context={Number,Math,String};
  vm.createContext(context);
  const core=fs.readFileSync(path.join(__dirname,"..","mx-core.js"),"utf8");
  vm.runInContext(core.slice(core.indexOf("function formatearMinutosSegundos("),core.indexOf("function hashTxt(")),context);
  const codigo=fs.readFileSync(path.join(__dirname,"..","mx-director-monitor.js"),"utf8");
  vm.runInContext(codigo.slice(codigo.indexOf("function diferenciaMonitor("),codigo.indexOf("function pintarMonitorDir(")),context);
  assert.equal(context.diferenciaMonitor({id:"b",mejorMs:30215},{id:"a",mejorMs:30000},{modo:"REY"}),"+00:00.215");
  assert.equal(context.diferenciaMonitor({id:"b",mejorMs:30000},{id:"a",mejorMs:30000},{modo:"REY"}),"+00:00.000");
  assert.equal(context.diferenciaMonitor({id:"b",tsUltimoPaso:165120},{id:"a",tsUltimoPaso:100000},{modo:"NORMAL"}),"+01:05.120");
});
