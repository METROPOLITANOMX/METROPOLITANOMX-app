"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function entorno(foto, motoId = "moto-a") {
  const dibujos = [], textos = [], canvases = [], enlaces = [];
  const box = { textContent:"", appendChild(el) { enlaces.push(el); } };
  class Imagen {
    constructor() { this.width = 480; this.height = 320; }
    set src(value) { this._src = value; queueMicrotask(() => this.onload()); }
    get src() { return this._src; }
  }
  const contexto = {
    console, Promise, Image:Imagen, FB:"/circuito", FB_ROOT:"/raiz", circId:"circuito", encodeURIComponent,
    esc:String, fmt:x => x ? String(x) : "--",
    mxMonitor:{ pendientes:() => [], lista:() => Array.from({length:10}, (_, i) => ({
      id:"p" + i, nombre:"Piloto " + i, dorsal:String(i), motoId:i ? "" : motoId,
      vueltasClasificacion:i, ultimaMs:1000, mejorMs:900 + i
    })) },
    fetch:async url => ({ ok:true, json:async () => url.includes("/fotos_podio/") ? foto : ({ motoId:"moto-a" }) }),
    document:{
      getElementById:() => box,
      createElement(tipo) {
        if (tipo !== "canvas") return { style:{} };
        const dibujo = [];
        const cx = new Proxy({}, { get:(_, key) => {
          if (key === "drawImage") return img => dibujo.push(img.src);
          if (key === "fillText") return texto => textos.push(texto);
          if (key === "createLinearGradient") return () => ({ addColorStop(){} });
          return () => {};
        }, set:(o,k,v) => { o[k]=v; return true; } });
        const canvas = { width:0, height:0, getContext:() => cx, toDataURL:() => "data:image/png;base64,test" };
        dibujos.push(dibujo); canvases.push(canvas); return canvas;
      }
    }
  };
  const codigo = fs.readFileSync(path.join(__dirname, "..", "mx-core.js"), "utf8");
  vm.createContext(contexto);
  vm.runInContext(codigo.slice(codigo.indexOf("function mxColorTv"), codigo.indexOf("var RULETA_RETOS")), contexto);
  return { contexto, box, enlaces, canvases, dibujos, textos };
}
async function generar(e) {
  e.contexto.mostrarPodiosManga({ sala:{ monitor:{ estado:"FINALIZADO", modo:"NORMAL" } }, pilotos:{}, garaje:{} }, "Circuito", "box");
  await new Promise(resolve => setImmediate(resolve));
}
test("el podio pagina todos los pilotos en lienzos de 1280 por 720 y usa la foto autorizada correcta", async () => {
  const e = entorno({ autorizada:true, motoId:"moto-a", img:"data:image/jpeg;base64,abc" });
  await generar(e);
  assert.equal(e.canvases.length, 2);
  assert.ok(e.canvases.every(c => c.width === 1280 && c.height === 720));
  assert.equal(e.enlaces.length, 2);
  assert.ok(e.dibujos.every(d => d.includes("data:image/jpeg;base64,abc")));
  for (let i = 0; i < 10; i++) assert.ok(e.textos.some(texto => texto === "PILOTO " + i || texto === "PILOTO " + i + " ⚡ HS"));
});
test("el podio no usa fotos no autorizadas ni fotos de otra moto", async () => {
  for (const [foto, id] of [
    [{ autorizada:false, motoId:"moto-a", img:"data:image/jpeg;base64,privada" }, "moto-a"],
    [{ autorizada:true, motoId:"moto-a", img:"data:image/jpeg;base64,ajena" }, "moto-b"]
  ]) {
    const e = entorno(foto, id); await generar(e);
    assert.ok(e.dibujos.every(d => d.every(src => src === "logo.png")));
    assert.match(e.enlaces.at(-1).textContent, /logo/);
  }
});
test("placa usa el color RGB real de la firma y calcula contraste", () => {
  const e = entorno(null);
  assert.equal(e.contexto.mxColorTv({ colores:[{hex:"rgb(255,230,0)"}] }).fondo, "#ffe600");
  assert.equal(e.contexto.mxColorTv({ colores:[{hex:"rgb(0,0,20)"}] }).texto, "#fff");
  assert.equal(e.contexto.mxColorTv({ colores:[{hex:"rgb(255,230,0)"}] }).texto, "#111");
  assert.equal(e.contexto.mxColorTv({ colores:[{hex:"#ff0000"}] }).texto, "#111");
});
