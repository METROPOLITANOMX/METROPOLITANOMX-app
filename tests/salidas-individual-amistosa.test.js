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
    ahoraSrv:() => 123456789, sincronizarHistorialIndividual(){}, guardarResultadoIndividual(){}, registrarUsoMantenimientoP(){}, mxBeep(){}, textoTiemposIndividual:() => "", fmtVoz:String,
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

test("salida amistosa usa el primer paso como base y no como vuelta", async () => {
  const p = { nombre:"Ana", dorsal:"5", tsUltimoPaso:0, vueltas:0 };
  const sala = { estado:"EN_CURSO", tsInicio:1000, inicioCrono:0, esperarPrimerPaso:true, heatId:"h", minLapSec:5 };
  const escrituras = [], ctx = {
    uid:"ana", amistosaCache:{ hostUid:"ana", pilotos:{ana:p}, sala }, _amLockVta:{},sincronizarHistorialAmistosoLocal(){},
    usarSalaAmistosa:() => true, ahoraSrv:() => 10000, rutaSalaAmistosa:() => "/amistosa", mxMonitor:{ maximoVuelta:s => s.maxLapSec == null ? 60000 : s.maxLapSec * 1000 },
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
    const rutas = [], sala = {estado:"EN_CURSO",heatId:"h",diaKey:"dia"};
    const ctx = {
      Promise, _amUltFin:"", _amColaPasos:[], amistosaId:"1234", circId:"c", FB_ROOT:"/root",
      amistosaCache:{sala}, asegurarOrganizadorAmistoso:() => true, usarSalaAmistosa:() => true,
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
    mxMonitor:{maximoVuelta:()=>60000},escribirSalaAmistosa:async (url,method,datos)=>{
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
      asegurarOrganizadorAmistoso:()=>true,evaluarChecklistSalidaP:()=>({metaLista:true,completo:true}),
      ahoraSrv:()=>1000,claveDiaAmistosa:()=>"dia",rutaSalaAmistosa:()=>"/room",
      mxMonitor:{maximoVuelta:()=>60000},rootCache:{sala:{}},motoActivaSnapshot:()=>({setup:{}}),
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

test("parada legacy no muestra éxito ni cambia la sala si falla Firebase", async () => {
  const sala={estado:"EN_CURSO",tsInicio:1000}, voces=[], avisos=[];
  let ok=false;
  const ctx={
    Promise, console, FB:"/circuito", rootCache:{sala,pilotos:{},antenas:{},garaje:{}},
    desbloquearAudioP(){},usarSalaAmistosa:()=>false,evaluarChecklistSalidaP:()=>({}),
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

test("un piloto sin señal sigue contando para decidir si un paso oficial es ambiguo", async () => {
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
  assert.equal(llamada[3],"");
  assert.equal(llamada[6],true);
  llamada=undefined;
  ctx.manejarEventoAntena({antId:"ant_2",ts:2000});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(llamada[2].ts,2000);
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
    setTimeout:fn=>timers.push(fn),JSON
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
