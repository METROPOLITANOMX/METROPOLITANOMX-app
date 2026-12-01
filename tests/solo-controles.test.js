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
});
