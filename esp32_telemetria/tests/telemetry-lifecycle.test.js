"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

function cargarTrazado() {
  const elementos={};
  const eventos={};
  let siguienteTimer=0;
  const timers=new Set();
  const contextoCanvas={fillStyle:"",font:"",fillRect(){},fillText(){}};
  function elemento(id) {
    if(!elementos[id])elementos[id]={
      id,textContent:"",hidden:false,disabled:false,width:400,height:240,
      addEventListener(){},
      getContext(){return contextoCanvas;}
    };
    return elementos[id];
  }
  const ctx={
    circId:"circuito",
    FB:"https://firebase.test/circuito",
    document:{visibilityState:"hidden",getElementById:elemento},
    window:{addEventListener(nombre,fn){eventos[nombre]=fn;}},
    localStorage:{getItem(){return null;},setItem(){},removeItem(){}},
    console:{error(){}},
    Date,Math,Number,Array,String,Object,JSON,
    setInterval(){const id=++siguienteTimer;timers.add(id);return id;},
    clearInterval(id){timers.delete(id);}
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-telemetria-trazado.js"),"utf8"),ctx);
  return {ctx,elemento,eventos,timers};
}

test("GPS circuit learning ignores hidden-page samples",()=>{
  const {ctx,elemento}=cargarTrazado();
  ctx.mxTrazadoGps.muestra({lat:19.4,lon:-99.1},1000);
  ctx.mxTrazadoGps.alternar();
  assert.match(elemento("bleTrazadoEstado").textContent,/posición GPS reciente/);
});

test("GPS stale-signal monitor stops on pagehide and resumes after BFCache restore",()=>{
  const {eventos,timers}=cargarTrazado();
  assert.equal(timers.size,1);
  eventos.pagehide();
  assert.equal(timers.size,0);
  eventos.pageshow({persisted:true});
  assert.equal(timers.size,1);
});
