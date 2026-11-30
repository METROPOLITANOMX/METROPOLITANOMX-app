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
  const ctx={ahoraSrv:()=>1000, fetch:async (url,op={})=>{
    if(!op.method) return {ok:true,headers:{get:()=>String(version)},json:async()=>piloto};
    if(conflicto) { conflicto=false;piloto={nombre:"Ana",vueltas:3,mejorMs:8500,tiempos:[8500]};version++;return {status:412}; }
    assert.equal(op.headers["if-match"],String(version));
    piloto=JSON.parse(op.body);version++;
    return {ok:true,status:200};
  }};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function mxInscribirPiloto("),codigo.indexOf("function mxFetchConTimeout(")),ctx);
  await ctx.mxInscribirPiloto("/circuito","ana"," Ana ","");
  assert.equal(piloto.nombre,"Ana");
  assert.equal(piloto.dorsal,"1");
  assert.equal(piloto.vueltas,3);
  assert.deepEqual(piloto.tiempos,[8500]);
  assert.equal(piloto.enPista,true);
  await assert.rejects(ctx.mxInscribirPiloto("/circuito","ana/otra","Ana","7"),/cuenta de piloto válidos/);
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
  const ctx={document:{getElementById:elemento},localStorage:{getItem:()=>"Ana"},uid:"ana",miNom:"Ana",FB:"/circuito",
    dirPilotoOn:false,_tabDir:"control",_lastPilSig:"",rootCache:{pilotos:{}},
    mxGar:{_s:{idx:0},getDorsal:()=>"7",actualizarRango(){},subirNube(){},cerrarCamaras(){},pintarGaraje(){},pintarTiempos(){},recargarLocal(){}},
    mxInscribirPiloto:async (base,id,nombre,dorsal)=>{escrituras.push({base,id,nombre,dorsal});return {nombre,dorsal,vueltas:2};},
    fetch:async (url,op)=>{escrituras.push({url,op});return {ok:true};},pintarDirUI(){},alert(){},console};
  vm.createContext(ctx);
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
});
