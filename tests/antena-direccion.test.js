"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");
const extraer = (texto, inicio, fin) => texto.slice(texto.indexOf(inicio), texto.indexOf(fin));

function direccion() {
  const enviados = [], feeds = [], elementos = {};
  const ctx = {
    console, Promise, Date, Number, Math,
    FB:"/circuito", rootCache:{ antenas:{} }, _panelDireccion:"antenas", _camaraSeleccionadaDir:"ant_1",
    _vistaActivaDir:"", _peticionesVistaDir:{}, _esImgVistaDir:null, _idImgVistaDir:"", _dirAntenasObservadas:{},
    document:{ getElementById:id => elementos[id] || (elementos[id] = { textContent:"" }) },
    mxAntenaReciente:(registro, id) => !!registro[id], ahoraSrv:() => Date.now(),
    bindCamImg:id => { const feed = { id, close(){ this.cerrado = true; } }; feeds.push(feed); return feed; },
    fetchCmdCamDir:(url, opciones) => { enviados.push({ url, cuerpo:JSON.parse(opciones.body) }); return Promise.resolve({ ok:true }); }
  };
  vm.createContext(ctx);
  vm.runInContext(extraer(leer("mx-director-cam.js"), "function solicitarVistaCamaraDir(", "var _zonaPistaDir"), ctx);
  return { ctx, enviados, feeds, elementos };
}

test("una cámara desconectada no solicita vídeo y puede reconectarse", async () => {
  const e = direccion();
  e.ctx.solicitarVistaCamaraDir("ant_1");
  assert.equal(e.enviados.length, 0);
  assert.match(e.elementos.tel_ant_1.textContent, /Desconectada/);
  e.ctx.rootCache.antenas.ant_1 = {};
  e.ctx._dirAntenasObservadas.ant_1 = true;
  e.ctx.solicitarVistaCamaraDir("ant_1");
  await new Promise(setImmediate);
  assert.equal(e.feeds.length, 1);
  assert.match(e.enviados[0].url, /previewAntenas\/ant_1/);
  assert.equal(e.enviados[0].cuerpo.activo, true);
});

test("cambiar de cámara cierra el stream anterior y actualiza cada antena", async () => {
  const e = direccion();
  for (const id of ["ant_1", "ant_2"]) { e.ctx.rootCache.antenas[id] = {}; e.ctx._dirAntenasObservadas[id] = true; }
  e.ctx.solicitarVistaCamaraDir("ant_1");
  await new Promise(setImmediate);
  e.ctx.solicitarVistaCamaraDir("ant_2");
  await new Promise(setImmediate);
  assert.equal(e.feeds[0].cerrado, true);
  assert.equal(e.ctx._idImgVistaDir, "ant_2");
  assert.deepEqual(e.enviados.map(x => [x.url.split("/").at(-1), x.cuerpo.activo]), [
    ["ant_1.json?print=silent", true], ["ant_1.json?print=silent", false], ["ant_2.json?print=silent", true]
  ]);
});

test("los cambios rápidos no bloquean la antena seleccionada por otra petición pendiente", async () => {
  const e = direccion();
  let terminarPrimera;
  e.ctx.fetchCmdCamDir = (url, opciones) => {
    e.enviados.push({ url, cuerpo:JSON.parse(opciones.body) });
    if (e.enviados.length === 1) return new Promise(resolve => { terminarPrimera = resolve; });
    return Promise.resolve({ ok:true });
  };
  for (const id of ["ant_1", "ant_2"]) { e.ctx.rootCache.antenas[id] = {}; e.ctx._dirAntenasObservadas[id] = true; }
  e.ctx.solicitarVistaCamaraDir("ant_1");
  e.ctx.solicitarVistaCamaraDir("ant_2");
  assert.match(e.enviados[1].url, /ant_2/);
  assert.equal(e.enviados[1].cuerpo.activo, true);
  terminarPrimera({ ok:true });
  await new Promise(setImmediate);
  assert.match(e.enviados[2].url, /ant_1/);
  assert.equal(e.enviados[2].cuerpo.activo, false);
});

test("cada antena ejecuta su calibración una sola vez y acepta comandos antiguos", () => {
  const ctx = {
    cfg:{ estado:"ESPERA", modoDet:"TODO", autoCurva:true, roi:{} }, antId:"ant_2", ultCmd:0,
    aplicarBanderaUI(){}, mxProgramarSalida(){}, umbralDesdeSensibilidad:() => 0.07,
    pintarOverlaysVisor(){}, enviarTelemetria(){}, calibraciones:0,
    calibrarFondo(){ ctx.calibraciones++; }, ahoraSrv:() => 100000
  };
  vm.createContext(ctx);
  vm.runInContext(extraer(leer("mx-antena.js"), "function procesarSala(", "function enviarTelemetria("), ctx);
  const sala = { comandosAntena:{ ant_1:{ ts:99999, calibrar:true }, ant_2:{ ts:100000, calibrar:true } } };
  ctx.procesarSala(sala); ctx.procesarSala(sala);
  assert.equal(ctx.calibraciones, 1);
  sala.cmd = { antId:"ant_2", ts:100001, calibrar:true };
  ctx.procesarSala(sala);
  assert.equal(ctx.calibraciones, 2);
});

test("la antena publica vídeo para su solicitud y respeta la desactivación", async () => {
  const enviados = [], intervalos = [];
  const ctx = {
    setInterval:fn => intervalos.push(fn), Date, Math, Promise,
    antenaPuedeOperar:() => true, _esSoloPilotoAnt:false, antId:"ant_2",
    cfg:{ previewAntenas:{ ant_2:{ activo:true, ts:100000 } }, estado:"ESPERA" },
    ahoraSrv:() => 100000, calibradaOk:true, est:"LIBRE", _cameraPreviewUntil:0,
    camOk:true, _lastImageSentAt:0, _imgBusy:false, _imgCleared:true,
    document:{ getElementById:() => ({ videoWidth:640, videoHeight:480 }) },
    _cnvLive:{}, _ctxLive:{ drawImage(){} }, codificarCapturaNitida:() => "imagen",
    FB_IMG:"/imagenes", comprobarRespuestaAnt(){}, reportarErrorRedAnt:(_, e) => { throw e; },
    fetch:(url, opciones) => { enviados.push({ url, metodo:opciones.method }); return Promise.resolve({ ok:true }); }
  };
  vm.createContext(ctx);
  const antena = leer("mx-antena.js"), posicion = antena.indexOf("  var peticionVista = cfg.previewAntenas");
  vm.runInContext(antena.slice(antena.lastIndexOf("setInterval(function()", posicion), antena.indexOf("}, 250);", posicion) + 8), ctx);
  intervalos[0]();
  await new Promise(setImmediate);
  assert.deepEqual(enviados[0], { url:"/imagenes/ant_2.json", metodo:"PUT" });
  ctx.cfg.previewAntenas.ant_2.activo = false;
  intervalos[0]();
  await new Promise(setImmediate);
  assert.deepEqual(enviados[1], { url:"/imagenes/ant_2.json", metodo:"DELETE" });
});

test("la zona predeterminada es completa y rechaza coordenadas inválidas", () => {
  const ctx = { localStorage:{ getItem:() => null } };
  vm.createContext(ctx);
  vm.runInContext(leer("mx-zona-pista.js"), ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.mxZonaPista.leer("circuito"))), { top:0, bottom:100, left:0, right:100 });
  assert.equal(ctx.mxZonaPista.validar({ top:0, bottom:0, left:0, right:100 }), false);
  assert.equal(ctx.mxZonaPista.validar({ top:0, bottom:100, left:-1, right:100 }), false);
});

test("una zona estrecha que no contiene píxeles impide calibrar", () => {
  const ctx = {
    PW:192, PH:108, _zonaPistaAnt:{ top:1, bottom:2, left:0, right:100 },
    _zonaSincronizadaAnt:true, aviso:"", invalidarCalibracionCamaraAntena:mensaje => { ctx.aviso = mensaje; }
  };
  vm.createContext(ctx);
  const antena = leer("mx-antena.js");
  vm.runInContext(extraer(antena, "function actualizarLimitesPistaAnt()", "function interseccionPistaAnt("), ctx);
  vm.runInContext(extraer(antena, "function calibrarFondo()", "function salirAntena()"), ctx);
  ctx.actualizarLimitesPistaAnt();
  ctx.calibrarFondo();
  assert.match(ctx.aviso, /demasiado pequeña/);
});
