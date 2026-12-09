"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");

function cargarPresencia() {
  const enviados = [], intervalos = [], eventos = {}, opciones = {};
  const caja = { style:{}, children:[], appendChild(el) { this.children.push(el); } };
  const context = {
    console, Math, Date, Number, Promise, confirm:() => true,
    ahoraSrv:() => Date.now(),
    navigator:{}, fetch:async (url, opts) => { enviados.push({ url, opts }); return { ok:true }; },
    document:{
      visibilityState:"visible", getElementById:() => caja,
      createElement:() => ({ style:{} }), addEventListener:(name, fn) => { eventos[name] = fn; }, removeEventListener(){}
    },
    window:{ addEventListener:(name, fn) => { eventos[name] = fn; }, removeEventListener(){} },
    setInterval:fn => { intervalos.push(fn); return intervalos.length; }, clearInterval(){},
  };
  vm.createContext(context);
  const core = leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function esPilotoActivo("), core.indexOf("function ordenarPilotos(")), context);
  vm.runInContext(leer("mx-presencia.js"), context);
  opciones.elemento = "presencia"; opciones.rol = "PILOTO";
  opciones.getBase = () => "/circuito"; opciones.getGps = () => opciones.gps;
  return { context, enviados, intervalos, eventos, caja, opciones };
}

test("En Vivo requiere un piloto conectado que no esté excluido", () => {
  const { context:{ mxPresencia:p } } = cargarPresencia();
  const ahora = Date.now();
  assert.equal(p.hayPilotos({}, {}), false);
  assert.equal(p.hayPilotos({ ana:{ tsActivo:ahora } }, {}), true);
  assert.equal(p.hayPilotos({ ana:{ tsActivo:ahora } }, { excluidos:{ ana:true } }), false);
  assert.equal(p.hayPilotos({ ana:{ tsActivo:ahora, enPista:false } }, {}), false);
  assert.equal(p.hayPilotos({ ana:{ tsActivo:ahora - 25000 } }, {}), false);
});

test("la presencia no consulta ni publica ubicación", () => {
  const e = cargarPresencia();
  e.context.navigator.geolocation = { getCurrentPosition:() => { throw new Error("No debe solicitar GPS"); } };
  const instancia = e.context.mxPresencia.crear(e.opciones);
  instancia.comprobar();
  assert.equal(instancia.actual().estado, "EN_LINEA");
  assert.equal(e.caja.style.display, "none");
  assert.ok(!e.caja.children[0].textContent);
  assert.equal(e.enviados.length, 0);
});

function cargarColores() {
  const antena = leer("mx-antena.js"), core = leer("mx-core.js");
  const extract = (text, start, end) => text.slice(text.indexOf(start), text.indexOf(end));
  const solicitudes = [], elementos = {};
  const context = {
    console, Math, Number, Object, Array, Promise, JSON, AbortController, setTimeout, clearTimeout,
    PW:192, PH:108, fondoFull:new Uint8ClampedArray(192*108*4),
    _limitesPistaAnt:{x:0,y:0,w:192,h:108}, _zonaPistaAnt:{top:0,bottom:100,left:0,right:100},
    _esSoloPilotoAnt:false, salaCache:{}, _pilotosAnt:{ana:{}}, esRadarIndependienteAnt:()=>false,
    cfg:{ nColores:1, roi:{x:0,y:0,w:50,h:100}, orientacion:"V", pxDiff:45, perfilLuz:{lGain:1}, calibracionVivo:true },
    _wuBusy:false, _ultWuTs:0, _ultTxtAnt:"", _ultTxtTs:0,
    _ctxWu:{ drawImage(){} }, _cnvWu:{ toDataURL:() => "imagen" }, _cnv:{},
    antId:"ant_1", antNom:"META", FB_WU:"/capturas",
    document:{ getElementById:id => elementos[id] ||= { style:{}, textContent:"" } },
    ahoraSrv:() => 100000, enviarTelemetria(){}, mostrarAvisoAnt(){}, hablarAnt(){}, mxBeep(){},mxFotoFirebase:()=> "imagen",
    reportarErrorRedAnt:(_, err) => { throw err; },
    fetch:(url, opts) => { solicitudes.push({ url, body:JSON.parse(opts.body) }); return Promise.resolve({ ok:true }); }
  };
  vm.createContext(context);
  vm.runInContext(extract(core, "function rgbLab(", "function activarWakeLock("), context);
  vm.runInContext(extract(antena, "function interseccionPistaAnt(", "function actualizarFondoPistaAnt("), context);
  vm.runInContext(extract(antena, "function participantesDorsalAnt(", "function pilotoPorDorsalAnt("), context);
  vm.runInContext(extract(antena, "function analizarColorVivo(", "function detectarColorVivoEnRoi("), context);
  vm.runInContext(extract(antena, "function extraerColores(", "function obtenerFirmasPiloto("), context);
  vm.runInContext(extract(antena, "function obtenerFirmasPiloto(", "function comprobarEsquinasMovidas("), context);
  return { context, solicitudes, elementos };
}

function imagen(colores) {
  const datos = new Uint8ClampedArray(192*108*4);
  for (let y=0; y<108; y++) for (let x=0; x<96; x++) {
    const color = colores[Math.min(colores.length-1, Math.floor(x * colores.length / 96))], k = (y*192+x)*4;
    datos[k]=color[0]; datos[k+1]=color[1]; datos[k+2]=color[2]; datos[k+3]=255;
  }
  return datos;
}

test("Warm-Up y Test envían exactamente los colores predominantes configurados", async () => {
  const e = cargarColores(), c = e.context, datos = imagen([[255,0,0],[0,255,0],[0,0,255]]);
  for (const n of [1,2,3]) {
    c.cfg.nColores = n; c._ultWuTs = 0; c._wuBusy = false;
    c.procesarCapturaColor(datos, null, false);
    assert.equal(e.solicitudes.at(-1).body.colores.length, n);
    await new Promise(resolve => setImmediate(resolve));
  }
  c._ultWuTs = 0; c._wuBusy = false;
  c.procesarCapturaColor(datos, null, true);
  assert.equal(e.solicitudes.at(-1).body.fuente, "VIVO");
  assert.equal(e.solicitudes.at(-1).body.colores.length, 3);
  await new Promise(resolve => setImmediate(resolve));
});

test("no guarda una firma incompleta ni inventa los colores que faltan", () => {
  const e = cargarColores(), c = e.context;
  c.cfg.nColores = 3;
  c.procesarCapturaColor(imagen([[255,0,0],[0,255,0]]), null, false);
  assert.equal(e.solicitudes.length, 0);
  assert.match(e.elementos.lblEstado.textContent, /2\/3 colores.*NO GUARDADO/);
});

test("la detección exige los colores seleccionados y acepta la captura completa", () => {
  const { context:c } = cargarColores(), datos = imagen([[255,0,0],[0,255,0],[0,0,255]]);
  c.cfg.nColores = 3; c.cfg.modoDet = "WARMUP"; c.cfg.colorPct = 0.25;
  const colores = c.extraerColores(datos, 0, 0, 96, 108, true, 16, 1).colores;
  c.cfg.garajes = { ana:{ firmasWarmup:{ ant_1:[{ colores:colores.slice(0, 2) }] } } };
  assert.equal(c.evaluarRoiColor(datos).pid, "");
  c.cfg.garajes.ana.firmasWarmup.ant_1[0].colores = colores;
  assert.equal(c.evaluarRoiColor(datos).pid, "ana");
  assert.equal(c.evaluarRoiColor(datos).colNom.split(" + ").length, 3);
});

test("el indicador en directo muestra hasta el número de colores seleccionado", () => {
  const { context:c } = cargarColores(), datos = imagen([[255,0,0],[0,255,0],[0,0,255]]);
  c.cfg.nColores = 3;
  c.actualizarColorVivo(datos);
  assert.equal(c._colorVivoAnt.split(" + ").length, 3);
  c.cfg.nColores = 2;
  c.actualizarColorVivo(datos);
  assert.equal(c._colorVivoAnt.split(" + ").length, 2);
});
