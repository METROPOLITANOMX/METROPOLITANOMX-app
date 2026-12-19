"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const codigo = fs.readFileSync(path.join(__dirname, "..", "mx-piloto.js"), "utf8");

test("salida individual espera primer paso y descarta vueltas que superan el límite", () => {
  let ahora = 1000, mensaje;
  const voces = [], elementos = {};
  const iframe = { contentWindow:{} };
  const sesion = { fase:"en_curso", inicio:0, ultimoPaso:0, pasoRecibido:0, maxLapMs:60000, vueltaInvalidada:false, vueltas:0, tiempos:[], mejor:0, iframe, calibrada:true };
  const ctx = {
    _soloIndividual:sesion, performance:{ now:() => ahora, timeOrigin:100000 }, window:{ addEventListener:(nombre, fn) => { if (nombre === "message") mensaje = fn; } },
    rootCache:{sala:{minLapSec:7}}, usarSalaAmistosa:() => false,
    location:{ origin:"https://local" }, camaraIndividualLista:() => true, mxHablar:t => voces.push(t), hablarVueltaP:t=>voces.push(t), mxCancelarIngeniero(){}, evaluarIngeniero(){}, vozP:true,
    ahoraSrv:() => 123456789, avisarPasoMetaP(){}, sincronizarHistorialIndividual(){}, guardarResultadoIndividual(){}, registrarUsoMantenimientoP(){}, pintarVueltasSoloP(){}, mxBeep(){}, textoTiemposIndividual:() => "", fmtVoz:String,
    document:{ getElementById:id => elementos[id] ||= {} }
  };
  vm.createContext(ctx);
  const inicioMensaje=codigo.indexOf('window.addEventListener("message", function(ev)');
  vm.runInContext(codigo.slice(inicioMensaje, codigo.indexOf('document.addEventListener("visibilitychange"',inicioMensaje)), ctx);
  function paso(n) { mensaje({ origin:"https://local", source:iframe.contentWindow, data:{tipo:"mx-solo-antena", paso:n} }); }
  paso(1);
  assert.equal(sesion.vueltas, 0); assert.equal(sesion.ultimoPaso, 1000);
  ahora = 11000; paso(2);
  assert.equal(sesion.vueltas, 1); assert.equal(sesion.mejor, 10000);
  ahora = 71001; paso(3);
  assert.equal(sesion.vueltas, 1); assert.equal(sesion.mejor, 10000);
  assert.match(voces.at(-1), /Vuelta anulada/);
  ahora = 78001; paso(4);
  assert.equal(sesion.vueltas, 2); assert.equal(sesion.mejor, 7000);
  ahora = 85000;
  mensaje({origin:"https://local",source:iframe.contentWindow,data:{tipo:"mx-solo-antena",paso:5,monoTs:184000}});
  assert.equal(sesion.vueltas,2);
  ahora = 90000;
  mensaje({origin:"https://local",source:iframe.contentWindow,data:{tipo:"mx-solo-antena",paso:6,monoTs:185001}});
  assert.equal(sesion.vueltas,3); assert.equal(sesion.ultima,7000);
});

test("el modo Solo Libre conserva el tiempo máximo configurado",()=>{
  const elementos={};
  function elemento(id){
    if(!elementos[id])elementos[id]={value:id==="selModoSolo"?"LIBRE":"",style:{},classList:{remove(){}},
      setAttribute(){},appendChild(){},textContent:"",disabled:false};
    return elementos[id];
  }
  const ctx={
    _soloIndividual:null,_resultadoIndividualPendiente:null,_modoOfflineP:true,_tCal10:null,_soloHeartbeatP:0,
    uid:"ana",circId:"circuito",rootCache:{sala:{maxLapSec:12}},amistosaId:"",
    window:{isSecureContext:true},location:{origin:"https://local"},document:{visibilityState:"visible",getElementById:elemento,createElement:()=>elemento("iframe")},
    localStorage:{getItem:()=>null,setItem(){}},performance:{now:()=>1000},mxMonitor:{maximoVuelta:s=>Number(s.maxLapSec)*1000},
    mxGar:{cerrarCamaras(){}},mxTrazadoGps:{usarMeta:()=>true},motoActivaSnapshot:()=>({setup:{},colores:[]}),
    desbloquearAudioP(){},mxCancelarVoz(){},conexionDisponiblePiloto:()=>true,publicarEstadoSoloP(){},
    pintarVueltasSoloP(){},textoTiemposIndividual:()=>"",actualizarModoOfflineUIP(){},pedirConfirmacionLipoSalidaP(){},actualizarSalidaIndividual(){},
    vozP:false,mxHablar(){},getTratoPiloto:()=>"piloto",hablarEnCola(){},setInterval:()=>1
  };
  vm.createContext(ctx);
  const inicio=codigo.indexOf("function modoSalidaIndividualP()");
  vm.runInContext(codigo.slice(inicio,codigo.indexOf("function camaraIndividualLista(",inicio)),ctx);
  ctx.prepararSalidaIndividual(true);
  assert.equal(ctx._soloIndividual.modoSolo,"LIBRE");
  assert.equal(ctx._soloIndividual.maxLapMs,12000);
});

test("Solo ignora pasos durante la pausa y descarta la vuelta interrumpida al reanudar", () => {
  let ahora=10000, mensaje;
  const iframe={contentWindow:{}}, elementos={};
  const sesion={fase:"en_curso",inicio:1000,ultimoPaso:1000,pasoRecibido:1,maxLapMs:60000,
    pausado:true,vueltas:0,tiempos:[],mejor:0,iframe,calibrada:true};
  const ctx={_soloIndividual:sesion,performance:{now:()=>ahora,timeOrigin:100000},
    window:{addEventListener:(n,fn)=>{if(n==="message")mensaje=fn;}},location:{origin:"https://local"},
    rootCache:{sala:{minLapSec:5}},usarSalaAmistosa:()=>false,camaraIndividualLista:()=>true,
    mxHablar(){},hablarVueltaP(){},mxCancelarIngeniero(){},evaluarIngeniero(){},vozP:true,
    ahoraSrv:()=>1,avisarPasoMetaP(){},sincronizarHistorialIndividual(){},guardarResultadoIndividual(){},registrarUsoMantenimientoP(){},pintarVueltasSoloP(){},mxBeep(){},textoTiemposIndividual:()=>"",fmtVoz:String,
    document:{getElementById:id=>elementos[id] ||= {}}};
  vm.createContext(ctx);
  const inicio=codigo.indexOf('window.addEventListener("message", function(ev)');
  vm.runInContext(codigo.slice(inicio,codigo.indexOf('document.addEventListener("visibilitychange"',inicio)),ctx);
  const paso=(n,monoTs)=>mensaje({origin:"https://local",source:iframe.contentWindow,data:{tipo:"mx-solo-antena",paso:n,monoTs}});
  paso(2,110000); assert.equal(sesion.ultimoPaso,1000);
  sesion.pausado=false;sesion.reanudadoMono=15000;sesion.vueltaInvalidada=true;ahora=16000;
  paso(3,114000); assert.equal(sesion.ultimoPaso,1000);
  paso(4,116000); assert.equal(sesion.vueltas,0); assert.equal(sesion.ultimoPaso,16000);
  ahora=22000; paso(5,122000); assert.equal(sesion.vueltas,1); assert.equal(sesion.mejor,6000);
});

test("salida amistosa usa el primer paso como base y no como vuelta", async () => {
  const p = { nombre:"Ana", dorsal:"5", tsUltimoPaso:0, vueltas:0 };
  const sala = { estado:"EN_CURSO", tsInicio:1000, inicioCrono:0, esperarPrimerPaso:true, heatId:"h", minLapSec:5 };
  const escrituras = [], ctx = {
    uid:"ana", amistosaCache:{ hostUid:"ana", pilotos:{ana:p}, sala }, _amLockVta:{},sincronizarHistorialAmistosoLocal(){},
    usarSalaAmistosa:() => true, ahoraSrv:() => 10000, rutaSalaAmistosa:() => "/amistosa", mxMonitor:{
      maximoVuelta:s => s.maxLapSec == null ? 60000 : s.maxLapSec * 1000,
      minimoVuelta:(s, solicitado, manual) => Math.max(900, (Number(s.minLapSec) > 0 ? Number(s.minLapSec) : manual ? 4 : 5) * 1000, solicitado || 0)
    },
    escribirSalaAmistosa:(url, metodo, datos) => { escrituras.push({url,metodo,datos}); return Promise.resolve(); },
    pintarSalaUI(){}, renderSalaAmistosa(){}, mostrarErrorSalaAmistosa(err){ throw err; },
    difVozAmistosa:() => "", fmt:String, fmtVoz:String, alert(){}, document:{getElementById:() => ({})}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function registrarVueltaAmistosa("), codigo.indexOf("function cmdSalaAmistosa(")), ctx);
  ctx.registrarVueltaAmistosa("ana", 10000, false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(p.vueltas, 0); assert.equal(p.tsUltimoPaso, 10000); assert.equal(sala.inicioCrono, 10000);
  assert.equal(escrituras[0].datos["sala/inicioCrono"], 10000);
  ctx.registrarVueltaAmistosa("ana", 18000, false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(p.vueltas, 1); assert.equal(p.ultimaMs, 8000);
  ctx.registrarVueltaAmistosa("ana", 78001, false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(p.vueltas, 1); assert.equal(p.mejorMs, 8000); assert.equal(p.tsUltimoPaso, 78001);
  ctx.registrarVueltaAmistosa("ana", 85001, false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(p.vueltas, 2); assert.equal(p.ultimaMs, 7000);
});

test("una sesión anterior sin monitor espera el primer paso real antes de contar", async () => {
  const p={nombre:"Ana",tsUltimoPaso:0,vueltas:0},sala={estado:"EN_CURSO",tsInicio:1000};
  const elementos={},escrituras=[];
  const ctx={
    uid:"ana",rootCache:{sala,pilotos:{ana:p}},_lockVtaLocal:{},_soloIndividual:null,FB:"/circuito",
    usarSalaAmistosa:()=>false,asegurarPilotoLocal:()=>p,esPilotoActivo:()=>true,ahoraSrv:()=>10000,
    mxMonitor:{minimoVuelta:(s,solicitado,manual)=>Math.max(900,(Number(s.minLapSec)>0?Number(s.minLapSec):manual?4000:5000),solicitado||0),maximoVuelta:s=>s.maxLapSec==null?60000:Number(s.maxLapSec)*1000},
    document:{getElementById:id=>elementos[id] ||= {}},
    fetch:(url,opts)=>{escrituras.push(JSON.parse(opts.body));return Promise.resolve({ok:true});}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function registrarVuelta("),codigo.indexOf("function sumarVueltaManual")),ctx);
  ctx.registrarVuelta("ana",10000,true);
  assert.equal(p.tsUltimoPaso,0);assert.match(elementos.lblDeltaVivo.textContent,/primer paso/);
  ctx.registrarVuelta("ana",10000,false);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.tsUltimoPaso,10000);assert.equal(p.vueltas,0);
  assert.equal(escrituras[0].tsUltimoPaso,10000);
});
test("el cronometraje legado del piloto reinicia al superar el máximo sin contar la vuelta",async()=>{
  const p={nombre:"Ana",tsUltimoPaso:1000,vueltas:3},sala={estado:"EN_CURSO",tsInicio:1000,minLapSec:5,maxLapSec:10};
  const escrituras=[],ctx={
    uid:"ana",rootCache:{sala,pilotos:{ana:p}},_lockVtaLocal:{},_soloIndividual:null,FB:"/circuito",
    usarSalaAmistosa:()=>false,asegurarPilotoLocal:()=>p,esPilotoActivo:()=>true,ahoraSrv:()=>12001,
    mxMonitor:{
      minimoVuelta:(s,solicitado,manual)=>Math.max(900,(Number(s.minLapSec)>0?Number(s.minLapSec):manual?4000:5000),solicitado||0),
      maximoVuelta:s=>s.maxLapSec==null?60000:Number(s.maxLapSec)*1000
    },
    document:{getElementById:()=>({textContent:""})},
    fetch:(url,opts)=>{escrituras.push(JSON.parse(opts.body));return Promise.resolve({ok:true});}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function registrarVuelta("),codigo.indexOf("function sumarVueltaManual")),ctx);
  ctx.registrarVuelta("ana",12001,false,true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.vueltas,3);assert.equal(p.tsUltimoPaso,12001);assert.equal(escrituras[0].vueltas,undefined);
  assert.equal(escrituras[0].vueltaInvalidada,false);assert.equal(escrituras[0].invalidacionTs,11000);
});

test("reloj en pista avanza por reloj monotónico y respeta espera, vuelta anulada y parada", () => {
  let mono=100, epoch=100000;
  const elementos={};
  const ctx={
    document:{getElementById:id => elementos[id] ||= {textContent:""}},
    performance:{now:() => mono}, Date:{now:() => epoch}, _anclaRelojPiloto:null, _offSrv:0,
    _soloIndividual:null, _deteniendoTandaP:false, uid:"ana", amistosaCache:{}, usarSalaAmistosa:() => false,
    rootCache:{sala:{estado:"EN_CURSO",tsInicio:99000,monitor:{participantes:{ana:{tsUltimoPaso:99000}}}},pilotos:{ana:{}}},
    mxMonitor:{caducada:() => false}, fmtCrono:s => s.toFixed(3), fmt:n => n ? String(n) : "--"
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function actualizarRelojFluidoP()"),codigo.indexOf("function iniciarRelojFluidoP()")),ctx);
  ctx.actualizarRelojFluidoP();
  assert.equal(elementos.vivoReloj.textContent,"1.000");
  epoch+=90000; mono+=123;
  ctx.actualizarRelojFluidoP();
  assert.equal(elementos.vivoReloj.textContent,"1.123");
  ctx.rootCache.sala.monitor.participantes.ana.vueltaInvalidada=true;
  ctx.actualizarRelojFluidoP();
  assert.equal(elementos.vivoReloj.textContent,"00:00.000");
  assert.match(elementos.relBol.textContent,/VUELTA ANULADA/);
  ctx.rootCache.sala.monitor.participantes.ana.detencionTs=100001;
  ctx.actualizarRelojFluidoP();
  assert.equal(elementos.relBol.textContent,"TANDA DETENIDA");
  ctx.rootCache.sala={estado:"EN_CURSO",tsInicio:99000,monitor:{esperarPrimerPaso:true,participantes:{ana:{}}}};
  ctx.actualizarRelojFluidoP();
  assert.equal(elementos.relBol.textContent,"EN ESPERA");
  ctx.rootCache.sala={estado:"EN_CURSO",tsInicio:99000,monitor:{esperarPrimerPaso:true,participantes:{}}};
  ctx.rootCache.pilotos={ana:{tsUltimoPaso:100000}};
  ctx.actualizarRelojFluidoP();
  assert.equal(elementos.vivoReloj.textContent,"00:00.000");
  assert.equal(elementos.relBol.textContent,"EN ESPERA");
  ctx._soloIndividual={fase:"en_curso",ultimoPaso:100,camOk:true,ultima:12000,mejor:11000};
  ctx.actualizarRelojFluidoP();
  assert.equal(elementos.vivoReloj.textContent,"0.123");
  assert.equal(elementos.lblMejorVivo.textContent,"Mejor: 11000");
});

test("parada personal requiere tanda habilitada y confirmación", () => {
  let aceptada=false, paradas=0, amistosa=false;
  const boton={disabled:true};
  const ctx={
    document:{getElementById:() => boton}, uid:"ana", _soloIndividual:null, _deteniendoTandaP:false, amistosaCache:{sala:{estado:"EN_CURSO"}},
    rootCache:{sala:{monitor:{modo:"ENTRENAMIENTO",estado:"ACTIVO",participantes:{ana:{}}}}},
    usarSalaAmistosa:() => amistosa, confirm:() => aceptada, finalizarTandaPiloto:() => {paradas++; }
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function actualizarBotonParadaPersonalP()"),codigo.indexOf("function cambioMenuAmistoso()")),ctx);
  ctx.actualizarBotonParadaPersonalP();
  assert.equal(boton.disabled,false);
  ctx.confirmarParadaPersonalP();
  assert.equal(paradas,0);
  aceptada=true;
  ctx.confirmarParadaPersonalP();
  assert.equal(paradas,1);
  amistosa=true; ctx.actualizarBotonParadaPersonalP();
  assert.equal(boton.disabled,false);
  ctx.amistosaCache.sala.estado="FINISHED"; ctx.actualizarBotonParadaPersonalP();
  assert.equal(boton.disabled,true);
  ctx._soloIndividual={}; ctx.actualizarBotonParadaPersonalP();
  assert.equal(boton.disabled,false);
});

test("parada desde pista y radio alcanza amistosa, manga oficial y sala legacy", async () => {
  const elementos = {};
  const sala = {estado:"EN_CURSO", monitor:{id:"m", estado:"ACTIVO", modo:"NORMAL"}};
  let amistosa = true, llamado = "";
  const ctx = {
    Promise, console, _deteniendoTandaP:false, _soloIndividual:null, uid:"ana", FB:"/circuito",
    rootCache:{sala}, amistosaCache:{sala:{estado:"EN_CURSO"}},
    usarSalaAmistosa:() => amistosa,
    document:{getElementById:id => elementos[id] ||= {}},
    finalizarMangaAmistosa:(motivo, piloto) => { llamado = motivo + ":" + piloto; return Promise.resolve(true); },
    mxMonitor:{finalizar:async (fb,id,forzar) => { llamado = id + ":" + forzar; return {cambiado:true,sala:{estado:"FINISHED"}}; }},
    cerrarMonitorPiloto:monitor => ctx.mxMonitor.finalizar(ctx.FB,monitor.id,true),
    pintarSalaUI(){}, cmdSalaAmistosa:estado => { llamado = estado; }
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function finalizarTandaPiloto()"), codigo.indexOf("function cambioMenuAmistoso()")),ctx);
  await ctx.finalizarTandaPiloto();
  assert.equal(llamado, "Parada desde pista:true");
  amistosa = false;
  await ctx.finalizarTandaPiloto();
  assert.equal(llamado, "m:true");
  ctx.rootCache.sala = {estado:"EN_CURSO"};
  await ctx.finalizarTandaPiloto();
  assert.equal(llamado, "ESPERA");
});

test("una amistosa guarda ambas copias y finaliza en una sola operación, con reintento", async () => {
    let fallando = true, errores = 0;
    const rutas = [], sala = {estado:"EN_CURSO",heatId:"h",diaKey:"dia",cierreTs:1000};
    const ctx = {
      Promise, _amUltFin:"", _amFinAuthIdP:"", _amColaPasos:[], amistosaId:"1234", circId:"c", FB_ROOT:"/root", uid:"ana", ahoraSrv:() => 61000,
      amistosaCache:{sala,hostUid:"ana",status:"ACTIVE"}, asegurarOrganizadorAmistoso:() => true, usarSalaAmistosa:() => true,
      fbJson:async()=>ctx.amistosaCache, mxEventosOrdenados:()=>[], manejarEventoSalaAmistosa(){},
      construirResultadoAmistoso:() => ({final:100,res:[{nombre:"Ana"}]}), claveDiaAmistosa:() => "dia",
      rutaSalaAmistosa:() => "/sala", escribirSalaAmistosa:async (ruta, metodo, datos) => {
        rutas.push({ruta,metodo,datos});
        if (fallando) throw new Error("sin conexión");
      },
      mostrarErrorSalaAmistosa:() => errores++, sincronizarHistorialAmistosoLocal(){},
      renderSalaAmistosa(){}, pintarSalaUI(){}
    };
    vm.createContext(ctx);
    vm.runInContext(codigo.slice(codigo.indexOf("function finalizarMangaAmistosa("),codigo.indexOf("function detenerMangaAmistosa(")),ctx);
    assert.equal(await ctx.finalizarMangaAmistosa("Parada"),false);
    assert.equal(sala.estado,"EN_CURSO");
    assert.equal(ctx._amUltFin,"");
    assert.equal(errores,1);
    fallando=false; rutas.length=0;
    assert.equal(await ctx.finalizarMangaAmistosa("Parada"),true);
    assert.equal(sala.estado,"FINISHED");
    assert.equal(rutas.length,1);
    assert.equal(rutas[0].ruta,"/root.json"); assert.equal(rutas[0].metodo,"PATCH");
    assert.ok(rutas[0].datos["resultados_dia_amistosas/c/dia/1234_h"]);
    assert.ok(rutas[0].datos["amistosas/c/1234/resultados/h"]);
    assert.equal(rutas[0].datos["amistosas/c/1234/sala/estado"],"FINISHED");
});

test("los pasos amistosos fallidos se reintentan en orden antes de finalizar", async () => {
  let fallo=true; const intentos=[],timers=[],avisos=[];
  const ctx={
    Promise,console,amistosaId:"1234",uid:"ana",amistosaCache:{hostUid:"ana",sala:{estado:"EN_CURSO",tsInicio:1000},pilotos:{ana:{}}},
    _amEventosVistos:{},_amColaPasos:[],_amProcesandoPaso:false,usarSalaAmistosa:()=>true,ahoraSrv:()=>10000,
    registrarVueltaAmistosa:async (uid,ts)=>{intentos.push(ts);if(fallo)throw new Error("offline");},
    setTimeout:fn=>timers.push(fn),document:{getElementById:()=>({})}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function manejarEventoSalaAmistosa("),codigo.indexOf("function renderSalaAmistosa(")),ctx);
  ctx.avisarPasoAmistoso=err=>avisos.push(err.message);
  ctx.manejarEventoSalaAmistosa({antId:"ant_1",ts:2000,pilotoUid:"ana"});
  ctx.manejarEventoSalaAmistosa({antId:"ant_1",ts:9000,pilotoUid:"ana"});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(intentos,[2000]); assert.equal(ctx._amColaPasos.length,2); assert.equal(avisos.length,1);
  fallo=false; timers.shift()();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(intentos,[2000,2000,9000]); assert.equal(ctx._amColaPasos.length,0);
});

test("una vuelta amistosa fallida revierte el estado local y puede reintentarse", async () => {
  let fallo=true; const escritos=[];
  const p={nombre:"Ana",dorsal:"5",vueltas:1,tsUltimoPaso:10000,tiempos:[{ms:7000}]};
  const sala={estado:"EN_CURSO",tsInicio:1000,heatId:"h",minLapSec:5};
  const ctx={
    uid:"ana",amistosaCache:{hostUid:"ana",pilotos:{ana:p},sala},_amLockVta:{},
    usarSalaAmistosa:()=>true,ahoraSrv:()=>16000,rutaSalaAmistosa:()=>"/room",
    mxMonitor:{maximoVuelta:()=>60000,minimoVuelta:(s,solicitado,manual)=>Math.max(900,(Number(s.minLapSec)>0?Number(s.minLapSec):manual?4000:5000),solicitado||0)},escribirSalaAmistosa:async (url,method,datos)=>{
      escritos.push({url,method,datos});if(fallo)throw new Error("offline");
    },
    difVozAmistosa:()=>"",fmt:String,fmtVoz:String,pintarSalaUI(){},renderSalaAmistosa(){},
    sincronizarHistorialAmistosoLocal(){},document:{getElementById:()=>({})}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function registrarVueltaAmistosa("),codigo.indexOf("function cmdSalaAmistosa(")),ctx);
  await assert.rejects(ctx.registrarVueltaAmistosa("ana",16000,false),/offline/);
  assert.equal(p.vueltas,1); assert.equal(p.tsUltimoPaso,10000);
  assert.equal(escritos[0].url,"/room.json");
  assert.equal(escritos[0].datos["pilotos/ana/vueltas"],2);
  assert.equal(escritos[0].datos["sala/ultPasoTs"],16000);
  fallo=false;
  await ctx.registrarVueltaAmistosa("ana",16000,false);
  assert.equal(p.vueltas,2); assert.equal(p.ultimaMs,6000);
});

test("warmup y salida amistosa actualizan sala y pilotos conjuntamente", async () => {
  for (const warmup of [true,false]) {
    let fallo=true; const escritos=[],errores=[];
    const sala={estado:"ESPERA",modoJuego:"NORMAL"}, piloto={nombre:"Ana",vueltas:3};
    const ctx={
      amistosaCache:{sala,pilotos:{ana:piloto},antenas:{},garaje:{}}, uid:"ana",
      asegurarOrganizadorAmistoso:()=>true,evaluarChecklistSalidaP:()=>({metaLista:true,completo:true}),pedirConfirmacionLipoSalidaP:()=>false,
      ahoraSrv:()=>1000,mxExigirReloj:()=>true,mxAvisarSalidaTardia(){},claveDiaAmistosa:()=>"dia",rutaSalaAmistosa:()=>"/room",
      mxMonitor:{maximoVuelta:()=>60000,crear:()=>({})},rootCache:{sala:{}},motoActivaSnapshot:()=>({setup:{}}),
      escribirSalaAmistosa:async (url,metodo,datos)=>{escritos.push({url,metodo,datos});if(fallo)throw new Error("offline");},
      mostrarErrorSalaAmistosa:err=>errores.push(err.message),mxHablar(){},vozP:true,renderSalaAmistosa(){},pintarSalaUI(){},alert(){},
      Math, JSON
    };
    vm.createContext(ctx);
    vm.runInContext(codigo.slice(codigo.indexOf("function reiniciarDatosMangaAmistosa("),codigo.indexOf("function construirResultadoAmistoso(")),ctx);
    const iniciar=warmup ? ctx.iniciarWarmupAmistosa : ctx.salidaVallaAmistosa;
    iniciar(); await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sala.estado,"ESPERA"); assert.equal(piloto.vueltas,3); assert.equal(errores.length,1);
    assert.equal(escritos.length,1); assert.equal(escritos[0].url,"/room.json");
    assert.ok(escritos[0].datos.pilotos);
    assert.equal(warmup ? escritos[0].datos.sala.estado : escritos[0].datos["sala/estado"],warmup ? "WARMUP" : "VALLA_MX");
    fallo=false; iniciar(); await new Promise(resolve=>setImmediate(resolve));
    assert.equal(ctx.amistosaCache.sala.estado,warmup ? "WARMUP" : "VALLA_MX");
  }
});

test("una nueva manga amistosa no reemplaza una activa y usa otro identificador tras finalizar",async()=>{
  const escritos=[],avisos=[],sala={estado:"EN_CURSO",heatId:"anterior",diaKey:"ayer"};
  const ctx={amistosaCache:{sala,pilotos:{},garaje:{},antenas:{}},asegurarOrganizadorAmistoso:()=>true,
    evaluarChecklistSalidaP:()=>({metaLista:true,completo:true}),pedirConfirmacionLipoSalidaP:()=>false,alert:t=>avisos.push(t),ahoraSrv:()=>1000,mxExigirReloj:()=>true,mxAvisarSalidaTardia(){},
    claveDiaAmistosa:()=>"hoy",mxMonitor:{maximoVuelta:()=>60000},rootCache:{sala:{}},
    rutaSalaAmistosa:()=>"/room",escribirSalaAmistosa:async(url,method,datos)=>escritos.push(datos),
    renderSalaAmistosa(){},pintarSalaUI(){},mxHablar(){},mostrarErrorSalaAmistosa:e=>{throw e;},vozP:true,Math,JSON};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function reiniciarDatosMangaAmistosa("),codigo.indexOf("function construirResultadoAmistoso(")),ctx);
  ctx.salidaVallaAmistosa();ctx.iniciarWarmupAmistosa();
  assert.equal(escritos.length,0);assert.equal(avisos.length,2);
  sala.estado="FINISHED";
  ctx.salidaVallaAmistosa();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(escritos[0]["sala/heatId"],"1000");
  assert.equal(escritos[0]["sala/diaKey"],"hoy");
  assert.equal(escritos[0]["sala/cierreTs"],null);
});

test("parada legacy no muestra éxito ni cambia la sala si falla Firebase", async () => {
  const sala={estado:"EN_CURSO",tsInicio:1000}, voces=[], avisos=[];
  let ok=false;
  const ctx={
    Promise, console, FB:"/circuito", rootCache:{sala,pilotos:{},antenas:{},garaje:{}},
    desbloquearAudioP(){},usarSalaAmistosa:()=>false,evaluarChecklistSalidaP:()=>({}),mxAvisarSalidaTardia(){},
    mxGar:{finalizarTandaLocal(){}}, ahoraSrv:()=>2000, mxHablar:t=>voces.push(t),vozP:true,
    fetch:async()=>({ok,status:503}), actualizarSemaforoP(){}, alert:t=>avisos.push(t)
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function cmdSalaAmistosa("),codigo.indexOf("function calibrarConCuenta10(")),ctx);
  await ctx.cmdSalaAmistosa("ESPERA");
  assert.equal(sala.estado,"EN_CURSO");
  assert.equal(voces.includes("Manga detenida"),false);
  assert.match(avisos[0],/503/);
  ok=true;
  await ctx.cmdSalaAmistosa("ESPERA");
  assert.equal(sala.estado,"ESPERA");
  assert.equal(voces.includes("Manga detenida"),true);
});

test("los pasos oficiales anónimos se descartan aunque haya pilotos en la sala", async () => {
  let llamada;
  const sala={estado:"EN_CURSO",modoDet:"TODO",monitor:{id:"m",estado:"ACTIVO",inicio:1000}};
  const ctx={
    _pilotoEnDireccion:false,_soloIndividual:null,_ultEvP:{},uid:"ana",FB:"/circuito",
    rootCache:{sala,pilotos:{ana:{},luis:{}}},usarSalaAmistosa:()=>false,ahoraSrv:()=>10000,
    ordenarPilotos:()=>[{id:"ana",activo:true,situacion:"ACTIVO"},{id:"luis",activo:false,situacion:"ACTIVO"}],
    mxMonitor:{registrarEventoConReintento:async (...args)=>{llamada=args;return {cambiado:false};}},
    document:{getElementById:()=>({})}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function manejarEventoAntena("),codigo.indexOf("function pintarAntStatusP(")),ctx);
  ctx.manejarEventoAntena({antId:"ant_1",ts:10000});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(llamada,undefined);
  ctx.manejarEventoAntena({antId:"ant_2",ts:2000});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(llamada,undefined);
});

test("piloto envía a revisión los pasos identificados de la manga cerrada", async () => {
  const llamadas=[];
  const sala={estado:"FINISHED",modoDet:"TODO",monitor:{id:"m",estado:"FINALIZADO",inicio:1000,fin:9000}};
  const ctx={
    _pilotoEnDireccion:false,_soloIndividual:null,_ultEvP:{},uid:"ana",FB:"/circuito",
    rootCache:{sala,pilotos:{ana:{}}},usarSalaAmistosa:()=>false,ahoraSrv:()=>100000,
    ordenarPilotos:()=>[{id:"ana",activo:false,situacion:"ACTIVO"}],
    mxMonitor:{registrarEventoConReintento:async (...args)=>{llamadas.push(args);return {cambiado:false};}},
    document:{getElementById:()=>({})}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function manejarEventoAntena("),codigo.indexOf("function pintarAntStatusP(")),ctx);
  ctx.manejarEventoAntena({antId:"ant_1",ts:8000,sesionMonitor:"m",pilotoUid:"ana"});
  ctx.manejarEventoAntena({antId:"ant_2",ts:7000,sesionMonitor:"otra",pilotoUid:"ana"});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(llamadas.length,1);
  assert.equal(llamadas[0][1],"m");
});

test("la antena reintenta los pasos fallidos antes de enviar el siguiente", async () => {
  const antena=fs.readFileSync(path.join(__dirname,"..","mx-antena.js"),"utf8");
  const enviados=[],timers=[],errores=[]; let fallo=true;
  const ctx={
    fetch:async (url,opciones) => {
      enviados.push(JSON.parse(opciones.body).ts);
      if(fallo) throw new Error("sin conexión");
      return {ok:true};
    },
    comprobarRespuestaAnt:r=>{if(!r.ok)throw new Error("HTTP");},
    reportarErrorRedAnt:(mensaje,err)=>errores.push(err.message),
    setTimeout:fn=>timers.push(fn),JSON,FB:"/circuito"
  };
  vm.createContext(ctx);
  vm.runInContext(antena.slice(antena.indexOf("var _pasosPendientesAnt ="),antena.indexOf("function emitirPaso(")),ctx);
  ctx._pasosPendientesAnt.push({url:"/eventos/ant_1",datos:{ts:1}},{url:"/eventos/ant_1",datos:{ts:2}});
  ctx.enviarPasosPendientesAnt();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(enviados,[1]); assert.equal(errores.length,1);
  fallo=false; timers.shift()();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(enviados,[1,1,2]); assert.equal(ctx._pasosPendientesAnt.length,0);
});

test("antena conserva pasos sin sobrescribirlos y los recupera tras recargar", async () => {
  const antena=fs.readFileSync(path.join(__dirname,"..","mx-antena.js"),"utf8");
  const source=antena.slice(antena.indexOf("var _pasosPendientesAnt ="),antena.indexOf("function extraerColores("));
  const datos=new Map(), solicitudes=[], errores=[];
  const storage={
    get length(){return datos.size;}, key:i=>Array.from(datos.keys())[i],
    getItem:k=>datos.get(k)||null, setItem:(k,v)=>datos.set(k,v), removeItem:k=>datos.delete(k)
  };
  let fallo=true;
  function iniciarAntena(){
    const ctx={FB:"/amistosa",localStorage:storage,_esSoloPilotoAnt:false,_esAmistosaAnt:true,salaCache:{heatId:"h1"},antId:"ant_1",antNom:"META",
      pasos:0,_ultPasoLocalTs:0,cfg:{modoDet:"GAR"},console,JSON,Math,Promise,encodeURIComponent,
      reiniciarFotogramas(){},mxBeep(){},vibrar(){},enviarTelemetria(){},esRadarIndependienteAnt:()=>false,
      document:{getElementById:()=>({})},setTimeout(){},
      reportarErrorRedAnt:(m,e)=>errores.push(m),
      comprobarRespuestaAnt:r=>{if(!r.ok)throw new Error("HTTP 503");},
      fetch:async(url,opt)=>{solicitudes.push({url,opt});return {ok:!fallo};}
    };
    vm.createContext(ctx);vm.runInContext(source,ctx);return ctx;
  }
  const primera=iniciarAntena();
  primera.emitirPaso("ana",true,{ts:10000});
  primera.emitirPaso("ana",true,{ts:16000});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(datos.size,2);assert.equal(errores.length,1);
  fallo=false;solicitudes.length=0;
  iniciarAntena();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(solicitudes.length,4);
  const archivo=solicitudes.filter(x=>x.url.includes("/pasos_crono/"));
  assert.deepEqual(archivo.map(x=>JSON.parse(x.opt.body).sesionAmistosa),["h1","h1"]);
  const enviados=solicitudes.filter(x=>x.url.endsWith("/eventos.json")).map(x=>JSON.parse(x.opt.body));
  assert.deepEqual(enviados.map(x=>x.ant_1.ts),[10000,16000]);
  assert.ok(enviados.every(x=>Object.keys(x).some(k=>k.startsWith("paso_ant_1_"))));
  assert.equal(datos.size,0);
});

test("antena confirma un archivo existente tras perder la respuesta sin sobrescribirlo", async () => {
  const antena=fs.readFileSync(path.join(__dirname,"..","mx-antena.js"),"utf8"), llamadas=[], errores=[];
  let guardado={antId:"ant_1",ts:1000}, timers=[];
  const ctx={FB:"/circuito",Promise,JSON,localStorage:{removeItem(){}},
    setTimeout:fn=>timers.push(fn),reportarErrorRedAnt:(m,e)=>errores.push(e.message),
    comprobarRespuestaAnt:r=>{if(!r.ok)throw new Error("HTTP "+r.status);},
    fetch:async(url,opt)=>{llamadas.push([url,opt.method||"GET"]);if(url==="/archivo"&&opt.method==="PUT")return {ok:false,status:403};if(url==="/archivo")return {ok:true,json:async()=>guardado};return {ok:true,status:200};}
  };
  vm.createContext(ctx);
  vm.runInContext(antena.slice(antena.indexOf("var _pasosPendientesAnt ="),antena.indexOf("function emitirPaso(")),ctx);
  ctx._pasosPendientesAnt.push({url:"/eventos",archivoUrl:"/archivo",datos:{antId:"ant_1",ts:1000},claveLocal:"k"});
  ctx.enviarPasosPendientesAnt();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(llamadas,[["/archivo","PUT"],["/archivo","GET"],["/eventos","PUT"]]);
  assert.equal(ctx._pasosPendientesAnt.length,0);
  guardado={antId:"ant_1",ts:999}; llamadas.length=0;
  ctx._pasosPendientesAnt.push({url:"/eventos",archivoUrl:"/archivo",datos:{antId:"ant_1",ts:1000},claveLocal:"k"});
  ctx.enviarPasosPendientesAnt();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ctx._pasosPendientesAnt.length,1);
  assert.equal(llamadas.length,2);
  assert.match(errores[0],/confirmar el archivo/);
});

test("una amistosa se mantiene accesible mientras Dirección está conectada", () => {
  const ctx={amistosaId:"1234",amistosaCache:{status:"ACTIVE"},direccionOficialActiva:()=>true};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function usarSalaAmistosa()"),codigo.indexOf("function pedirPosicionAmistosa()")),ctx);
  assert.equal(ctx.usarSalaAmistosa(),true);
});

test("el cierre automático amistoso reintenta con pausa y sin alertas repetidas", () => {
  let llamadas=0,ahora=71000;
  const sala={estado:"EN_CURSO",tsInicio:1000,esperarPrimerPaso:false,duracionMin:0,cierreTs:11000};
  const ctx={usarSalaAmistosa:()=>true,amistosaCache:{sala,hostUid:"ana"},uid:"ana",ahoraSrv:()=>ahora,
    _amFinReintento:0,_amFinAuthIdP:"",Date:{now:()=>ahora},finalizarMangaAmistosa:(motivo,piloto,automatico)=>{llamadas++;assert.equal(automatico,true);},
    rootCache:{sala:{}},document:{getElementById:()=>({})}};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function actualizarCuentaMangaP()"),codigo.indexOf("function pintarSalaUI()")),ctx);
  ctx.actualizarCuentaMangaP();ctx.actualizarCuentaMangaP();
  assert.equal(llamadas,1);
  ahora+=5000;ctx.actualizarCuentaMangaP();
  assert.equal(llamadas,2);
});

test("la cola offline conserva cada tanda hasta que Firebase confirma la subida",async()=>{
  const datos={},peticiones=[];
  const ctx={console,Promise,Date,JSON,Number,Array,String,encodeURIComponent,uid:"ana",circId:"c",FB:"/circuito",
    window:{addEventListener(){}},
    navigator:{onLine:true},localStorage:{getItem:k=>datos[k]||null,setItem:(k,v)=>{datos[k]=v;}},
    document:{getElementById:()=>({textContent:""})},actualizarModoOfflineUIP(){},
    datosResultadoIndividual:s=>({sessionId:s.sessionId,fecha:s.fecha,vueltas:s.vueltas,tiempos:s.tiempos}),
    fetch:async(url,opt)=>{peticiones.push({url,opt});return opt&&opt.method==="PUT"?{ok:true}:{ok:true,json:async()=>null};}};
  vm.createContext(ctx);
  const inicio=codigo.indexOf("function claveColaOfflineP()");
  const fin=codigo.indexOf("function publicarEstadoSoloP(activo)");
  ctx.conexionDisponiblePiloto=()=>true;
  vm.runInContext(codigo.slice(inicio,fin),ctx);
  const tanda={sessionId:"individual:ana:1",fecha:1,vueltas:1,tiempos:[12000]};
  assert.equal(ctx.ponerEnColaOfflineP(tanda,false),true);
  await ctx.sincronizarColaOfflineP();
  assert.equal(peticiones.filter(x=>x.opt&&x.opt.method==="PUT").length,0);
  ctx.ponerEnColaOfflineP(tanda,true);
  await ctx.sincronizarColaOfflineP();
  assert.equal(peticiones.filter(x=>x.opt&&x.opt.method==="PUT").length,1);
  assert.equal(peticiones.length,1);
  assert.match(peticiones.find(x=>x.opt&&x.opt.method==="PUT").url,/salidas_offline\/ana\/individual%3Aana%3A1\.json$/);
  assert.equal(JSON.parse(datos[ctx.claveColaOfflineP()]).length,0);
  await ctx.sincronizarColaOfflineP();
  assert.equal(peticiones.length,1);
});

test("una cola offline ilegible se conserva y no se reemplaza al guardar o sincronizar",async()=>{
  for(const contenido of ["{invalido",'[{"sessionId":"incompleta"}]']) {
    const datos={},estado={textContent:""},peticiones=[];
    const ctx={console:{error(){}},Promise,Date,JSON,Number,Array,String,encodeURIComponent,uid:"ana",circId:"c",FB:"/circuito",
      window:{addEventListener(){}},localStorage:{getItem:k=>datos[k]||null,setItem:(k,v)=>{datos[k]=v;}},
      document:{getElementById:()=>estado},actualizarModoOfflineUIP(){},
      datosResultadoIndividual:s=>({sessionId:s.sessionId}),conexionDisponiblePiloto:()=>true,
      fetch:async(url,opt)=>{peticiones.push({url,opt});return {ok:true};}};
    vm.createContext(ctx);
    vm.runInContext(codigo.slice(codigo.indexOf("function claveColaOfflineP()"),codigo.indexOf("function publicarEstadoSoloP(activo)")),ctx);
    datos[ctx.claveColaOfflineP()]=contenido;
    assert.equal(ctx.ponerEnColaOfflineP({sessionId:"nueva"},true),false);
    assert.equal(await ctx.sincronizarColaOfflineP(),false);
    assert.equal(datos[ctx.claveColaOfflineP()],contenido);
    assert.equal(peticiones.length,0);
    assert.match(estado.textContent,/No se pudo leer la cola offline/);
  }
});

test("HTTP 401/403 marca la tanda offline como procesada y detiene nuevos reintentos",async()=>{
  for(const status of [401,403]) {
    const datos={},estado={textContent:""},peticiones=[];
    const ctx={console,Promise,Date,JSON,Number,Array,String,Object,encodeURIComponent,uid:"ana",circId:"c",FB:"/circuito",
      window:{addEventListener(){}},navigator:{onLine:true},
      localStorage:{getItem:k=>datos[k]||null,setItem:(k,v)=>{datos[k]=v;}},
      document:{getElementById:()=>estado},actualizarModoOfflineUIP(){},
      datosResultadoIndividual:s=>({sessionId:s.sessionId,fecha:s.fecha,vueltas:s.vueltas,tiempos:s.tiempos}),
      fetch:async(url,opt)=>{peticiones.push({url,opt});return {ok:false,status:status};}};
    vm.createContext(ctx);
    const inicio=codigo.indexOf("function claveColaOfflineP()");
    const fin=codigo.indexOf("function publicarEstadoSoloP(activo)");
    ctx.conexionDisponiblePiloto=()=>true;
    vm.runInContext(codigo.slice(inicio,fin),ctx);
    const tanda={sessionId:"individual:ana:"+status,fecha:1,vueltas:1,tiempos:[12000]};
    ctx.ponerEnColaOfflineP(tanda,true);
    assert.equal(await ctx.sincronizarColaOfflineP(),false);
    const cola=JSON.parse(datos[ctx.claveColaOfflineP()]);
    assert.equal(cola.length,1);assert.equal(cola[0].procesada,true);
    assert.equal(cola[0].errorSincronizacion,"HTTP "+status);
    assert.match(estado.textContent,/no se reintentará automáticamente/i);
    await ctx.sincronizarColaOfflineP();
    assert.equal(peticiones.length,1);
  }
});

test("el estado de sincronización de manga se limpia al finalizar y no parpadea por el cierre guardado",()=>{
  const estado={textContent:"⏳ MANGA DETENIDA · SINCRONIZANDO"};
  const ctx={usarSalaAmistosa:()=>false,rootCache:{sala:{estado:"FINISHED",monitor:{id:"m1",estado:"FINALIZADO",cierreTs:1000}}},
    amistosaCache:{},uid:"ana",ahoraSrv:()=>2000,Date:{now:()=>2000},_monitorFinP:false,_monitorFinReintentoP:0,
    _monitorFinAuthIdP:"",_amFinReintento:0,mxMonitor:{limite:()=>0,inicioCrono:()=>0},
    document:{getElementById:()=>estado}};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function actualizarCuentaMangaP()"),codigo.indexOf("function pintarSalaUI()")),ctx);
  ctx.actualizarCuentaMangaP();
  assert.equal(estado.textContent,"MANGA FINALIZADA");
});

test("HTTP 401 al cerrar una manga detiene el reintento automático y deja un estado estable",async()=>{
  const estado={textContent:""},sala={estado:"EN_CURSO",monitor:{id:"m1",estado:"ACTIVO",cierreTs:1000}};
  let recuperaciones=0;
  const ctx={usarSalaAmistosa:()=>false,rootCache:{sala},amistosaCache:{},uid:"ana",FB:"/circuito",
    ahoraSrv:()=>62000,Date:{now:()=>62000},_monitorFinP:false,_monitorFinReintentoP:0,_monitorFinAuthIdP:"",
    _amFinReintento:0,mxMonitor:{limite:()=>1000,inicioCrono:()=>0,finalizar:()=>Promise.reject(new Error("HTTP 401"))},
    mxRecuperarPasosAntesDeCerrar:()=>{recuperaciones++;return Promise.reject(new Error("HTTP 401"));},
    manejarEventoAntena(){},pintarSalaUI(){},document:{getElementById:()=>estado},console};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function actualizarCuentaMangaP()"),codigo.indexOf("function pintarSalaUI()")),ctx);
  ctx.actualizarCuentaMangaP();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(recuperaciones,1);assert.equal(ctx._monitorFinAuthIdP,"m1");
  assert.match(estado.textContent,/HTTP 401.*DETENIDO/);
  ctx.actualizarCuentaMangaP();
  assert.equal(recuperaciones,1);
  assert.match(estado.textContent,/HTTP 401\/403.*DETENIDO/);
});

test("el reloj no vuelve a mostrar sincronización después de finalizar la manga",()=>{
  const reloj={textContent:""},relBol={textContent:""};
  const ctx={_soloIndividual:null,_offSrv:0,_anclaRelojPiloto:{offset:0,epoch:2000,mono:50},performance:{now:()=>50},
    Date:{now:()=>2000},usarSalaAmistosa:()=>false,amistosaCache:{},uid:"ana",
    rootCache:{sala:{estado:"FINISHED",monitor:{id:"m1",estado:"FINALIZADO",cierreTs:1000,participantes:{ana:{}}}},pilotos:{}},
    _deteniendoTandaP:false,_monitorFinAuthIdP:"",mxMonitor:{caducada:()=>false,maximoVuelta:()=>0,inicioCrono:()=>0},
    document:{getElementById:id=>id==="vivoReloj"?reloj:relBol},fmt(){return "00:00"},fmtCrono:String};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function actualizarRelojFluidoP()"),codigo.indexOf("function iniciarRelojFluidoP()")),ctx);
  ctx.actualizarRelojFluidoP();
  assert.equal(relBol.textContent,"MANGA FINALIZADA");
});

test("una manga oficial nueva detiene Solo, pero la sesión oficial que ya existía no",()=>{
  const detener=[];
  const ctx={_soloIndividual:{monitorIdInicio:"m0",fecha:100},rootCache:{sala:{monitor:{id:"m0",estado:"ACTIVO",creado:90}}},
    detenerSalidaIndividual:motivo=>detener.push(motivo)};
  vm.createContext(ctx);
  const inicio=codigo.indexOf("function revisarParadaSoloPorMangaP()");
  const fin=codigo.indexOf("function tandaActualParaCompartir()");
  vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.revisarParadaSoloPorMangaP();
  assert.equal(detener.length,0);
  ctx.rootCache.sala.monitor={id:"m1",estado:"ACTIVO",creado:101};
  ctx.revisarParadaSoloPorMangaP();
  assert.match(detener[0],/Dirección ha iniciado una manga oficial/);
});
