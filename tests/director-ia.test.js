"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const codigo=fs.readFileSync(path.join(__dirname,"..","mx-director-carrera.js"),"utf8");

function entorno(fetch,navigator) {
  const elementos={
    btnGenerarActaIA:{disabled:false,textContent:"✨ Generar Acta / Crónica IA"},
    btnCopiarActaIA:{style:{display:"none"}},
    estadoActaIA:{textContent:""},
    textoActaIA:{textContent:""}
  };
  const ctx={FB_ROOT:"https://firebase.test/mx_pro",FB:"https://firebase.test/mx_pro/circuitos/test",
    circNom:"Pista Norte",ahoraSrv:()=>1000,fmt:ms=>"00:"+String(ms),mxCategoriaParticipante:p=>p.disc||"SIN_CLASIFICAR",
    rootCache:{sala:{bandera:"AMARILLA",monitor:{id:"m1",estado:"FINALIZADO",modo:"NORMAL",fin:900,
      participantes:{a:{nombre:"Ana",dorsal:"7",vueltas:5,vueltasClasificacion:5,mejorMs:20000,tiempos:[{ms:20000}]},
        b:{nombre:"Luis",dorsal:"9",vueltas:4,vueltasClasificacion:4,mejorMs:22000,tiempos:[{ms:22000}]}}}},
      pilotos:{},eventos:{e1:{tipo:"BANDERA",bandera:"AMARILLA",ts:700}}},
    mxMonitor:{lista:()=>[{id:"a",nombre:"Ana",dorsal:"7",vueltas:5,vueltasClasificacion:5,mejorMs:20000,tiempos:[{ms:20000}]},
      {id:"b",nombre:"Luis",dorsal:"9",vueltas:4,vueltasClasificacion:4,mejorMs:22000,tiempos:[{ms:22000}]}]},
    diferenciaMonitor:(p,ref)=>p.id===ref.id?"Líder":"a 1 vuelta",
    document:{getElementById:id=>elementos[id]||null,body:{appendChild(){},removeChild(){}},
      createElement:()=>({style:{},setAttribute(){},select(){}}),execCommand:()=>true},
    navigator:navigator||{onLine:true},fetch,console,Date,JSON,Number,Math,Object,Array,String,Promise,
    encodeURIComponent,setTimeout,clearTimeout,AbortController};
  ctx.mxAuthAnonimo={fetch:(url,opt)=>ctx.fetch(url,opt)};
  vm.createContext(ctx);vm.runInContext(codigo,ctx);
  return {ctx,elementos};
}

test("Dirección genera bajo demanda una crónica IA con clasificación, gaps, vueltas rápidas y banderas",async()=>{
  const llamadas=[];
  const e=entorno(async(url,opt)=>{
    llamadas.push({url,opt});
    if(url.includes("geminiApiKey.json"))return {ok:true,json:async()=>"clave-acta"};
    return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:"**Manga emocionante. Ana gana.**"}]}}]})};
  });
  assert.equal(llamadas.length,0);
  const datos=e.ctx.datosActaMangaDir();
  assert.deepEqual(Array.from(datos.clasificacion,x=>x.nombre),["Ana","Luis"]);
  assert.ok(datos.vueltasRapidas.some(x=>x.piloto==="Ana"));
  assert.ok(datos.banderas.some(x=>x.color==="AMARILLA"));
  await e.ctx.generarActaIA();
  assert.equal(llamadas.length,2);
  assert.match(llamadas[1].opt.body,/vueltasRapidas/);
  assert.match(llamadas[1].opt.body,/diferencias/);
  assert.equal(e.elementos.textoActaIA.textContent,"Manga emocionante. Ana gana.");
  assert.equal(e.elementos.btnCopiarActaIA.style.display,"block");
});

test("Dirección crea un acta local sin red y no consulta Gemini hasta pulsar el botón",()=>{
  let llamadas=0;
  const e=entorno(()=>{llamadas++;throw new Error("No debe llamar a la red");},{onLine:false});
  assert.equal(llamadas,0);
  e.ctx.generarActaIA();
  assert.equal(llamadas,0);
  assert.match(e.elementos.textoActaIA.textContent,/CLASIFICACIÓN FINAL/);
  assert.match(e.elementos.textoActaIA.textContent,/Ana/);
  assert.match(e.elementos.estadoActaIA.textContent,/Sin conexión/);
});
