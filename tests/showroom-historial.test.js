"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");

test("el recorte automático y la varita conservan la foto original y guardan transparencia local", () => {
  const width=480, height=320, raw=new Uint8ClampedArray(width*height*4);
  for (let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const k=(y*width+x)*4, rojo=x>=100&&x<380&&y>=60&&y<260, hueco=x>=200&&x<240&&y>=120&&y<160;
    raw[k]=rojo ? (hueco?0:220) : 240; raw[k+1]=rojo ? (hueco?220:0) : 240; raw[k+2]=rojo?0:240; raw[k+3]=255;
  }
  let visible, guardado;
  const ctx2d = {clearRect(){},drawImage(){},getImageData:()=>({data:raw}),createImageData:()=>({data:new Uint8ClampedArray(raw.length)}),putImageData:img=>{visible=img.data;}};
  const canvas = {width,height,getContext:()=>ctx2d,getBoundingClientRect:()=>({left:0,top:0,width,height}),toDataURL:tipo=>{assert.equal(tipo,"image/png");return "data:image/png;base64,cmVjb3J0ZQ==";}};
  const elementos = {canvasRecorteFoto:canvas,modalRecorteFoto:{style:{}},estadoRecorteFoto:{},toleranciaFoto:{value:"24"},escenaGaraje:{},gridFotosGar:{}};
  class Imagen { set src(valor){ this._src=valor; this.onload(); } }
  const context = {
    console, Uint8Array, Uint8ClampedArray, Int32Array, Image:Imagen,
    document:{getElementById:id=>elementos[id]},
    localStorage:{setItem:(k,v)=>{guardado=JSON.parse(v);}}, alert:msg=>{throw Error(msg);},
    mxHangarHtml:()=>"", mxFotoHangar:()=>"", vibrar(){}, esc:String
  };
  vm.createContext(context); vm.runInContext(leer("mx-garaje.js"),context);
  const m={fotos:["data:image/jpeg;base64,b3JpZ2luYWw="],colores:[]};
  context.mxGar._s.motos=[m]; context.mxGar._s.cfg={uid:"ana"};
  context.mxGar.abrirEditorFoto(0);
  assert.equal(visible[3],0);
  assert.equal(visible[(80*width+120)*4+3],255);
  context.mxGar.varitaFoto({preventDefault(){},clientX:210,clientY:130});
  assert.equal(visible[(130*width+210)*4+3],0);
  context.mxGar.deshacerRecorteFoto();
  assert.equal(visible[(130*width+210)*4+3],255);
  context.mxGar.varitaFoto({preventDefault(){},clientX:210,clientY:130});
  context.mxGar.guardarRecorteFoto();
  assert.equal(m.fotos[0],"data:image/jpeg;base64,b3JpZ2luYWw=");
  assert.equal(m.fotosRecortadas[0],"data:image/png;base64,cmVjb3J0ZQ==");
  assert.equal(guardado[0].fotoShowroomSlot,0);
  assert.equal(elementos.modalRecorteFoto.style.display,"none");
});

test("el showroom prioriza el último recorte sin modificar fotos originales", () => {
  const core=leer("mx-core.js"), ctx={Number}; vm.createContext(ctx);
  vm.runInContext(core.slice(core.indexOf("function mxFotoHangar"),core.indexOf("function mxHangarHtml")),ctx);
  const moto={fotos:["original-1","original-2"],fotosRecortadas:["recorte-1","recorte-2"],fotoShowroomSlot:1};
  assert.equal(ctx.mxFotoHangar(moto),"recorte-2");
  moto.fotos[1]=""; assert.equal(ctx.mxFotoHangar(moto),"recorte-1");
  moto.fotosRecortadas=[]; assert.equal(ctx.mxFotoHangar(moto),"original-1");
});

test("la varita de firma se inicializa y registra el gesto de captura", () => {
  let handler;
  const cv={addEventListener:(name,fn)=>{if(name==="pointerdown")handler=fn;}};
  const ctx={mxGar:{_s:{}},document:{getElementById:()=>cv}};
  vm.createContext(ctx); vm.runInContext(leer("mx-garaje-color.js"),ctx);
  ctx.mxGar._initColor();
  assert.equal(ctx.mxGar._s.CW,240); assert.equal(ctx.mxGar._s.CH,160); assert.equal(typeof handler,"function");
});

test("el historial muestra las vueltas antiguas sin inventar distancia y calcula las nuevas por tanda", () => {
  const codigo=leer("mx-tiempos.js"), ctx={Number,Array,Math,Date,esc:String,fmt:n=>(n/1000).toFixed(2)+" s"};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("  function agruparVueltasDia"),codigo.indexOf("  Object.assign(mxGar,")),ctx);
  const dia={fecha:"30/11/2026",vtas:[12000,10000,11000,20000],tandas:[
    {desde:1,hasta:3,circuito:"Circuito A",metros:200}, {desde:3,hasta:4,circuito:"Circuito B",metros:100}
  ]};
  const html=ctx.renderHistorialDia(dia,0);
  assert.match(html,/tanda no registrada/); assert.match(html,/distancia del circuito no registrada/);
  assert.match(html,/Circuito A/); assert.match(html,/MEJOR/); assert.match(html,/\+1\.00 s/);
  assert.match(html,/72\.0 km\/h/); assert.match(html,/65\.5 km\/h/); assert.match(html,/18\.0 km\/h/);
});

test("las nuevas vueltas mantienen el formato anterior y guardan el rango y distancia de su tanda", () => {
  const hoy=new Date().toLocaleDateString("es-ES"), hist=[{fecha:hoy,vtas:[12000]}];
  const root={sala:{monitor:{id:"a",inicio:1000,modo:"NORMAL"}},pilotos:{ana:{vueltas:1}}};
  const ctx={console,Date,Number,Array,Math,Promise,JSON,FB_ROOT:"/firebase",ahoraSrv:()=>1000,
    mxGar:{_setupTxt:()=>"",_s:{hist,motos:[{vtas:0}],idx:0,cfg:{uid:"ana",circId:"c1",circNom:"Circuito",getNom:()=>"Ana",getRoot:()=>root,getCircMeta:()=>({metros:200,metrosConocidos:true,factor:1})}}},
    document:{getElementById:()=>({})},localStorage:{setItem(){}},fmt:String,fmtVoz:String,mxBeep(){},flashRecord(){},
    fetch:()=>Promise.resolve({ok:true})
  };
  vm.createContext(ctx);vm.runInContext(leer("mx-tiempos.js"),ctx);
  ctx.mxGar.procesarMiVuelta(11000,11000,[],"delta","bol");
  ctx.mxGar.procesarMiVuelta(10000,10000,[],"delta","bol");
  root.sala.monitor={id:"b",inicio:2000,modo:"NORMAL"};
  ctx.mxGar.procesarMiVuelta(15000,10000,[],"delta","bol");
  assert.deepEqual(hist[0].vtas,[12000,11000,10000,15000]);
  assert.deepEqual(Array.from(hist[0].tandas,x=>[x.desde,x.hasta,x.metros]),[[1,3,200],[3,4,200]]);
});
