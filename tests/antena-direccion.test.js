"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");
const extraer = (texto, inicio, fin) => texto.slice(texto.indexOf(inicio), texto.indexOf(fin));
function cargarPublicadorPreviewAntena(codigo,ctx) {
  const posicion=codigo.indexOf("var peticionVista = cfg.previewAntenas");
  const inicio=codigo.lastIndexOf("setInterval(function()",posicion);
  const cierre="}, _esCamaraUSBDirAnt ? 100 : 250);";
  vm.runInContext(codigo.slice(inicio,codigo.indexOf(cierre,posicion)+cierre.length),ctx);
}

function direccion() {
  const enviados = [], feeds = [], elementos = {};
  const ctx = {
    console, Promise, Date, Number, Math,
    FB:"/circuito", rootCache:{ antenas:{} }, _panelDireccion:"antenas", _camaraSeleccionadaDir:"ant_1",
    _vistaActivaDir:"", _peticionesVistaDir:{}, _esImgVistaDir:null, _idImgVistaDir:"", _dirAntenasObservadas:{},
    _ultimoErrorCmdCamDir:"", _ultimoErrorCmdCamDirTs:0,
    document:{ getElementById:id => elementos[id] || (elementos[id] = { textContent:"" }) },
    mxAntenaReciente:(registro, id) => !!registro[id], ahoraSrv:() => Date.now(),
    bindCamImg:id => { const feed = { id, close(){ this.cerrado = true; } }; feeds.push(feed); return feed; },
    fetchCmdCamDir:(url, opciones) => { enviados.push({ url, cuerpo:JSON.parse(opciones.body) }); return Promise.resolve({ ok:true }); }
  };
  ctx.mxFetchPublicoConTimeout=(...args)=>ctx.mxFetchConTimeout(...args);
  vm.createContext(ctx);
  const codigo=leer("mx-director-cam.js");
  vm.runInContext(extraer(codigo,"function fetchFirebaseCamDirConReintento(","function antenaVideoEnVivo("),ctx);
  vm.runInContext(extraer(codigo, "function solicitarVistaCamaraDir(", "var _zonaPistaDir"), ctx);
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

test("una vista que agota el tiempo libera el stream y lo recupera tras reintentar", async () => {
  const e=direccion();
  e.ctx.rootCache.antenas.ant_1={};
  e.ctx._dirAntenasObservadas.ant_1=true;
  let terminar, intentos=0;
  e.ctx.mxFetchConTimeout=()=>{
    intentos++;
    if(intentos===1) { const err=new Error("Sin respuesta"); err.name="TimeoutError"; return Promise.reject(err); }
    if(intentos===2)return new Promise(resolve=>{terminar=resolve;});
    return Promise.resolve({ok:true});
  };
  const codigo=leer("mx-director-cam.js");
  vm.runInContext(extraer(codigo,"function mostrarErrorCmdCamDir(","function calibrarUna("),e.ctx);
  e.ctx.solicitarVistaCamaraDir("ant_1");
  await new Promise(setImmediate);
  assert.equal(intentos,2);
  assert.equal(e.feeds[0].cerrado,true);
  e.ctx.solicitarVistaCamaraDir("ant_1");
  assert.equal(e.feeds.length,1);
  terminar({ok:true});
  await new Promise(setImmediate);
  assert.equal(e.feeds.length,2);
  assert.equal(e.ctx._idImgVistaDir,"ant_1");
});

test("las capturas usan conexión en vivo en su panel o durante Warm-Up", () => {
  const feeds=[];
  class Fuente {
    constructor(url){this.url=url;this.readyState=1;feeds.push(this);}
    addEventListener(){}
    close(){this.cerrada=true;}
  }
  const ctx={_dirIniciado:true,_panelDireccion:"antenas",_esWu:null,rootCache:{sala:{estado:"ESPERA"}},EventSource:Fuente,FB_WU:"/capturas"};
  vm.createContext(ctx);
  vm.runInContext(extraer(leer("mx-director-main.js"),"function actualizarFeedWarmupDir()","function conectarSseStreams()"),ctx);
  ctx.actualizarFeedWarmupDir();
  assert.equal(feeds.length,0);
  ctx._panelDireccion="capturas";ctx.actualizarFeedWarmupDir();
  assert.equal(feeds.length,1);
  ctx._panelDireccion="antenas";ctx.actualizarFeedWarmupDir();
  assert.equal(feeds[0].cerrada,true);
  assert.equal(ctx._esWu,null);
  ctx.rootCache.sala.estado="WARMUP";ctx.actualizarFeedWarmupDir();
  assert.equal(feeds.length,2);
  ctx.rootCache.sala.estado="ESPERA";ctx.actualizarFeedWarmupDir();
  assert.equal(feeds[1].cerrada,true);
});

test("Dirección multiplexa sus ocho listeners de estado por la RTDB compartida", () => {
  const referencias=[], apagadas=[];
  const ctx={
    console, FB:"https://db.test/mx_pro/circuitos/c1", rootCache:{}, _feedsDir:[], _fuentesDir:[],
    _dirIniciado:true, _dirAntenasObservadas:{}, _esRoot:null, _panelDireccion:"control",
    _mxRelojDb:{}, mxDemoDireccionSolicitada:false, actualizarFeedWarmupDir(){},
    EventSource:function(){throw new Error("Dirección no debe abrir SSE para los feeds de estado");},
    mxFirebaseRefCompartida:url=>{
      const referencia={
        on:(evento, callback, error)=>referencias.push({url,evento,callback,error}),
        off:(evento, callback)=>apagadas.push({evento,callback})
      };
      return referencia;
    }
  };
  vm.createContext(ctx);
  const codigo=leer("mx-director-main.js");
  vm.runInContext(extraer(codigo,"function conectarSseStreams()","function iniciarDirector()"),ctx);
  ctx.conectarSseStreams();
  assert.equal(referencias.length,8);
  assert.ok(referencias.every(ref=>ref.evento==="value"));
  assert.ok(referencias.every(ref=>ref.url.startsWith(ctx.FB+"/")));
  ctx._feedsDir.forEach(feed=>feed.close());
  assert.equal(apagadas.length,8);
});

test("la referencia compartida traduce una URL RTDB a una ruta local y rechaza otro origen", () => {
  const rutas=[];
  const ctx={
    URL, window:{location:{href:"https://app.test/director.html"}},
    firebaseConfig:{databaseURL:"https://db.test"},
    _mxRelojDb:{ref:ruta=>{rutas.push(ruta);return ruta;}}
  };
  vm.createContext(ctx);
  vm.runInContext(extraer(leer("mx-core.js"),"function mxFirebaseRefCompartida(","var CATEGORIAS_RC = ["),ctx);
  assert.equal(ctx.mxFirebaseRefCompartida("https://db.test/mx_pro/circuitos/c1/sala.json"),"mx_pro/circuitos/c1/sala");
  ctx.firebaseConfig.databaseURL="https://db.test/base";
  assert.equal(ctx.mxFirebaseRefCompartida("https://db.test/base/mx_pro/circuitos/c1/sala.json"),"mx_pro/circuitos/c1/sala");
  assert.deepEqual(rutas,["mx_pro/circuitos/c1/sala","mx_pro/circuitos/c1/sala"]);
  assert.throws(()=>ctx.mxFirebaseRefCompartida("https://otro.test/base/sala.json"),/no pertenece/);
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
    calibrarFondo(ordenId){ ctx.calibraciones++; ctx.ultimaOrden=ordenId; }, ahoraSrv:() => 100000
  };
  vm.createContext(ctx);
  vm.runInContext(extraer(leer("mx-antena.js"), "function procesarSala(", "function enviarTelemetria("), ctx);
  const sala = { comandosAntena:{ ant_1:{ ts:99999, calibrar:true }, ant_2:{ ts:100000, calibrar:true, ordenId:"orden-2" } } };
  ctx.procesarSala(sala); ctx.procesarSala(sala);
  assert.equal(ctx.calibraciones, 1);
  assert.equal(ctx.ultimaOrden,"orden-2");
  sala.cmd = { antId:"ant_2", ts:100001, calibrar:true };
  ctx.procesarSala(sala);
  assert.equal(ctx.calibraciones, 2);
});

test("la calibración rápida espera la preparación y confirma la orden de cada cámara", async () => {
  const elementos={}, enviados=[], timers=[];
  let terminar;
  const preparacion=new Promise(resolve=>{terminar=resolve;});
  const ctx={
    console, Promise, Date, Math, Number, FB:"/circuito",
    rootCache:{sala:{},antenas:{ant_1:{camOk:true,calibrada:true,frameTs:1},ant_2:{camOk:false}}},
    _dirAntenasObservadas:{ant_1:true,ant_2:true},
    document:{getElementById:id=>elementos[id]||(elementos[id]={textContent:"",disabled:false})},
    mxAntenaReciente:(r,id)=>!!r[id],antenaVideoEnVivo:a=>!!a.camOk,
    mxMonitor:{prepararReloj:()=>preparacion},actualizarRelojMonitorDir(){},errorMonitorDir(e){throw e;},
    ahoraSrv:()=>1000,setTimeout:fn=>{timers.push(fn);return 1;},clearTimeout(){},
    fetchCmdCamDir:(url,opts)=>{enviados.push(JSON.parse(opts.body));return Promise.resolve();}
  };
  vm.createContext(ctx);
  vm.runInContext(extraer(leer("mx-director-cam.js"),"function prepararRelojCalibracionDir()","function calibrarAmbas10s()"),ctx);
  ctx.calibrarDirectoDir();
  ctx.actualizarCalibracionRapidaDir();
  assert.equal(elementos.btnCalibrarDirectoDir.disabled,true);
  terminar({cambiado:true,sala:{}});
  await new Promise(setImmediate);
  assert.equal(enviados.length,1);
  assert.ok(enviados[0].ordenId);
  assert.match(elementos.estadoAccionesDirectasDir.textContent,/sin fotogramas/);
  ctx.rootCache.antenas.ant_1.calibracionOrden=enviados[0].ordenId;
  ctx.actualizarCalibracionRapidaDir();
  assert.equal(elementos.btnCalibrarDirectoDir.disabled,false);
  assert.match(elementos.estadoAccionesDirectasDir.textContent,/ant_2.*sin fotogramas/);
  assert.doesNotMatch(elementos.estadoAccionesDirectasDir.textContent,/Sin confirmación/);
});

test("una calibración antigua sin token no se confirma con estado anterior a la orden", async () => {
  const elementos={}, enviados=[];
  const ctx={
    console, Promise, Date, Math, Number, FB:"/circuito",
    rootCache:{sala:{},antenas:{ant_1:{camOk:true,calibrada:false,ts:999}}},
    _dirAntenasObservadas:{ant_1:true},
    document:{getElementById:id=>elementos[id]||(elementos[id]={textContent:"",disabled:false})},
    mxAntenaReciente:()=>true,antenaVideoEnVivo:()=>true,
    mxMonitor:{prepararReloj:async()=>({cambiado:true,sala:{}})},actualizarRelojMonitorDir(){},errorMonitorDir(e){throw e;},
    ahoraSrv:()=>1000,setTimeout:()=>1,clearTimeout(){},
    fetchCmdCamDir:(url,opts)=>{enviados.push(JSON.parse(opts.body));return Promise.resolve();}
  };
  vm.createContext(ctx);
  vm.runInContext(extraer(leer("mx-director-cam.js"),"function prepararRelojCalibracionDir()","function calibrarAmbas10s()"),ctx);
  ctx.calibrarDirectoDir(); await new Promise(setImmediate);
  ctx.rootCache.antenas.ant_1={camOk:true,calibrada:true,ts:1001};
  ctx.actualizarCalibracionRapidaDir();
  assert.equal(elementos.btnCalibrarDirectoDir.disabled,true);
  ctx.rootCache.antenas.ant_1={camOk:true,calibrada:false,ts:1002};
  ctx.actualizarCalibracionRapidaDir();
  ctx.rootCache.antenas.ant_1={camOk:true,calibrada:true,ts:1003};
  ctx.actualizarCalibracionRapidaDir();
  assert.equal(elementos.btnCalibrarDirectoDir.disabled,false);
  assert.match(elementos.estadoAccionesDirectasDir.textContent,/Cámaras calibradas/);
});

test("la antena publica vídeo para su solicitud y respeta la desactivación", async () => {
  const enviados = [], intervalos = [];
  const ctx = {
    setInterval:(fn,ms) => { fn.delay=ms;intervalos.push(fn); }, Date, Math, Promise,
    antenaPuedeOperar:() => true, _esSoloPilotoAnt:false, _esCamaraUSBDirAnt:false, antId:"ant_2",
    cfg:{ previewAntenas:{ ant_2:{ activo:true, ts:100000 } }, estado:"ESPERA" },
    ahoraSrv:() => 100000, calibradaOk:true, est:"LIBRE", _cameraPreviewUntil:0,
    camOk:true, _lastImageSentAt:0, _imgBusy:false, _imgCleared:true,
    document:{ getElementById:() => ({ videoWidth:640, videoHeight:480 }) },
    _cnvLive:{}, _ctxLive:{ drawImage(){} }, codificarCapturaNitida:() => "imagen",
    FB_IMG:"/imagenes", comprobarRespuestaAnt(){}, reportarErrorRedAnt:(_, e) => { throw e; },
    fetch:(url, opciones) => { enviados.push({ url, metodo:opciones.method }); return Promise.resolve({ ok:true }); },
    mxFetchConTimeout:(url, opciones) => { enviados.push({ url, metodo:opciones.method }); return Promise.resolve({ ok:true }); }
  };
  vm.createContext(ctx);
  cargarPublicadorPreviewAntena(leer("mx-antena.js"),ctx);
  assert.equal(intervalos[0].delay,250);
  intervalos[0]();
  await new Promise(setImmediate);
  assert.deepEqual(enviados[0], { url:"/imagenes/ant_2.json?print=silent", metodo:"PUT" });
  ctx.cfg.previewAntenas.ant_2.activo = false;
  intervalos[0]();
  await new Promise(setImmediate);
  assert.deepEqual(enviados[1], { url:"/imagenes/ant_2.json", metodo:"DELETE" });
});

test("la antena no publica vídeo en espera aunque no esté calibrada", async () => {
  const enviados = [], intervalos = [];
  const ctx = {
    setInterval:(fn,ms) => { fn.delay=ms;intervalos.push(fn); }, Date, Math, Promise,
    antenaPuedeOperar:() => true, _esSoloPilotoAnt:false, _esCamaraUSBDirAnt:false, antId:"ant_1",
    cfg:{ previewAntenas:{}, estado:"WARMUP", verVivo:false },
    ahoraSrv:() => 100000, calibradaOk:false, est:"LIBRE", _cameraPreviewUntil:0,
    camOk:true, _lastImageSentAt:0, _imgBusy:false, _imgCleared:false,
    document:{ getElementById:() => ({ videoWidth:640, videoHeight:480 }) },
    _cnvLive:{}, _ctxLive:{ drawImage(){} }, codificarCapturaNitida:() => "imagen",
    FB_IMG:"/imagenes", comprobarRespuestaAnt(){}, reportarErrorRedAnt:(_, e) => { throw e; },
    fetch:(url, opciones) => { enviados.push({ url, metodo:opciones.method }); return Promise.resolve({ ok:true }); },
    mxFetchConTimeout:(url, opciones) => { enviados.push({ url, metodo:opciones.method }); return Promise.resolve({ ok:true }); }
  };
  vm.createContext(ctx);
  cargarPublicadorPreviewAntena(leer("mx-antena.js"),ctx);
  assert.equal(intervalos[0].delay,250);
  intervalos[0]();
  await new Promise(setImmediate);
  assert.deepEqual(enviados, [{url:"/imagenes/ant_1.json",metodo:"DELETE"}]);
});

test("la webcam USB integra vista de 5 fps con capturas ajustadas a 400 píxeles",async()=>{
  let ahora=100000;
  const Reloj=class extends Date {static now(){return ahora;}};
  const intervalos=[],enviados=[],dibujo=[];
  const ctx={
    setInterval:(fn,ms)=>{intervalos.push({fn,ms});},
    Date:Reloj,Math,Promise,
    antenaPuedeOperar:()=>true,_esSoloPilotoAnt:false,_esCamaraUSBDirAnt:true,antId:"ant_1",
    cfg:{previewAntenas:{ant_1:{activo:true,ts:100000}},estado:"ESPERA"},
    ahoraSrv:()=>100000,camOk:true,_lastImageSentAt:0,_imgBusy:false,_imgCleared:true,
    document:{getElementById:()=>({videoWidth:1280,videoHeight:720})},
    _cnvLive:{},_ctxLive:{drawImage:(video,x,y,width,height)=>dibujo.push([width,height])},
    codificarCapturaNitida:()=>"jpeg",FB_IMG:"/imagenes",comprobarRespuestaAnt:()=>{},
    reportarErrorRedAnt:(_,error)=>{throw error;},
    mxFetchConTimeout:(url,opciones)=>{enviados.push({url,metodo:opciones.method});return Promise.resolve({ok:true});}
  };
  vm.createContext(ctx);
  cargarPublicadorPreviewAntena(leer("mx-antena.js"),ctx);
  assert.equal(intervalos[0].ms,100);
  intervalos[0].fn();await new Promise(setImmediate);
  ahora+=100;intervalos[0].fn();await new Promise(setImmediate);
  assert.equal(enviados.length,1);
  ahora+=100;intervalos[0].fn();await new Promise(setImmediate);
  assert.equal(enviados.length,2);
  assert.deepEqual(dibujo,[[400,225],[400,225]]);
});

test("la webcam USB aplica -1 EV cuando el navegador ofrece compensación y los demás puestos conservan -0.5 EV",async()=>{
  async function compensacion(esUSB) {
    let valorAplicado=null;
    const pista={
      applyConstraints:opciones=>{valorAplicado=opciones.advanced[0].exposureCompensation;return Promise.resolve();},
      getCapabilities:()=>({exposureMode:["continuous"],exposureCompensation:{min:-2,max:2,step:0.5}}),
      getConstraints:()=>({}),
      getSettings:()=>({exposureCompensation:valorAplicado})
    };
    const ctx={
      console,Promise,Number,Math,Object,
      navigator:{userAgent:"Windows"},
      document:{getElementById:()=>({disabled:false})},
      _cameraSettingsBusy:false,_esCamaraUSBDirAnt:esUSB,_modoLuzAnt:"interior",
      _camStarting:null,_camStream:{getVideoTracks:()=>[pista]},
      pintarTelemetriaCamaraAntena(){},mostrarAvisoAnt(){},invalidarCalibracionCamaraAntena(){},
      _luzEstadoAnt:""
    };
    vm.createContext(ctx);
    vm.runInContext(extraer(leer("mx-antena.js"),"function ajustarRangoCamaraAntena(","prepararZonaPistaAnt();"),ctx);
    await ctx.aplicarAjustesCamaraAntena(pista,false);
    return valorAplicado;
  }
  assert.equal(await compensacion(true),-1);
  assert.equal(await compensacion(false),-0.5);
});

test("Dirección no consulta imágenes mientras el SSE esté abierto y mantiene el fallback", async () => {
  const intervalos=[], peticiones=[];
  const elementos={
    acc_lab:{style:{display:"none"}}, acc_wu:{style:{display:"none"}},
    img_ant_1:{removeAttribute(){}}
  };
  const ctx={
    console,Promise,Date,Number,Math,JSON,EventSource:function(){},
    _dirIniciado:true,_panelDireccion:"antenas",_calibracionFeed:false,_camaraSeleccionadaDir:"ant_1",
    _idImgVistaDir:"ant_1",_esImgVistaDir:{readyState:1},_camImgLastTs:{ant_1:0},
    _peticionesVistaDir:{},_camImgPollBusy:{},testOn:false,
    rootCache:{sala:{verVivo:true,estado:"ESPERA"},antenas:{ant_1:{}}},_dirAntenasObservadas:{ant_1:true},
    _esWu:null,FB_IMG:"/imagenes",FB_WU:"/capturas",
    document:{getElementById:id=>elementos[id]||(elementos[id]={style:{display:"none"},removeAttribute(){}})},
    mxAntenaReciente:()=>true,
    fetchDirectorFirebase:(url,opciones)=>{peticiones.push(url);return Promise.resolve({ok:true,json:async()=>({img:"frame"})});},
    setInterval:(fn,ms)=>{intervalos.push({fn,ms});}
  };
  vm.createContext(ctx);
  const codigo=leer("mx-director-main.js"), inicio=codigo.indexOf("  setInterval(function() {\n    var labAbierto"),
    fin=codigo.indexOf("\n  setInterval(function(){ pintarAntenasTel()",inicio);
  vm.runInContext(codigo.slice(inicio,fin),ctx);
  intervalos[0].fn();
  await new Promise(setImmediate);
  assert.equal(peticiones.length,0);
  ctx._esImgVistaDir.readyState=2;
  intervalos[0].fn();
  await new Promise(setImmediate);
  assert.equal(peticiones.length,1);
});

test("la zona predeterminada es completa y rechaza coordenadas inválidas", () => {
  const ctx = { localStorage:{ getItem:() => null } };
  vm.createContext(ctx);
  vm.runInContext(leer("mx-zona-pista.js"), ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.mxZonaPista.leer("circuito"))), { top:0, bottom:100, left:0, right:100 });
  assert.equal(ctx.mxZonaPista.validar({ top:0, bottom:0, left:0, right:100 }), false);
  assert.equal(ctx.mxZonaPista.validar({ top:0, bottom:100, left:-1, right:100 }), false);
});

test("los fotogramas siguen vigentes entre actualizaciones de estado y caducan si la imagen se congela",()=>{
  let reloj=1000;
  let ahoraServidor=50000;
  const Fecha=class extends Date { static now(){return reloj;} };
  const ctx={Date:Fecha,Number,ahoraSrv:()=>ahoraServidor};
  vm.createContext(ctx);
  vm.runInContext(extraer(leer("mx-core.js"),"function mxRegistrarAntenas(","function mxTieneFirmaParaModo("),ctx);
  const registros={}, meta={ts:50000,frameTs:49500,camOk:true,videoWidth:640,videoHeight:480};
  ctx.mxRegistrarAntenas(registros,{ant_1:meta});
  assert.equal(ctx.mxAntenaVideoEnVivo(registros,"ant_1",meta),true);

  reloj+=1000;
  ahoraServidor+=1000;
  meta.ts+=1000;
  ctx.mxRegistrarAntenas(registros,{ant_1:meta});
  assert.equal(ctx.mxAntenaVideoEnVivo(registros,"ant_1",meta),true);

  reloj+=4000;
  ahoraServidor+=4000;
  meta.ts+=4000;
  ctx.mxRegistrarAntenas(registros,{ant_1:meta});
  assert.equal(ctx.mxAntenaVideoEnVivo(registros,"ant_1",meta),false);

  reloj+=1000;
  ahoraServidor+=1000;
  meta.ts+=1000;
  meta.frameTs=meta.ts-500;
  ctx.mxRegistrarAntenas(registros,{ant_1:meta});
  assert.equal(ctx.mxAntenaVideoEnVivo(registros,"ant_1",meta),true);

  const recarga={};
  ahoraServidor+=6500;
  ctx.mxRegistrarAntenas(recarga,{ant_1:meta});
  assert.equal(ctx.mxAntenaVideoEnVivo(recarga,"ant_1",meta),false);
});

test("la webcam USB integrada queda limitada a Meta y conserva aislada su selección de cámara",()=>{
  const html=leer("director.html"), antena=leer("mx-antena.js");
  assert.match(html,/id="btnIniciarWebcamUsbDir"[^>]+onclick="iniciarWebcamUsbDir\(\)"/);
  assert.match(html,/id="iframeWebcamUsbDir"[^>]+allow="camera; fullscreen"/);
  assert.match(antena,/_esCamaraUSBDirAnt \? "mx_antena_usb_dir_camera_id" : "mx_antena_camera_id"/);
  assert.match(antena,/_esSoloPilotoAnt \|\| _esCamaraUSBDirAnt \? "ant_1"/);
  assert.match(antena,/frameRate:_esCamaraUSBDirAnt\?\{ideal:30,min:24\}:\{ideal:60,min:30\}/);
});

test("la webcam integrada no ocupa Meta si ya hay otra antena activa y permite cerrarla",async()=>{
  async function preparar(meta) {
    const elementos={
      btnIniciarWebcamUsbDir:{disabled:false,hidden:false},
      btnDetenerWebcamUsbDir:{hidden:true},
      estadoWebcamUsbDir:{textContent:""},
      contenedorWebcamUsbDir:{hidden:true},
      iframeWebcamUsbDir:{src:"",addEventListener(event,callback){this.onLoad=callback;}}
    };
    const ctx={
      Promise,Date,console,FB:"/circuito",_webcamUsbDirRevision:0,_webcamUsbDirFrame:null,
      ahoraSrv:()=>1000,document:{getElementById:id=>elementos[id]},
      fetchDirectorFirebase:async()=>({ok:true,json:async()=>meta})
    };
    vm.createContext(ctx);
    vm.runInContext(extraer(leer("mx-director-main.js"),"function iniciarWebcamUsbDir()","function cargarGaleriaFotoDir()"),ctx);
    ctx.iniciarWebcamUsbDir();
    await new Promise(setImmediate);
    return {ctx,elementos};
  }
  const ocupada=await preparar({ts:1000});
  assert.equal(ocupada.elementos.iframeWebcamUsbDir.src,"");
  assert.match(ocupada.elementos.estadoWebcamUsbDir.textContent,/ya está activa/);

  const libre=await preparar(null);
  assert.equal(libre.elementos.iframeWebcamUsbDir.src,"antena.html?camaraUSBDir=1");
  assert.equal(libre.elementos.contenedorWebcamUsbDir.hidden,false);
  libre.ctx.detenerWebcamUsbDir();
  assert.equal(libre.elementos.iframeWebcamUsbDir.src,"about:blank");
  assert.equal(libre.elementos.contenedorWebcamUsbDir.hidden,true);
});

test("la calibración individual rechaza el estado de cámara sin fotogramas actuales",()=>{
  const elementos={},ctx={
    rootCache:{antenas:{ant_1:{camOk:true,videoWidth:640,videoHeight:480}}},
    _dirAntenasObservadas:{ant_1:true},
    mxAntenaReciente:()=>true,
    antenaVideoEnVivo:()=>false,
    document:{getElementById:id=>elementos[id]||(elementos[id]={textContent:""})},
    prepararRelojCalibracionDir(){throw new Error("No debe preparar el cronómetro");}
  };
  vm.createContext(ctx);
  vm.runInContext(extraer(leer("mx-director-cam.js"),"function calibrarUna(","function prepararRelojCalibracionDir("),ctx);
  ctx.calibrarUna("ant_1");
  assert.match(elementos.estadoCamDir.textContent,/no hay fotogramas actuales/);
});
test("una zona remota inválida se comunica y sustituye por la imagen completa", async () => {
  const recibidas=[],errores=[];
  const ctx={
    localStorage:{getItem:()=>null},FB_ROOT:"/firebase",Date,Promise,console,
    setInterval:()=>1,clearInterval(){},
    mxFetchPublicoConTimeout:()=>Promise.resolve({ok:true,json:async()=>({top:80,bottom:20,left:0,right:100})})
  };
  vm.createContext(ctx);vm.runInContext(leer("mx-zona-pista.js"),ctx);
  const feed=ctx.mxZonaPista.observar("sala",z=>recibidas.push(z),e=>errores.push(e.message));
  await new Promise(resolve=>setImmediate(resolve));feed.close();
  assert.match(errores[0],/no válida/);
  assert.deepEqual(JSON.parse(JSON.stringify(recibidas[0])),{top:0,bottom:100,left:0,right:100});
});

test("una zona estrecha que no contiene píxeles usa el fotograma completo", () => {
  const ctx = {
    PW:192, PH:108, _zonaPistaAnt:{ top:1, bottom:2, left:0, right:100 },
    console, aviso:"", mostrarAvisoAnt:mensaje => { ctx.aviso = mensaje; },
    mxZonaPista:{validar:() => true}
  };
  vm.createContext(ctx);
  const antena = leer("mx-antena.js");
  vm.runInContext(extraer(antena, "function actualizarLimitesPistaAnt()", "function interseccionPistaAnt("), ctx);
  ctx.actualizarLimitesPistaAnt();
  assert.match(ctx.aviso, /demasiado pequeña/);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx._limitesPistaAnt)),{x:0,y:0,w:192,h:108});
});

test("una petición de cámara reintenta un fallo temporal sin duplicar el comando", async () => {
  const intentos=[], errores=[];
  const ctx={
    Promise, Error, console, _ultimoErrorCmdCamDir:"", _ultimoErrorCmdCamDirTs:0,
    document:{getElementById:() => ({textContent:""})},
    mxFetchConTimeout:(url, opciones) => {
      intentos.push({url,body:opciones.body});
      return intentos.length===1 ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve({ok:true});
    }
  };
  vm.createContext(ctx);
  const antena=leer("mx-director-cam.js");
  vm.runInContext(extraer(antena,"function fetchFirebaseCamDirConReintento(","function antenaVideoEnVivo("),ctx);
  vm.runInContext(extraer(antena,"function mostrarErrorCmdCamDir(","function calibrarUna("),ctx);
  await ctx.fetchCmdCamDir("/comando",{method:"PUT",body:'{"calibrar":true}'},"Calibrar");
  assert.equal(intentos.length,2);
  assert.deepEqual(intentos[0],intentos[1]);
  assert.equal(errores.length,0);
});

test("eliminar una captura y vaciar la bandeja reintenta un fallo temporal de red", async () => {
  const intentos=[], estado={textContent:""};
  const ctx={
    Promise, console, FB_WU:"/warmup_capturas", warmupCaps:{individual:{}},
    _capturasAsignandoDir:{}, _capturasSeleccionadasDir:{}, _lastWuSig:"",
    document:{getElementById:id=>id==="estadoCapturasDir"?estado:null},
    pintarBandejasWarmup(){}, alert(){},
    mxFetchConTimeout:(url,opciones) => {
      intentos.push({url,method:opciones.method});
      return intentos.length%2 ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve({ok:true});
    }
  };
  vm.createContext(ctx);
  const antena=leer("mx-director-cam.js");
  vm.runInContext(extraer(antena,"function fetchFirebaseCamDirConReintento(","function antenaVideoEnVivo("),ctx);
  vm.runInContext(extraer(antena,"function descartarCaptura(","function borrarFirmaWuPiloto("),ctx);
  vm.runInContext(extraer(antena,"function limpiarBandejaWarmup(","function borrarFirmasWuPiloto("),ctx);
  await ctx.descartarCaptura("individual");
  ctx.warmupCaps={restante:{}};
  await ctx.limpiarBandejaWarmup();
  assert.deepEqual(intentos.map(x=>x.method),["DELETE","DELETE","DELETE","DELETE"]);
  assert.match(intentos[0].url,/individual\.json$/);
  assert.match(intentos[2].url,/warmup_capturas\.json$/);
});

test("el movimiento en la franja de meta dentro de la zona dispara sin esperar al pico", () => {
  let ahora=1000000, datos=new Uint8ClampedArray(192*108*4), pasos=0;
  const elementos={}, video={videoWidth:640,videoHeight:360};
  class Reloj extends Date { static now(){return ahora;} }
  const ctx={
    Date:Reloj, Math, Number, Uint8ClampedArray, window:{},setTimeout:()=>1,clearTimeout(){}, camOk:true, antId:"ant_1", PW:192, PH:108,
    document:{getElementById:id=>id==="vid"?video:(elementos[id] ||= {style:{},textContent:""})},
    _fpsCnt:0,_fpsTs:ahora,_fpsVal:0,_resTxt:"",calibradaOk:true,est:"LIBRE",calHasta:0,
    _zonaPistaAnt:{top:20,bottom:80,left:20,right:80},_limitesPistaAnt:{x:39,y:22,w:114,h:64},
    _cnv:{},_ctx:{drawImage(){}},_ctxProc:{drawImage(){},getImageData(){return {data:datos};}},
    fondoFull:new Uint8ClampedArray(datos.length), _esSoloPilotoAnt:false,_watchdogCruce:null,_cruceOcupado:false,
    cfg:{estado:"EN_CURSO",modoDet:"TODO",orientacion:"V",roi:{posX:50},sensPct:0.07,pxDiff:45,retardoMs:25,autoCurva:true},
    _colorSampleTs:0,_prevColorContact:false,_trigPendTs:0,_picoCruceAnt:null,framesHit:0,ultMs:0,
    _golpeFrames:0,_golpeDesde:0,_soloEscenaRef:null,_soloQuietDesde:0,_soloQuietFrames:0,_fondoQuietoDesde:0,
    guardarFotograma:data=>({data,ts:ahora}),fotogramasRecientes:()=>[],actualizarColorVivo(){},
    ahoraSrv:()=>ahora,comprobarEsquinasMovidas:()=>false,actualizarFondoSiQuieto(){},reiniciarFotogramas(){},
    evaluarRoiColor:()=>null,emitirPaso:()=>{pasos++;},mostrarAvisoAnt(){},hablarAnt(){},mxBeep(){}
  };
  vm.createContext(ctx);
  const codigo=leer("mx-antena.js");
  vm.runInContext(extraer(codigo,"function esRadarIndependienteAnt()","var _fondoQuietoDesde"),ctx);
  vm.runInContext(extraer(codigo,"function compensarExposicionAnt(","var _pasosPendientesAnt"),ctx);
  vm.runInContext(extraer(codigo,"function procFrame()","function iniciarBucleVision"),ctx);
  for(let y=0;y<20;y++)for(let x=85;x<105;x++){const k=(y*192+x)*4;datos[k]=255;}
  ctx.procFrame();assert.equal(pasos,0);
  datos=new Uint8ClampedArray(datos.length);
  for(let y=30;y<65;y++)for(let x=90;x<103;x++){const k=(y*192+x)*4;datos[k]=255;}
  ahora+=40;ctx.procFrame();ahora+=40;ctx.procFrame();
  assert.equal(pasos,1);
});

test("HIBRIDO registra el paso de color aunque no pueda identificar al piloto", () => {
  let ahora=1000000, datos=new Uint8ClampedArray(192*108*4);
  const elementos={}, pasos=[], video={videoWidth:640,videoHeight:360};
  class Reloj extends Date { static now(){return ahora;} }
  const ctx={
    Date:Reloj, Math, Number, Uint8ClampedArray, window:{},setTimeout:()=>1,clearTimeout(){}, camOk:true, antId:"ant_1", PW:192, PH:108,
    document:{getElementById:id=>id==="vid"?video:(elementos[id] ||= {style:{},textContent:""})},
    _fpsCnt:0,_fpsTs:ahora,_fpsVal:0,_resTxt:"",calibradaOk:true,est:"LIBRE",calHasta:0,
    _zonaPistaAnt:{top:0,bottom:100,left:0,right:100},_limitesPistaAnt:{x:0,y:0,w:192,h:108},
    _cnv:{},_ctx:{drawImage(){}},_ctxProc:{drawImage(){},getImageData(){return {data:datos};}},
    fondoFull:new Uint8ClampedArray(datos.length), _esSoloPilotoAnt:false,_watchdogCruce:null,_cruceOcupado:false,
    cfg:{estado:"EN_CURSO",modoDet:"HIBRIDO",orientacion:"V",roi:{posX:50},sensPct:0.07,pxDiff:45,retardoMs:25,autoCurva:false},
    _colorSampleTs:0,_prevColorContact:false,_trigPendTs:0,_picoCruceAnt:null,framesHit:0,ultMs:0,
    _golpeFrames:0,_golpeDesde:0,_soloEscenaRef:null,_soloQuietDesde:0,_soloQuietFrames:0,_fondoQuietoDesde:0,
    guardarFotograma:data=>({data,ts:ahora}),fotogramasRecientes:()=>[],actualizarColorVivo(){},
    ahoraSrv:()=>ahora,comprobarEsquinasMovidas:()=>false,actualizarFondoSiQuieto(){},reiniciarFotogramas(){},
    detectarColorVivoEnRoi:()=>true,mejorFotogramaColor:(frames,fallback)=>fallback,
    evaluarRoiColor:()=>({pid:"",candidatos:0,colNom:"ROJO",info:"Sin coincidencia"}),
    emitirPaso:(pid,sinFf,frame,lectura)=>pasos.push({pid,sinFf,frame,lectura}),
    mostrarAvisoAnt(){},hablarAnt(){},mxBeep(){},enviarTelemetria(){}
  };
  vm.createContext(ctx);
  const codigo=leer("mx-antena.js");
  vm.runInContext(extraer(codigo,"function esRadarIndependienteAnt()","var _fondoQuietoDesde"),ctx);
  vm.runInContext(extraer(codigo,"function compensarExposicionAnt(","var _pasosPendientesAnt"),ctx);
  vm.runInContext(extraer(codigo,"function procFrame()","function iniciarBucleVision"),ctx);
  ctx.procFrame(); ahora+=40; ctx.procFrame();
  assert.equal(pasos.length,1);
  assert.equal(pasos[0].pid,"");
  assert.equal(pasos[0].lectura.colNom,"ROJO");
});

test("detener la cámara libera pistas y cancela el bucle de vídeo", () => {
  const cancelados = [], detenidas = [];
  const video = {
    srcObject: {},
    cancelVideoFrameCallback: id => cancelados.push(["video", id])
  };
  const ctx = {
    document: { getElementById: id => id === "vid" ? video : null },
    _visionLoopToken: 3, _visionLoopStarted: true, _visionCallbackId: 7, _visionRafId: 9,
    _camStream: { getTracks: () => [{ stop: () => detenidas.push(true) }] },
    cancelAnimationFrame: id => cancelados.push(["raf", id])
  };
  vm.createContext(ctx);
  const codigo = leer("mx-antena.js");
  vm.runInContext(extraer(codigo, "function detenerStreamCamaraAntena()", "function detenerCamaraSoloPiloto()"), ctx);
  ctx.detenerStreamCamaraAntena();
  assert.deepEqual(detenidas, [true]);
  assert.deepEqual(cancelados, [["video", 7], ["raf", 9]]);
  assert.equal(ctx._visionLoopToken, 4);
  assert.equal(ctx._visionLoopStarted, false);
  assert.equal(ctx._visionCallbackId, 0);
  assert.equal(ctx._visionRafId, 0);
  assert.equal(ctx._camStream, null);
  assert.equal(video.srcObject, null);
});

test("una página Antena en BFCache no sigue publicando telemetría", () => {
  let llamadas = 0;
  const ctx = {
    _paginaAntenaActiva:false,
    antenaPuedeOperar:() => true,
    fetch:() => { llamadas++; return Promise.resolve({ok:true}); }
  };
  vm.createContext(ctx);
  const codigo = leer("mx-antena.js");
  vm.runInContext(extraer(codigo, "function enviarTelemetria()", "function detenerStreamCamaraAntena()"), ctx);
  ctx.enviarTelemetria();
  assert.equal(llamadas, 0);
});
