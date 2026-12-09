"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

function cargarVivo(fetch) {
  const elementos={};
  function elemento(id) {
    if(!elementos[id])elementos[id]={
      id,textContent:"",innerHTML:"",value:"",style:{},classList:{add(){},remove(){}},
      offsetWidth:0
    };
    return elementos[id];
  }
  const ctx={
    FB_ROOT:"https://firebase.test/mx_pro",
    navigator:{language:"es"},
    localStorage:{getItem(){return null;}},
    document:{
      title:"",
      documentElement:{lang:"es"},
      visibilityState:"hidden",
      getElementById:elemento,
      addEventListener(){}
    },
    window:{addEventListener(){}},
    console:{error(){},warn(){}},
    mxPresencia:{crear(){},hayPilotos(){return false;}},
    mxTelemetriaPublica:{iniciar(){}},
    mxFirebaseCache:{leer(){return Promise.resolve({});}},
    ahoraSrv(){return 10000;},
    fetch:fetch,
    setInterval(){return 1;},
    clearInterval(){},
    Promise,
    Date,
    Math
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-vivo.js"),"utf8"),ctx);
  return {ctx,elemento};
}

test("En Vivo only confirms a prediction vote after Firebase accepts it",async()=>{
  let respuesta={ok:false,status:401}, llamadas=0;
  const {ctx,elemento}=cargarVivo(()=>{llamadas++;return Promise.resolve(respuesta);});
  await ctx.votarFavorito("piloto-1","Piloto 1");
  assert.equal(llamadas,1);
  assert.equal(ctx.votoHecho,false);
  assert.match(elemento("txtPorraOk").textContent,/No se pudo enviar/);

  respuesta={ok:true,status:200};
  await ctx.votarFavorito("piloto-1","Piloto 1");
  assert.equal(ctx.votoHecho,true);
  assert.match(elemento("txtPorraOk").textContent,/Has votado por Piloto 1/);
});

test("MVP vote prevents duplicate requests while pending and reports Firebase errors",async()=>{
  let completar, llamadas=0;
  const {ctx,elemento}=cargarVivo(()=>{llamadas++;return new Promise(resolve=>{completar=resolve;});});
  const primero=ctx.votarMvp("piloto-1","Piloto 1");
  const segundo=ctx.votarMvp("piloto-2","Piloto 2");
  assert.equal(llamadas,1);
  completar({ok:false,status:403});
  await Promise.all([primero,segundo]);
  assert.equal(ctx.votoMvpHecho,false);
  assert.match(elemento("txtMvpOk").textContent,/No se pudo enviar/);
});

test("cheer messages surface failed writes instead of silently disappearing",async()=>{
  const {ctx,elemento}=cargarVivo(()=>Promise.resolve({ok:false,status:401}));
  await ctx.enviarBloqueAnimo("¡Vamos!");
  assert.match(elemento("muroReac").textContent,/No se pudo enviar/);
});

test("failed ovations are reported and remain retryable",async()=>{
  let llamadas=0;
  const {ctx,elemento}=cargarVivo(()=>{llamadas++;return Promise.resolve({ok:false,status:403});});
  for(let i=0;i<9;i++)ctx.darOvacionGrada();
  await ctx.darOvacionGrada();
  assert.equal(llamadas,1);
  assert.match(elemento("btnOvacion").textContent,/No se pudo enviar/);
  await ctx.darOvacionGrada();
  assert.equal(llamadas,2);
});
