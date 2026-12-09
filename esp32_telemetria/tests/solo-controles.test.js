"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const leer=nombre=>fs.readFileSync(path.join(__dirname,"..",nombre),"utf8");

test("Solo conserva el disparo por movimiento y permite orientar la línea",()=>{
  const codigo=leer("mx-antena.js"),ctx={
    _esSoloPilotoAnt:true,_amistosaUidAnt:"ana",_soloColoresGarageAnt:[],_soloColorIndiceAnt:0,_soloControlesAnt:null,
    cfg:{modoDet:"TODO",orientacion:"V",garajes:{},nColores:1,prioridadColor:"WARMUP"},
    _trigPendTs:100,framesHit:3,_prevColorContact:true,ultMsPorPiloto:{ana:1},
    _soloEscenaRef:{},_soloQuietDesde:1,_soloQuietFrames:2,calibradaOk:true,est:"LIBRE",
    reiniciarFotogramas(){},pintarOverlaysVisor(){},pintarControlesSoloAntena(){},liberarCruceAnt(){}
  };
  vm.createContext(ctx);
  const inicio=codigo.indexOf("function limpiarEstadoDeteccionSoloAntena");
  const fin=codigo.indexOf("function pintarControlesSoloAntena",inicio);
  vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.cargarColoresSoloAntena([{hex:"#ff0000",nom:"Rojo"},{hex:"#0000ff",nom:"Azul"}]);
  assert.equal(ctx.configurarFiltroSoloAntena("GAR",1),true);
  assert.equal(ctx.cfg.modoDet,"GAR");
  assert.equal(ctx.cfg.garajes.ana.colores[0].hex,"#0000ff");
  assert.equal(ctx.cfg.nColores,1);
  assert.equal(ctx.aplicarOrientacionSoloAntena("H"),"H");
  assert.equal(ctx.cfg.orientacion,"H");
  assert.equal(ctx.configurarFiltroSoloAntena("TODO"),true);
  assert.equal(ctx.cfg.modoDet,"TODO");
  assert.equal(ctx._trigPendTs,0);
});

test("Solo no activa filtro por color si el Garaje no tiene una firma válida",()=>{
  const codigo=leer("mx-antena.js"),ctx={
    _esSoloPilotoAnt:true,_amistosaUidAnt:"ana",_soloColoresGarageAnt:[],_soloColorIndiceAnt:0,_soloControlesAnt:null,
    cfg:{modoDet:"TODO",orientacion:"V",garajes:{},nColores:1,prioridadColor:"WARMUP"},
    _trigPendTs:0,framesHit:0,_prevColorContact:false,ultMsPorPiloto:{},
    _soloEscenaRef:null,_soloQuietDesde:0,_soloQuietFrames:0,calibradaOk:true,est:"LIBRE",
    reiniciarFotogramas(){},pintarOverlaysVisor(){},pintarControlesSoloAntena(){}
  };
  vm.createContext(ctx);
  const inicio=codigo.indexOf("function limpiarEstadoDeteccionSoloAntena");
  const fin=codigo.indexOf("function pintarControlesSoloAntena",inicio);
  vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.cargarColoresSoloAntena([]);
  assert.equal(ctx.configurarFiltroSoloAntena("GAR",0),false);
  assert.equal(ctx.cfg.modoDet,"TODO");
  ctx.cargarColoresSoloAntena([{}]);
  assert.equal(ctx._soloColoresGarageAnt.length,0);
});

test("Solo muestra nombres legibles y muestras exactas para colores RGB y hex",()=>{
  const codigo=leer("mx-antena.js"),ctx={Number,String,Math,parseInt};
  vm.createContext(ctx);
  const inicio=codigo.indexOf("function datosColorSoloAntena");
  const fin=codigo.indexOf("function pintarControlesSoloAntena",inicio);
  vm.runInContext(codigo.slice(inicio,fin),ctx);
  const rojo=ctx.datosColorSoloAntena({nombre:"Color 1",hex:"rgb(235,25,25)"},0);
  assert.equal(rojo.nombre,"Rojo");assert.equal(rojo.css,"rgb(235,25,25)");assert.equal(rojo.valido,true);
  assert.equal(ctx.datosColorSoloAntena({hex:"#ffe600"},1).nombre,"Amarillo");
  assert.equal(ctx.datosColorSoloAntena({hex:"#1478e8"},2).nombre,"Azul");
  assert.equal(ctx.datosColorSoloAntena({hex:"#000000"},3).nombre,"Negro");
  assert.equal(ctx.datosColorSoloAntena({hex:"#ffffff"},4).nombre,"Blanco");
  assert.equal(ctx.datosColorSoloAntena({},5).valido,false);
});

test("Modo Solo distingue Entrenamiento Libre sin valla de Carrera",()=>{
  const piloto=leer("mx-piloto.js"),modoCtx={document:{getElementById:()=>({value:"LIBRE"})}};
  vm.createContext(modoCtx);
  const inicioModo=piloto.indexOf("function modoSalidaIndividualP");
  const finModo=piloto.indexOf("function prepararSalidaIndividual",inicioModo);
  vm.runInContext(piloto.slice(inicioModo,finModo),modoCtx);
  assert.equal(modoCtx.modoSalidaIndividualP(),"LIBRE");
  modoCtx.document.getElementById=()=>({value:"CARRERA"});
  assert.equal(modoCtx.modoSalidaIndividualP(),"CARRERA");

  const inicio=piloto.indexOf("function camaraIndividualLista");
  const fin=piloto.indexOf("function detenerSalidaIndividual",inicio);
  function entorno(modo) {
    let ahora=1000;
    const texto={textContent:""},valla={style:{display:"none"}},barra={classList:{add(){}}},boton={style:{display:"none"}},mensajes=[],avisos=[],respuestas=[];
    const sesion={fase:"preparando",inicioEspera:1000,camOk:true,calibrada:false,frameVisto:1000,limite:31000,modoSolo:modo,pasoRecibido:0,
      iframe:{contentWindow:{postMessage:m=>mensajes.push(m)}}};
    const elementos={estadoIndividual:texto,vallaIndividual:valla,barraVallaIndividual:barra,btnSalidaIndividual:boton};
    const ctx={_soloIndividual:sesion,_lipoP:{ms:0},_salidaVozLipoPendienteP:false,_salidaVozLipoTimerP:null,window:{},performance:{now:()=>ahora},document:{visibilityState:"visible",getElementById:id=>elementos[id]},
      detenerSalidaIndividual:motivo=>{throw Error(motivo);},location:{origin:"https://test"},
      mxHablar:m=>avisos.push(m),vozP:false,radioContextoP:()=>({solo:true}),ahoraSrv:()=>1000000+ahora,
      registrarUsoMantenimientoP(){},guardarResultadoIndividual(){},sincronizarHistorialIndividual(){},sincronizarCiclosPiloto(){},avisarPasoMetaP(){},pintarVueltasSoloP(){},actualizarLipoP(){},pedirConfirmacionLipoSalidaP:()=>false,mxBeep(){},
      radioResponderP:m=>respuestas.push(m),mxIngeniero:{cancelarCharla(){}}};
    vm.createContext(ctx);vm.runInContext(piloto.slice(inicio,fin),ctx);
    vm.runInContext(leer("mx-radio.js"),ctx);
    const radio=leer("mx-radio-piloto.js");
    vm.runInContext(radio.slice(radio.indexOf("function pedirConfirmacionSalidaLipoVozP"),radio.indexOf("function distanciaRadioP")),ctx);
    vm.runInContext(radio.slice(radio.indexOf("function radioComandoP"),radio.indexOf("function radioRecibirP")),ctx);
    return {sesion,texto,valla,boton,mensajes,avisos,respuestas,ctx,
      tick(t){ahora=t;sesion.frameVisto=t;ctx.actualizarSalidaIndividual();}};
  }
  function calibrar(e){
    e.tick(31000);
    assert.equal(e.sesion.fase,"calibrando");
    assert.equal(e.mensajes[0].accion,"calibrar");
    e.sesion.calibrada=true;e.tick(32500);
  }
  const libre=entorno("LIBRE");calibrar(libre);
  assert.equal(libre.sesion.fase,"en_curso");assert.equal(libre.valla.style.display,"none");
  assert.equal(libre.mensajes[1].accion,"iniciar");assert.match(libre.texto.textContent,/ESPERANDO EL PRIMER PASO/);
  libre.ctx.radioComandoP(libre.ctx.mxRadio.analizar("Jarvis salida","Jarvis"));
  assert.match(libre.respuestas[0],/esperando el primer paso/);assert.equal(libre.mensajes.length,2);
  let alMensaje;
  libre.ctx.window={addEventListener:(tipo,fn)=>{if(tipo==="message")alMensaje=fn;}};
  const inicioMensaje=piloto.indexOf('window.addEventListener("message"');
  vm.runInContext(piloto.slice(inicioMensaje,piloto.indexOf('document.addEventListener("visibilitychange"',inicioMensaje)),libre.ctx);
  alMensaje({origin:"https://test",source:libre.sesion.iframe.contentWindow,data:{tipo:"mx-solo-antena",paso:1}});
  assert.equal(libre.sesion.ultimoPaso,32500);assert.equal(libre.sesion.inicio,32500);
  const carrera=entorno("CARRERA");calibrar(carrera);
  assert.equal(carrera.sesion.fase,"esperando_salida");assert.equal(carrera.valla.style.display,"none");
  assert.equal(carrera.boton.style.display,"block");assert.equal(carrera.mensajes.length,1);
  carrera.tick(100000);assert.equal(carrera.sesion.fase,"esperando_salida");
  assert.match(carrera.texto.textContent,/Cámara lista · Esperando salida/);
  carrera.ctx.radioComandoP(carrera.ctx.mxRadio.analizar("Jarvis dar salida","Jarvis"));
  assert.equal(carrera.sesion.fase,"valla");assert.equal(carrera.valla.style.display,"block");
  assert.equal(carrera.sesion.cuenta,130000);assert.match(carrera.respuestas[0],/treinta segundos/);
  carrera.ctx.radioComandoP(carrera.ctx.mxRadio.analizar("Jarvis salida","Jarvis"));
  assert.match(carrera.respuestas[1],/ya está en marcha/);assert.equal(carrera.sesion.cuenta,130000);
  carrera.tick(carrera.sesion.limite);
  assert.equal(carrera.sesion.fase,"en_curso");assert.equal(carrera.mensajes[1].accion,"iniciar");
  const manual=entorno("CARRERA");calibrar(manual);manual.ctx.iniciarSalidaIndividualManual();
  assert.equal(manual.sesion.fase,"valla");assert.equal(manual.boton.style.display,"none");
  const prematuro=entorno("CARRERA");
  prematuro.ctx.radioComandoP(prematuro.ctx.mxRadio.analizar("Jarvis iniciar tanda","Jarvis"));
  assert.match(prematuro.respuestas[0],/Espera.*calibración/);assert.equal(prematuro.sesion.fase,"preparando");
  const noLista=entorno("CARRERA");calibrar(noLista);noLista.sesion.camOk=false;
  assert.match(noLista.ctx.iniciarSalidaIndividual(),/cámara no está lista/);
  assert.equal(noLista.sesion.fase,"esperando_salida");
});
