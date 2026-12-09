"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const leer=nombre=>fs.readFileSync(path.join(__dirname,"..",nombre),"utf8");

function preparar() {
  const datos={}, elementos={}, respuestas=[], comandos=[], eventos={};
  function elemento() {
    return {value:"",textContent:"",disabled:false,children:[],listeners:{},setAttribute(){},
      appendChild(el){this.children.push(el); if(el.value && !this.value)this.value=el.value;},
      addEventListener(tipo,fn){this.listeners[tipo]=fn;},
      click(){if(this.listeners.click)this.listeners.click();}};
  }
  const document={visibilityState:"visible",getElementById(id){return elementos[id]||(elementos[id]=elemento());},
    createElement:elemento,addEventListener(tipo,fn){eventos[tipo]=fn;}};
  document.getElementById("fraseAtajoP");
  const storage={getItem:k=>datos[k]||null,setItem:(k,v)=>{datos[k]=v;}};
  const ctx={document,localStorage:storage,window:{addEventListener(){}},console,setTimeout,clearTimeout,Promise,
    uid:"ana",nombreIngenieroP:"Yiyi",cargarAliasIngenieroP:()=>["yigi","director","boxes"],
    _soloIndividual:null,_lipoBoxesP:null,_tabAct:"garaje",_vistaPiloto:"ingeniero",_mxSpeechActive:null,
    mxRegistrarCapturaVoz:()=>()=>{},
    performance:{now:()=>20000},actualizarLipoP(){},radioContextoP:()=>({solo:!!ctx._soloIndividual,piloto:ctx._soloIndividual,sala:{}}),
    radioResponderP:t=>respuestas.push(t),radioComandoP:c=>comandos.push(c),
    textoTiemposIndividual:s=>String(s.vueltas),guardarResultadoIndividual:()=>true,sincronizarHistorialIndividual:()=>true};
  vm.createContext(ctx);
  vm.runInContext(leer("mx-radio.js"),ctx);
  vm.runInContext(leer("mx-atajos.js"),ctx);
  return {ctx,elementos,datos,respuestas,comandos,eventos};
}

test("guarda y elimina frases normalizadas por piloto y actualiza la guía",()=>{
  const e=preparar(), {ctx,elementos,datos}=e;
  elementos.accionAtajoP.value="boxes"; elementos.fraseAtajoP.value="  Café,   YA! ";
  elementos.agregarAtajoP.click();
  assert.deepEqual(JSON.parse(datos.mxp_atajos_voz_ana),[{frase:"cafe ya",accion:"boxes"}]);
  assert.match(elementos.guiaAtajosP.children[0].textContent,/cafe ya/);
  assert.equal(elementos.sinAtajosGuiaP.hidden,true);
  assert.equal(ctx.mxAtajosP.identificar("Yigi, café ya").accion,"boxes");
  assert.equal(ctx.mxAtajosP.identificar("director café ya"),null);
  assert.equal(ctx.mxAtajosP.identificar("boxes café ya"),null);
  assert.equal(ctx.mxAtajosP.identificar("Yiyi café ya por favor"),null);
  elementos.fraseAtajoP.value="café ya"; elementos.agregarAtajoP.click();
  assert.match(elementos.estadoAtajosP.textContent,/ya tiene/);
  elementos.listaAtajosP.children[0].children[1].click();
  assert.deepEqual(JSON.parse(datos.mxp_atajos_voz_ana),[]);
  assert.equal(elementos.sinAtajosGuiaP.hidden,false);
});

test("el catálogo agrupado contiene todas las acciones que se pueden asignar",()=>{
  const {elementos}=preparar();
  const grupos=["catalogoCarreraP","catalogoModosP","catalogoTelemetriaP","catalogoMantenimientoP","catalogoRadioP"];
  const catalogo=grupos.flatMap(id=>elementos[id].children.map(item=>item.children.map(x=>x.textContent).join(" ")));
  assert.equal(catalogo.length,26);
  assert.deepEqual([...catalogo].sort(),elementos.accionAtajoP.children.map(x=>x.textContent).sort());
});

test("el atajo precede a la consulta y une nombre entrenado y frase separados",async()=>{
  const e=preparar(), {ctx,elementos}=e;
  elementos.accionAtajoP.value="boxes"; elementos.fraseAtajoP.value="café"; elementos.agregarAtajoP.click();
  let rec; const procesados=[];
  ctx.window.SpeechRecognition=class {constructor(){rec=this;} start(){} abort(){}};
  const micro=ctx.mxRadio.crearMicrofono({nombre:()=>ctx.nombreIngenieroP,alias:()=>ctx.cargarAliasIngenieroP(),
    atajo:t=>ctx.mxAtajosP.identificar(t),nombreAtajo:t=>ctx.mxAtajosP.esNombre(t),
    procesar:c=>procesados.push(c),estado(){}});
  micro.alternar();
  rec.onresult({resultIndex:0,results:[{0:{transcript:"Yigi"},isFinal:true}]});
  rec.onresult({resultIndex:1,results:[null,{0:{transcript:"café"},isFinal:true}]});
  await Promise.resolve();
  assert.equal(procesados.length,1); assert.equal(procesados[0].tipo,"atajo");
  ctx.mxAtajosP.ejecutar(procesados[0].accion);
  assert.equal(e.comandos[0].tipo,"boxes");
  assert.equal(e.comandos[0].sinGemini,true);
  micro.apagar();
});

test("el cierre de boxes del atajo usa el resumen local sin invocar Gemini",()=>{
  const codigo=leer("mx-piloto.js"), inicio=codigo.indexOf("function cerrarTandaIngeniero(");
  let llamadas=0, salida="";
  const el={textContent:""}, ctx={vueltasValidasIngeniero:x=>x,_cierresIngeniero:{},
    mxIngeniero:{briefingPostManga(){llamadas++;}},prepararDatosBriefingIngenieroP:()=>({}),
    textoRespaldoBriefingIngenieroP:()=>"Resumen local",radioResponderP:t=>{salida=t;},
    document:{getElementById:()=>el},vozP:true};
  vm.createContext(ctx);
  vm.runInContext(codigo.slice(inicio,codigo.indexOf("function tandaIngenieroActiva(",inicio)),ctx);
  assert.equal(ctx.cerrarTandaIngeniero("manga",[10000,11000],"boxes:2",null,true),true);
  assert.equal(llamadas,0); assert.equal(salida,"Resumen local"); assert.match(el.textContent,/Local/);
});

test("captura la transcripción sin modificar y libera el micrófono de radio",async()=>{
  const e=preparar(), {ctx,elementos}=e; let rec; const pausas=[];
  ctx.window.mxRadioTallerCambio=p=>{pausas.push(p);return Promise.resolve();};
  ctx.window.SpeechRecognition=class {constructor(){rec=this;} start(){} abort(){this.onend();}};
  elementos.capturarAtajoP.click();
  await new Promise(setImmediate);
  rec.onresult({results:[{0:{transcript:"Café con Leche"}}]});
  assert.equal(elementos.fraseAtajoP.value,"Café con Leche");
  rec.onend();
  assert.deepEqual(pausas,[true,false]); assert.equal(elementos.capturarAtajoP.disabled,false);
});

test("pausa y anulación solo operan en Solo y conservan el uso físico",()=>{
  const e=preparar(), {ctx,respuestas}=e;
  ctx.mxAtajosP.ejecutar("pausa");
  assert.match(respuestas.pop(),/solo está disponible/i);
  ctx._soloIndividual={fase:"en_curso",ultimoPaso:1000,vueltas:2,tiempos:[12000,10000],mejor:10000,ultima:10000,incidentesRadio:{"1":"caida"}};
  ctx.mxAtajosP.ejecutar("pausa");
  assert.equal(ctx._soloIndividual.pausado,true);
  ctx.mxAtajosP.ejecutar("pausa");
  assert.equal(ctx._soloIndividual.pausado,false);
  assert.equal(ctx._soloIndividual.vueltaInvalidada,true);
  ctx.mxAtajosP.ejecutar("anular");
  assert.equal(ctx._soloIndividual.vueltas,1);
  assert.equal(ctx._soloIndividual.vueltasFisicas,2);
  assert.equal(ctx._soloIndividual.mejor,12000);
  assert.equal(ctx._soloIndividual.incidentesRadio["1"],undefined);
  assert.match(respuestas.pop(),/anulada/);
});

test("reintenta guardar una anulación fallida sin anular otra vuelta",()=>{
  const e=preparar(), {ctx,respuestas}=e; let disponible=false;
  ctx._soloIndividual={fase:"en_curso",ultimoPaso:1000,vueltas:2,tiempos:[12000,10000],mejor:10000};
  ctx.guardarResultadoIndividual=()=>disponible;
  ctx.mxAtajosP.ejecutar("anular");
  assert.equal(ctx._soloIndividual.vueltas,1);
  assert.match(respuestas.pop(),/reintentar/);
  disponible=true; ctx.mxAtajosP.ejecutar("anular");
  assert.equal(ctx._soloIndividual.vueltas,1);
  assert.equal(ctx._soloIndividual.anulacionPendiente,false);
  assert.match(respuestas.pop(),/guardada/);
});

test("MS6X modifica solo la ficha del Garaje, en pasos de cinco",()=>{
  const e=preparar(), cambios=[]; const {ctx}=e;
  ctx.mxIngeniero={fichaActual:()=>({ganancia:"45"}),procesarAccion:t=>cambios.push(t)};
  ctx.vozP=true;
  ctx.mxAtajosP.ejecutar("ms_mas"); assert.deepEqual(cambios,["pon ms6x a 50"]);
  ctx._tabAct="sala"; ctx.mxAtajosP.ejecutar("ms_menos");
  assert.equal(cambios.length,1); assert.match(e.respuestas.pop(),/Garaje/);
});
