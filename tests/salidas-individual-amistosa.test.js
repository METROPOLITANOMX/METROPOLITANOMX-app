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
    _soloIndividual:sesion, performance:{ now:() => ahora }, window:{ addEventListener:(nombre, fn) => { if (nombre === "message") mensaje = fn; } },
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
    document:{getElementById:() => boton}, uid:"ana", _soloIndividual:null, _deteniendoTandaP:false,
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
  assert.equal(boton.disabled,true);
  ctx._soloIndividual={}; ctx.actualizarBotonParadaPersonalP();
  assert.equal(boton.disabled,false);
});
