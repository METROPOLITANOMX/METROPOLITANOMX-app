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
    reiniciarFotogramas(){},pintarOverlaysVisor(){},pintarControlesSoloAntena(){}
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

  const inicio=piloto.indexOf("function actualizarSalidaIndividual");
  const fin=piloto.indexOf("function detenerSalidaIndividual",inicio);
  function transicionar(modo) {
    const texto={textContent:""},valla={style:{display:"none"}},mensajes=[],avisos=[];
    const sesion={fase:"calibrando",calibrada:true,frameVisto:5000,limite:10000,modoSolo:modo,
      iframe:{contentWindow:{postMessage:m=>mensajes.push(m)}}};
    const ctx={_soloIndividual:sesion,performance:{now:()=>5000},document:{visibilityState:"visible",getElementById:id=>id==="estadoIndividual"?texto:valla},
      camaraIndividualLista:()=>true,detenerSalidaIndividual:motivo=>{throw Error(motivo);},location:{origin:"https://test"},
      mxHablar:m=>avisos.push(m),vozP:false};
    vm.createContext(ctx);vm.runInContext(piloto.slice(inicio,fin),ctx);
    ctx.actualizarSalidaIndividual();
    return {sesion,texto,valla,mensajes,avisos};
  }
  const libre=transicionar("LIBRE");
  assert.equal(libre.sesion.fase,"en_curso");assert.equal(libre.valla.style.display,"none");
  assert.equal(libre.mensajes[0].accion,"iniciar");assert.match(libre.texto.textContent,/ESPERANDO EL PRIMER PASO/);
  const carrera=transicionar("CARRERA");
  assert.equal(carrera.sesion.fase,"valla");assert.equal(carrera.valla.style.display,"block");
  assert.equal(carrera.mensajes.length,0);assert.match(carrera.avisos[0],/treinta segundos/);
});
