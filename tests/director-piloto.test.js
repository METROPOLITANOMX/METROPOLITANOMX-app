"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const leer=nombre=>fs.readFileSync(path.join(__dirname,"..",nombre),"utf8");

test("inscripción compartida conserva vueltas ante escrituras simultáneas", async () => {
  const codigo=leer("mx-core.js");
  let piloto=null, version=0, conflicto=true;
  const ctx={ahoraSrv:()=>1000, setTimeout, clearTimeout, fetch:async (url,op={})=>{
    if(!op.method) return {ok:true,headers:{get:()=>String(version)},json:async()=>piloto};
    if(conflicto) { conflicto=false;piloto={nombre:"Ana",vueltas:3,mejorMs:8500,tiempos:[8500]};version++;return {status:412}; }
    assert.equal(op.headers["if-match"],String(version));
    piloto=JSON.parse(op.body);version++;
    return {ok:true,status:200};
  }};
  vm.createContext(ctx);
  ctx.mxFetchFirebaseDireccion=ctx.fetch;
  vm.runInContext(codigo.slice(codigo.indexOf("function mxInscribirPiloto("),codigo.indexOf("function mxFetchConTimeout(")),ctx);
  await ctx.mxInscribirPiloto("/circuito","ana"," Ana ","");
  assert.equal(piloto.nombre,"Ana");
  assert.equal(piloto.dorsal,"1");
  assert.equal(piloto.vueltas,3);
  assert.deepEqual(piloto.tiempos,[8500]);
  assert.equal(piloto.enPista,true);
  await assert.rejects(ctx.mxInscribirPiloto("/circuito","ana/otra","Ana","7"),/cuenta de piloto válidos/);
});

test("una inscripción sin respuesta termina y no escribe si la lectura llega tarde",async()=>{
  const codigo=leer("mx-core.js");
  let vencer, responder, escrituras=0;
  const ctx={ahoraSrv:()=>1000,setTimeout:fn=>{vencer=fn;return 1;},clearTimeout(){},
    fetch:(url,op={})=>op.method?(escrituras++,Promise.resolve({ok:true})):
      new Promise(resolve=>{responder=resolve;})};
  vm.createContext(ctx);
  ctx.mxFetchFirebaseDireccion=ctx.fetch;
  vm.runInContext(codigo.slice(codigo.indexOf("function mxInscribirPiloto("),codigo.indexOf("function mxFetchConTimeout(")),ctx);
  const solicitud=ctx.mxInscribirPiloto("/circuito","ana","Ana","7");
  vencer();
  await assert.rejects(solicitud,/Sin respuesta de Firebase/);
  responder({ok:true,headers:{get:()=>"1"},json:async()=>null});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(escrituras,0);
});

test("Director-Piloto usa la misma inscripción y cambia de vista sin desconectar", async () => {
  const codigo=leer("mx-director-main.js"), escrituras=[], elementos={};
  const piloto={_soloIndividual:null,_tabAct:"showroom",miNom:"Ana",
    mxGar:{_s:{idx:0},recargarLocal(){}},document:{getElementById:()=>({})},
    verTab(t){this._tabAct=t;}};
  const frame={contentWindow:piloto,atributo:"",getAttribute(){return this.atributo;},removeAttribute(){this.atributo="";},
    set src(v){this.atributo=v;}};
  function elemento(id){return elementos[id] ||= {style:{},textContent:"",className:"",disabled:false};}
  elementos.pilotoIntegradoDir=frame;
  const ctx={document:{getElementById:elemento},localStorage:{getItem:k=>k==="mxp_sesion_piloto"?"ana":"Ana"},uid:"ana",miNom:"Ana",FB:"/circuito",
    dirPilotoOn:false,_tabDir:"control",_lastPilSig:"",rootCache:{pilotos:{}},
    mxGar:{_s:{idx:0},getDorsal:()=>"7",actualizarRango(){},subirNube(){},cerrarCamaras(){},pintarGaraje(){},pintarTiempos(){},recargarLocal(){}},
    mxInscribirPiloto:async (base,id,nombre,dorsal)=>{escrituras.push({base,id,nombre,dorsal});return {nombre,dorsal,vueltas:2};},
    fetch:async (url,op)=>{escrituras.push({url,op});return {ok:true};},pintarDirUI(){},alert(){},console};
  vm.createContext(ctx);
  ctx.fetchDirectorFirebase=ctx.fetch;
  vm.runInContext(codigo.slice(codigo.indexOf("function aplicarModoDirPilotoUI("),codigo.indexOf('document.getElementById("pilotoIntegradoDir").addEventListener')),ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function inscribirDirPiloto()"),codigo.indexOf("function obtenerChecklistManga()")),ctx);
  await ctx.toggleDirPiloto();
  assert.equal(ctx.dirPilotoOn,true);
  assert.equal(escrituras[0].id,"ana");
  ctx.verTabDir("pista");
  assert.equal(frame.atributo,"piloto.html?modo=director");
  piloto._tabAct="sala";
  ctx.verTabDir("control");
  assert.equal(piloto._tabAct,"showroom");
  assert.equal(ctx.dirPilotoOn,true);
  assert.equal(escrituras.length,1);
  await ctx.toggleDirPiloto();
  assert.equal(ctx.dirPilotoOn,false);
  assert.equal(escrituras[1].url,"/circuito/pilotos/ana.json");
  ctx.mxInscribirPiloto=async()=>{throw new Error("HTTP 403");};
  await ctx.toggleDirPiloto();
  assert.equal(ctx.dirPilotoOn,false);
  assert.equal(elemento("btnDirPiloto").disabled,false);
  assert.match(elemento("estadoDirPiloto").textContent,/HTTP 403/);
  ctx.uid="director";ctx.miNom="Director MX";
  await ctx.toggleDirPiloto();
  assert.equal(escrituras.length,2);
  assert.equal(elemento("accesoCuentaPilotoDir").style.display,"inline-block");
  assert.match(elemento("estadoDirPiloto").textContent,/cuenta de piloto/);
  assert.equal(elemento("btnDirPiloto").disabled,false);
});

test("la cuenta de piloto vuelve a Dirección después de iniciar sesión con sesión de director",()=>{
  const codigo=leer("mx-index.js"), valores={mxp_inst_role:"DIRECCION",mxp_dir_ok:"1",mxp_uid:"director"}, sesion={mxp_dir_auth_uid:"director"}, location={search:"?directorPiloto=1",href:""};
  const ctx={localStorage:{setItem:(k,v)=>{valores[k]=v;},getItem:k=>valores[k],removeItem:k=>{delete valores[k];}},
    sessionStorage:{getItem:k=>sesion[k]||null,setItem:(k,v)=>{sesion[k]=v;},removeItem:k=>{delete sesion[k];}},
    location,URLSearchParams,rolSel:"PILOTO",registrarVisita(){}};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function finalizarAcceso("),codigo.indexOf("function recuperarClave()")),ctx);
  ctx.finalizarAcceso("ana",{nombre:"Ana"});
  assert.equal(valores.mxp_uid,"ana");assert.equal(valores.mxp_nom,"Ana");
  assert.equal(valores.mxp_sesion_piloto,"ana");
  assert.equal(sesion.mxp_dir_auth_uid,"ana");
  assert.equal(location.href,"director.html");
});

test("el acceso desde Dirección abre el formulario normal de piloto",()=>{
  const codigo=leer("mx-index.js"), elementos={}, valores={mxp_inst_role:"DIRECCION",mxp_dir_ok:"1",mxp_uid:"director"};
  const ctx={_accesoDirPilotoAbierto:false,_presenciaIdx:{},accesoLiberado:false,avisoCaducidadTimer:null,
    localStorage:{getItem:k=>valores[k]||null,setItem:(k,v)=>{valores[k]=v;},removeItem:k=>{delete valores[k];}},
    sessionStorage:{getItem:k=>k==="mxp_dir_auth_uid"?"director":null,removeItem(){}},
    document:{getElementById:id=>elementos[id] ||= {style:{}},querySelector:()=>({style:{}})},
    location:{search:"?directorPiloto=1",hash:""},URLSearchParams,clearTimeout(){},
    aplicarRestriccionesInstalacion(){},activarPwaSiPermitido(){},abrirAuth:rol=>{ctx.rolAbierto=rol;}};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function mostrarAccesoLicenciado("),codigo.indexOf("function bloquearAccesoLicencia()")),ctx);
  ctx.mostrarAccesoLicenciado("",false,"DIRECCION");
  assert.equal(ctx.rolAbierto,"PILOTO");
});

test("la vuelta manual espera la inscripción antes de registrar",async()=>{
  const codigo=leer("mx-director-carrera.js"), vueltas=[];
  let terminar;
  const ctx={dirPilotoOn:false,uid:"ana",ahoraSrv:()=>1000,desbloquearAudioD(){},
    toggleDirPiloto:()=>new Promise(resolve=>{terminar=resolve;}),
    registrarVueltaDir:(...args)=>vueltas.push(args)};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function sumarVueltaManualDir()"),codigo.indexOf("\nfunction ",codigo.indexOf("function sumarVueltaManualDir()")+1)),ctx);
  ctx.sumarVueltaManualDir();assert.equal(vueltas.length,0);
  ctx.dirPilotoOn=true;terminar();await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(vueltas,[["ana",1000,true]]);
});

test("cronometraje heredado de Dirección aplica mínimo y máximo en pasos manuales y automáticos",async()=>{
  const codigo=leer("mx-director-carrera.js"),avisos=[],escrituras=[];
  const sala={estado:"EN_CURSO",tsInicio:1000,minLapSec:5,maxLapSec:10};
  const piloto={nombre:"Ana",tsUltimoPaso:1000,vueltas:2};
  const ctx={
    rootCache:{sala,pilotos:{ana:piloto}},uid:"ana",FB:"/circuito",_lockVtaD:{},
    esPilotoActivo:()=>true,ahoraSrv:()=>6000,alert:mensaje=>avisos.push(mensaje),
    mxMonitor:{
      minimoVuelta:(s,solicitado,manual)=>Math.max(900,(Number(s.minLapSec)>0?Number(s.minLapSec):manual?4000:5000)*1000,solicitado||0),
      maximoVuelta:s=>(s.maxLapSec==null?60:Number(s.maxLapSec))*1000
    },
    fetchCarreraFirebase:async(url,op)=>{escrituras.push(JSON.parse(op.body));return {ok:true};},
    document:{getElementById:()=>({})},pintarDirUI(){},ordenarPilotos:()=>[],fmt:String,fmtVoz:String,
    hablarYAntenas(){},console
  };
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function registrarVueltaDir("),codigo.indexOf("\nfunction registrarParcialSector(")),ctx);
  ctx.registrarVueltaDir("ana",5999,true);
  assert.equal(piloto.vueltas,2);
  ctx.registrarVueltaDir("ana",5999,false,true);
  assert.equal(piloto.vueltas,2);
  assert.equal(escrituras.length,0);
  piloto.tsUltimoPaso=6000;piloto.vueltas=3;escrituras.length=0;
  ctx.registrarVueltaDir("ana",16001,false,true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(piloto.vueltas,3);
  assert.equal(piloto.tsUltimoPaso,16001);
  assert.equal(escrituras[0].invalidacionTs,16000);
  assert.equal(escrituras[0].vueltaInvalidada,false);
});

test("Parar manga cancela Warm-Up, el reloj, el vídeo y el Radar",async()=>{
  const codigo=leer("mx-director-carrera.js"),inicio=codigo.indexOf("function cmdSala(est, limpiar) {"),
    fin=codigo.indexOf("\nfunction lanzarRuletaManual()",inicio),escrituras=[],tiemposCancelados=[],elementos={};
  const ctx={
    rootCache:{sala:{estado:"WARMUP",tsInicio:200000,salidaAt:30000,warmupMonitor:{id:"wu"},
      audioPlan:[{id:"warmup"}],verVivo:true,radarActivo:true,radarLastKmh:22,radarMaxKmh:40,radarLastTxt:"22 km/h"}},
    _monitorResetPendiente:false,_radarArm:{id:"radar"},_radarMaxKmh:40,_radarPrevModo:"",_radarIndependienteDir:{timer:7},_radarInicioDir:100,
    testOn:true,_calibracionFeed:true,dirSessionId:"dir",FB:"/circuito",Date,Math,Promise,Object,Number,
    desbloquearAudioD(){},mxExigirReloj:()=>true,obtenerChecklistManga:()=>({metaLista:true,completo:true,faltantes:[]}),
    ahoraSrv:()=>1000,fetchCarreraFirebase:async(url,op)=>{escrituras.push(JSON.parse(op.body));return {ok:true};},
    mxAvisarSalidaTardia(){},actualizarCronosDir(){},hablarYAntenas(){},clearTimeout:id=>tiemposCancelados.push(id),
    document:{getElementById:id=>elementos[id]||(elementos[id]={style:{},textContent:""})},
    alert:mensaje=>{throw new Error(mensaje);}
  };
  vm.createContext(ctx);vm.runInContext(codigo.slice(inicio,fin),ctx);
  await ctx.cmdSala("ESPERA");
  assert.equal(escrituras.length,1);
  assert.equal(escrituras[0].estado,"ESPERA");
  assert.equal(escrituras[0].tsInicio,0);
  assert.equal(escrituras[0].salidaAt,null);
  assert.equal(escrituras[0].warmupMonitor,null);
  assert.equal(escrituras[0].audioPlan.length,0);
  assert.equal(escrituras[0].verVivo,false);
  assert.equal(escrituras[0].radarActivo,false);
  assert.equal(escrituras[0].radarLastKmh,0);
  assert.equal(ctx.rootCache.sala.warmupMonitor,null);
  assert.equal(ctx.testOn,false);assert.equal(ctx._calibracionFeed,false);
  assert.equal(ctx._radarIndependienteDir.timer,undefined);
  assert.deepEqual(tiemposCancelados,[7]);
});

test("Parar manga conserva el cierre ordenado cuando hay un monitor activo",()=>{
  const codigo=leer("mx-director-carrera.js"),inicio=codigo.indexOf("function cmdSala(est, limpiar) {"),
    fin=codigo.indexOf("\nfunction lanzarRuletaManual()",inicio),llamadas=[];
  const ctx={rootCache:{sala:{estado:"EN_CURSO",monitor:{estado:"ACTIVO"}}},desbloquearAudioD(){},
    _monitorResetPendiente:false,finalizarMonitorDir:forzar=>llamadas.push(forzar)};
  vm.createContext(ctx);vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.cmdSala("ESPERA");
  assert.deepEqual(llamadas,[true]);
});

test("eventos Firebase patch actualizan rutas anidadas y eliminan valores nulos",()=>{
  const codigo=leer("mx-core.js"),ctx={};vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function applySsePatch("),codigo.indexOf("function esPilotoActivo(")),ctx);
  const datos={pilotos:{ana:{nombre:"Ana",enPista:false,tsActivo:0},bea:{nombre:"Bea"}}};
  ctx.applySsePatch(datos,"/",{"pilotos/ana/enPista":true,"pilotos/ana/tsActivo":123},false);
  assert.equal(datos.pilotos.ana.enPista,true);
  assert.equal(datos.pilotos.ana.tsActivo,123);
  ctx.applySsePatch(datos,"/pilotos/ana",{"nombre":null,"tsActivo":456},false);
  assert.equal(datos.pilotos.ana.nombre,undefined);
  assert.equal(datos.pilotos.ana.tsActivo,456);
  assert.equal(datos.pilotos.bea.nombre,"Bea");
});

test("la inscripción informa del fallo y permite reintentar sin señal falsa",async()=>{
  const codigo=leer("mx-piloto.js"), aviso={style:{},firstChild:{textContent:""}}, delta={};
  let falla=true;
  const ctx={_inscripcionPendienteP:false,_pilotoCerrandoP:false,_pilotoInscritoP:false,_soloIndividual:null,
    uid:"ana",miNom:"Ana",FB:"/circuito",rootCache:{pilotos:{}},
    setTimeout,clearTimeout,
    document:{visibilityState:"visible",getElementById:id=>id==="presenciaPiloto"?aviso:delta},
    mxGar:{getDorsal:()=>"7",subirNube(){}},console:{error(){}},
    mxInscribirPiloto:async()=>{if(falla)throw Error("HTTP 503");return {nombre:"Ana",vueltas:0};}};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function inscribirPilotoAuto()"),codigo.indexOf("function rutaSalaAmistosa()")),ctx);
  await ctx.inscribirPilotoAuto();
  assert.equal(ctx._pilotoInscritoP,false);assert.equal(aviso.style.display,"block");
  assert.match(aviso.firstChild.textContent,/Reintentando/);
  falla=false;await ctx.inscribirPilotoAuto();
  assert.equal(ctx._pilotoInscritoP,true);assert.equal(aviso.style.display,"none");
});
test("una inscripción lenta informa mientras espera y un fallo del garaje no invalida el registro",async()=>{
  const codigo=leer("mx-piloto.js"),aviso={style:{},firstChild:{textContent:""}},delta={},setup={};
  let mostrar,terminar;
  const ctx={_inscripcionPendienteP:false,_pilotoCerrandoP:false,_pilotoInscritoP:false,_soloIndividual:null,
    uid:"ana",miNom:"Ana",FB:"/circuito",rootCache:{pilotos:{}},
    setTimeout:fn=>{mostrar=fn;return 1;},clearTimeout(){},
    document:{visibilityState:"visible",getElementById:id=>id==="presenciaPiloto"?aviso:id==="gEstadoSetup"?setup:delta},
    mxGar:{getDorsal:()=>"7",subirNube(){throw Error("reglaje inválido");}},console:{error(){}},
    mxInscribirPiloto:()=>new Promise(resolve=>{terminar=resolve;})};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function inscribirPilotoAuto()"),codigo.indexOf("function rutaSalaAmistosa()")),ctx);
  const pendiente=ctx.inscribirPilotoAuto();mostrar();
  assert.match(aviso.firstChild.textContent,/Conectando con Firebase/);assert.equal(aviso.style.display,"block");
  terminar({nombre:"Ana",vueltas:0});await pendiente;
  assert.equal(ctx._pilotoInscritoP,true);assert.equal(aviso.style.display,"none");
  assert.match(setup.textContent,/Piloto inscrito.*no se pudieron sincronizar/);
});

test("varias capturas conservan firmas previas y un reintento no duplica la captura",async()=>{
  const codigo=leer("mx-director-cam.js"), colores=[{hex:"#f00"}];
  const datos={}, versiones={};let falloBorrado=true, conflicto=true;
  const ctx={FB:"/circuito",FB_WU:"/capturas",rootCache:{garaje:{}},_lastWuSig:"",
    warmupCaps:{a:{antId:"ant_1",colores,ts:10},b:{antId:"ant_1",colores,ts:20}},
    document:{activeElement:null,getElementById:()=>({value:"ana"})},ahoraSrv:()=>1000,
    alert(){},hablarYAntenas(){},console,
    fetch:async(url,op={})=>{
      if(op.method==="DELETE") {if(falloBorrado){falloBorrado=false;return {ok:false,status:503};}return {ok:true};}
      const version=versiones[url]||0;
      if(!op.method)return {ok:true,headers:{get:()=>String(version)},json:async()=>structuredClone(datos[url]||null)};
      if(conflicto){conflicto=false;versiones[url]=version+1;return {status:412};}
      if(op.headers["if-match"]!==String(version))return {status:412};
      datos[url]=JSON.parse(op.body);versiones[url]=version+1;return {ok:true,status:200};
    }};
  vm.createContext(ctx);
  ctx.fetchFirebaseCamDir = ctx.fetch;
  ctx.fetchFirebaseCamDirConReintento = (...args) => ctx.fetchFirebaseCamDir(...args);
  vm.runInContext(codigo.slice(codigo.indexOf("var _capturasSeleccionadasDir"),codigo.indexOf("function pintarAntenasTel()")),ctx);
  ctx.pintarBandejasWarmup=()=>{};
  await assert.rejects(ctx.guardarCapturaPilotoDir("a","ana"),/Firma guardada/);
  assert.ok(ctx.warmupCaps.a);
  await ctx.guardarCapturaPilotoDir("a","ana");
  await ctx.guardarCapturaPilotoDir("b","ana");
  const firmas=datos["/circuito/garaje/ana/firmasWarmup/ant_1.json"];
  assert.deepEqual(firmas.map(f=>f.idCaptura),["a","b"]);
  assert.equal(ctx.warmupCaps.a,undefined);assert.equal(ctx.warmupCaps.b,undefined);
  ctx.warmupCaps.c={antId:"ant_1",colores};
  datos["/circuito/garaje/ana/firmasWarmup/ant_1.json"]=Array.from({length:6},(_,i)=>({idCaptura:String(i),colores}));
  await assert.rejects(ctx.guardarCapturaPilotoDir("c","ana"),/6 capturas/);
  assert.ok(ctx.warmupCaps.c);
});
