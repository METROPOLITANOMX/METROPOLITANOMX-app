"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");

function entorno() {
  const trazos=[], posiciones=[], imagenes=[];
  const cx={createLinearGradient:()=>({addColorStop(){}}),fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},setLineDash(){},arc(){},ellipse(){},fill(){},save(){},restore(){},translate(){},transform(){},drawImage(){},fillText:(t,x,y)=>{trazos.push(String(t));posiciones.push({texto:String(t),x,y,font:cx.font});},measureText:t=>({width:String(t).length*14})};
  const canvas={getContext:()=>cx,toDataURL:()=>"data:image/png;base64,eA==",toBlob:cb=>cb(new Blob(["x"],{type:"image/png"}))};
  class Imagen { set src(src){imagenes.push(src);this.width=400;this.height=200;this.onload();} }
  const modal={style:{},mxFichaVersion:0,querySelector(q){return this[q];},
    img:{removeAttribute(){}}, ".setup-share-status":{}, ".setup-share-button":{}, ".setup-share-close":{} };
  const ctx={console,Promise,JSON,Number,Array,Object,String,Math,Image:Imagen,Blob,File,
    document:{createElement:()=>canvas,getElementById:()=>modal},
    navigator:{userAgent:"Android",canShare:()=>true,share:d=>{ctx.compartido=d;return Promise.resolve();}},
    mxColorTv:()=>({fondo:"#00e5ff",texto:"#111"}),fmt:ms=>(ms/1000).toFixed(2)+"s",
    mxFotoHangar:m=>(m.fotosRecortadas||[]).find(Boolean)||(m.fotos||[]).find(Boolean)||""};
  vm.createContext(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function esc("),core.indexOf("function mxMinLapValido")),ctx);
  vm.runInContext(leer("mx-ficha.js"),ctx);
  return {ctx,canvas,modal,trazos,posiciones,imagenes};
}

test("genera ficha vertical con fotos, diales, texto grande y altura dinámica", async () => {
  const {ctx,canvas,trazos,imagenes}=entorno();
  const moto={modelo:"Losi",disc:"MX",dorsal:"7",vtas:12,fotos:["data:image/png;base64,YQ==","","data:image/jpeg;base64,Yg=="],colores:[],setup:{ficha:{ganancia:"37",freno:"60",escFreno:"62.5%",notas:"Prueba de tracción"}}};
  const cv=await ctx.mxGenerarFichaCanvas(moto,{nombre:"Ana",mejorMs:12500});
  assert.equal(cv,canvas);assert.equal(cv.width,1080);assert.ok(cv.height>2000);
  assert.deepEqual(imagenes,["logo.png","data:image/png;base64,YQ==","data:image/jpeg;base64,Yg=="]);
  assert.ok(trazos.includes("37%"));assert.ok(trazos.includes("62.5%"));
  assert.ok(trazos.some(t=>t.includes("Prueba de tracción")));
  assert.ok(trazos.some(t=>t.includes("CADENA 12/40v")));
});
test("la infografía muestra el desgaste solo cuando está especificado",async()=>{
  const {ctx,trazos}=entorno();
  await ctx.mxGenerarFichaCanvas({disc:"MX",setup:{ficha:{estadoNeumaticoDel:"🟡 Medio uso",estadoNeumaticoTras:"Sin especificar"}}},{});
  assert.ok(trazos.some(t=>t.includes("Estado neumático delantero: 🟡 Medio uso")));
  assert.ok(!trazos.some(t=>t.includes("Estado neumático trasero")));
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

test("en escritorio ofrece descargar la imagen si no puede compartir archivos", async () => {
  const {ctx,modal}=entorno();
  ctx.navigator.userAgent="Desktop";ctx.navigator.canShare=()=>false;
  let descargada;ctx.URL={createObjectURL:()=>"blob:poster",revokeObjectURL(){}};ctx.setTimeout=fn=>fn();
  const crear=ctx.document.createElement;
  ctx.document.createElement=tag=>tag==="a" ? {click(){descargada=this.download;}} : crear(tag);
  ctx.mxCompartirFichaVisual({modelo:"Losi",fotos:[],setup:{}},{nombre:"Ana"});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(modal[".setup-share-button"].disabled,false);
  modal[".setup-share-button"].onclick();assert.equal(descargada,"ficha-losi.png");
});

test("las fotos de Paddock no acceden a fotos privadas adicionales", () => {
  const {ctx}=entorno();
  const fotos=ctx.mxFotosFicha({fotos:["data:image/png;base64,YQ=="]});
  assert.equal(fotos.principal,"data:image/png;base64,YQ==");
  assert.equal(fotos.restantes.length,0);
});

test("amplía la ficha para notas largas sin reducir la tipografía", async () => {
  const {ctx,posiciones}=entorno();
  const moto={fotos:[],setup:{gyro:"Reglaje anterior",ficha:{notas:"palabra ".repeat(75)}}};
  await ctx.mxGenerarFichaCanvas(moto);
  const notas=posiciones.filter(p=>p.texto.includes("palabra"));
  assert.ok(notas.length>1);
  assert.ok(notas.every(p=>p.y<ctx.document.createElement().height && parseInt(p.font.match(/\d+/)[0],10)>=26));
  const ficha={notas:"palabra ".repeat(75)};
  for (const grupo of ctx.MX_FICHA_GRUPOS) for (const campo of grupo.campos) {
    if (!campo.opciones && !campo.tipo && campo.key!=="disc") ficha[campo.key]="ajuste ".repeat(18);
  }
  const altoCorto=ctx.document.createElement().height;
  await ctx.mxGenerarFichaCanvas({fotos:[],setup:{ficha}});
  assert.ok(ctx.document.createElement().height>altoCorto);
});

test("infografía de tanda calcula estadísticas válidas y crece con las vueltas", async () => {
  const {ctx,canvas,trazos,posiciones}=entorno();
  const valores=[10000,11000,{ms:9999,manual:true},{ms:8000,invalidada:true},12000];
  const stats=ctx.mxEstadisticasTanda(valores);
  assert.equal(stats.vueltas.length,3);assert.equal(stats.mejor,10000);assert.equal(stats.media,11000);
  assert.equal(stats.total,33000);assert.equal(stats.top,11000);assert.ok(stats.regularidad<100);
  await ctx.mxGenerarTandaCanvas({vueltas:valores,moto:{fotos:[]},nombre:"Ana"});
  const alto=canvas.height;assert.equal(canvas.width,1080);
  assert.ok(trazos.includes("⚡ BEST"));assert.ok(trazos.includes("00:33.000"));
  assert.ok(posiciones.every(p=>p.y<canvas.height && parseInt(p.font.match(/\d+/)[0],10)>=26));
  await ctx.mxGenerarTandaCanvas({vueltas:Array(40).fill(10000),moto:{fotos:[]}});
  assert.ok(canvas.height>alto+1800);
  assert.throws(()=>ctx.mxEstadisticasTanda([{ms:20000,invalidada:true}]),/No hay vueltas válidas/);
});

test("infografía de tanda incluye franja, fatiga, evolución y leyenda térmica", async () => {
  const {ctx,trazos}=entorno();
  await ctx.mxGenerarTandaCanvas({
    vueltas:[10000,10100,10200,11000],moto:{fotos:[]},fecha:"30/11/2026",
    hora_inicio:{hhmm:"10:15",timestamp:1000},hora_fin:{hhmm:"10:28",timestamp:781000},
    tandaId:"t2",evolucionDia:[
      {id:"t1",label:"09:00",mejor:11000,media:11500,regularidad:90},
      {id:"t2",label:"10:15",mejor:10000,media:10325,regularidad:95}
    ]
  });
  for(const texto of ["FRANJA HORARIA","10:15 → 10:28 · 13 min","ÍNDICE DE FATIGA","Ligera caída","EVOLUCIÓN DEL DÍA","RÉCORD","ÓPTIMO <0.30s","MEDIO 0.30–0.80s","FALLO >0.80s"])assert.ok(trazos.some(t=>t.includes(texto)),texto);
  assert.ok(trazos.some(t=>t.includes("Mejoraste")));
  assert.ok(trazos.some(t=>t.includes("INFORME DEL INGENIERO DE PISTA")));
  assert.ok(trazos.some(t=>t.includes("Setup de esta tanda no registrado")));
});
