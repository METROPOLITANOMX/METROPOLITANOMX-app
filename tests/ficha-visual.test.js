"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");

function entorno() {
  const trazos=[], posiciones=[], imagenes=[];
  const cx={createLinearGradient:()=>({addColorStop(){}}),fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},ellipse(){},fill(){},save(){},restore(){},translate(){},transform(){},drawImage(){},fillText:(t,x,y)=>{trazos.push(String(t));posiciones.push({texto:String(t),x,y});},measureText:t=>({width:String(t).length*6})};
  const canvas={getContext:()=>cx,toDataURL:()=>"data:image/png;base64,eA==",toBlob:cb=>cb(new Blob(["x"],{type:"image/png"}))};
  class Imagen { set src(src){imagenes.push(src);this.width=400;this.height=200;this.onload();} }
  const modal={style:{},mxFichaVersion:0,querySelector(q){return this[q];},
    img:{removeAttribute(){}}, ".setup-share-status":{}, ".setup-share-button":{}, ".setup-share-close":{} };
  const ctx={console,Promise,JSON,Number,Array,Object,String,Math,Image:Imagen,Blob,File,
    document:{createElement:()=>canvas,getElementById:()=>modal},
    navigator:{canShare:()=>true,share:d=>{ctx.compartido=d;return Promise.resolve();}},
    mxColorTv:()=>({fondo:"#00e5ff",texto:"#111"}),fmt:ms=>(ms/1000).toFixed(2)+"s",
    mxFotoHangar:m=>(m.fotosRecortadas||[]).find(Boolean)||(m.fotos||[]).find(Boolean)||""};
  vm.createContext(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function esc("),core.indexOf("function mxMinLapValido")),ctx);
  vm.runInContext(leer("mx-ficha.js"),ctx);
  return {ctx,canvas,modal,trazos,posiciones,imagenes};
}

test("genera canvas 1080x1440 con fotos disponibles, diales y datos reales de la ficha", async () => {
  const {ctx,canvas,trazos,imagenes}=entorno();
  const moto={modelo:"Losi",disc:"MX",dorsal:"7",vtas:12,fotos:["data:image/png;base64,YQ==","","data:image/jpeg;base64,Yg=="],colores:[],setup:{ficha:{ganancia:"37",freno:"60",escFreno:"62.5%",notas:"Prueba de tracción"}}};
  const cv=await ctx.mxGenerarFichaCanvas(moto,{nombre:"Ana",mejorMs:12500});
  assert.equal(cv,canvas);assert.equal(cv.width,1080);assert.equal(cv.height,1440);
  assert.deepEqual(imagenes,["logo.png","data:image/png;base64,YQ==","data:image/jpeg;base64,Yg=="]);
  assert.ok(trazos.includes("37%"));assert.ok(trazos.includes("62.5%"));
  assert.ok(trazos.some(t=>t.includes("Prueba de tracción")));
  assert.ok(trazos.some(t=>t.includes("CADENA 12/40v")));
});

test("comparte el archivo solo con el segundo gesto y muestra explícitamente incompatibilidad", async () => {
  const {ctx,modal}=entorno();
  const moto={modelo:"Losi",fotos:[],setup:{}};
  ctx.mxCompartirFichaVisual(moto,{nombre:"Ana"});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ctx.compartido,undefined);
  assert.equal(modal[".setup-share-button"].disabled,false);
  modal[".setup-share-button"].onclick();
  assert.equal(ctx.compartido.files[0].name,"ficha-losi.png");
  assert.equal(ctx.compartido.files[0].type,"image/png");
  ctx.navigator.canShare=()=>false;
  ctx.mxCompartirFichaVisual(moto,{nombre:"Ana"});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(modal[".setup-share-status"].textContent,/no permite compartir imágenes/);
  assert.equal(modal[".setup-share-button"].disabled,true);
});

test("las fotos de Paddock no acceden a fotos privadas adicionales", () => {
  const {ctx}=entorno();
  const fotos=ctx.mxFotosFicha({fotos:["data:image/png;base64,YQ=="]});
  assert.equal(fotos.principal,"data:image/png;base64,YQ==");
  assert.equal(fotos.restantes.length,0);
});

test("adapta las tarjetas a notas largas y rechaza texto que no cabe sin solaparse", async () => {
  const {ctx,posiciones}=entorno();
  const moto={fotos:[],setup:{gyro:"Reglaje anterior",ficha:{notas:"palabra ".repeat(75)}}};
  await ctx.mxGenerarFichaCanvas(moto);
  const notas=posiciones.filter(p=>p.texto.includes("palabra"));
  assert.ok(notas.length>1);
  assert.ok(notas.every(p=>p.y<1375));
  const ficha={notas:"palabra ".repeat(75)};
  for (const grupo of ctx.MX_FICHA_GRUPOS) for (const campo of grupo.campos) {
    if (!campo.opciones && !campo.tipo && campo.key!=="disc") ficha[campo.key]="ajuste ".repeat(18);
  }
  await assert.rejects(ctx.mxGenerarFichaCanvas({fotos:[],setup:{ficha}}),/demasiado texto/);
});
