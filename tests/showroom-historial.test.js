"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");
const {cargarCategoriasMx}=require("./test-helpers");

function crearContexto(ctx) {
  if (!Object.prototype.hasOwnProperty.call(ctx,"modoDemo")) ctx.modoDemo=false;
  if (!Object.prototype.hasOwnProperty.call(ctx,"_pilotoEnDireccion")) ctx._pilotoEnDireccion=false;
  vm.createContext(ctx);
  cargarCategoriasMx(ctx);
}

function cargarTiempos(ctx) {
  if (!ctx.mxGar.claveHistorial) ctx.mxGar.claveHistorial=()=>"mxp_hist_ana";
  if (!ctx.mxGar.sincronizarTandaNube) ctx.mxGar.sincronizarTandaNube=()=>{};
  crearContexto(ctx);
  vm.runInContext(leer("mx-tiempos.js"),ctx);
}

test("un fallo del visor conserva la foto y no bloquea la inicialización", () => {
  const errores=[],estado={hidden:true}, wrapper={addEventListener(){}}, panoramica={};
  const nodos={"taller-escena-wrapper":wrapper,"taller-escena-canvas":panoramica,estadoVisor3DP:estado};
  const ctx={mxMostrarModelos3D:true,document:{getElementById:id=>nodos[id],addEventListener(){},createElement(){throw Error("visor no disponible");}},window:{addEventListener(){}},
    console:{error:(...args)=>errores.push(args)},mxHangarHtml:()=>"<img alt='foto'>",mxFotoHangar:()=>"foto"};
  const codigo=leer("mx-piloto.js");
  crearContexto(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("var _visor3DP = null;"),codigo.indexOf("function pintarShowroom()")),ctx);
  assert.doesNotThrow(()=>ctx.actualizarVisor3DP({}));
  assert.match(panoramica.innerHTML,/foto/);
  assert.equal(estado.hidden,false);
  assert.match(estado.textContent,/foto/);
  assert.equal(errores.length,1);
});

test("cambiar el color guardado no altera los materiales ni la textura del modelo", () => {
  const codigo=leer("mx-piloto.js"), moto={disc:"MX",color3d:"#ff0000"}, llamadas=[];
  const ctx={mxMostrarModelos3D:true,document:{getElementById:()=>({}),addEventListener(){}},window:{addEventListener(){}},console:{error:(mensaje,err)=>{throw err||Error(mensaje);}},modoRally:false,mxModelos:{seleccion:()=>"modelo"},
    mxGar:{_s:{motos:[moto],idx:0},colorMoto3D:m=>m.color3d}};
  crearContexto(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("var _visor3DP = null;"),codigo.indexOf("function pintarShowroom()")),ctx);
  const pbr={
    setBaseColorFactor:()=>llamadas.push("factor"),baseColorTexture:{setTexture:()=>llamadas.push("textura")}
  };
  ctx._visor3DP={disc:"MX",modelo:"modelo",visor:{model:{materials:[{pbrMetallicRoughness:pbr}]}},
    materiales:[{nombre:"material",pbr,original:[1,1,1,1]}]};
  ctx.actualizarModoVistaMotoP=()=>{};
  ctx.ubicarVisor3DP=()=>{};
  ctx.actualizarVistaSetup3DP=()=>{};
  ctx.actualizarVisor3DP(moto);
  moto.color3d="#00ff00";
  ctx.actualizarVisor3DP(moto);
  assert.deepEqual(llamadas,[]);
});

test("alternar vista guarda la preferencia y requiere un recorte lateral", () => {
  const codigo=leer("mx-piloto.js"), clases=new Set(), guardado={};
  const img={src:"",getAttribute(){return this.src;},setAttribute(k,v){if(k==="src")this.src=v;},classList:{toggle(){}}};
  const escena={classList:{toggle(k,v){if(v)clases.add(k);else clases.delete(k);}},querySelector:()=>img};
  const boton={setAttribute(k,v){this[k]=v;}},estado={};
  const moto={fotoShowroomSlot:2,fotosRecortadas:["data:image/png;base64,abcd","","data:image/png;base64,dcba"]};
  const ctx={uid:"ana",mxMostrarModelos3D:true,mxModelos:{seleccion:()=>"modelo"},mxGar:{_s:{motos:[moto],idx:0}},mxFotoDataValida:v=>typeof v==="string"&&v.startsWith("data:image/"),
    mxFotoHangar:()=>"",localStorage:{setItem:(k,v)=>{guardado[k]=v;}},
    document:{addEventListener(){},getElementById:id=>id==="btn-toggle-vista-moto"?boton:id==="estadoVistaMotoP"?estado:null},window:{addEventListener(){}}};
  crearContexto(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("var _visor3DP = null;"),codigo.indexOf("function pintarShowroom()")),ctx);
  ctx._visor3DP={escena,vista:"3d"};
  ctx.alternarVistaMotoP();
  assert.equal(guardado.mxp_vista_moto_ana,"foto");
  assert.equal(img.src,moto.fotosRecortadas[0]);
  assert.equal(clases.has("vista-foto"),true);
  assert.equal(boton["aria-pressed"],"true");
  ctx.alternarVistaMotoP();
  assert.equal(guardado.mxp_vista_moto_ana,"3d");
  moto.fotosRecortadas[0]="";
  ctx.alternarVistaMotoP();
  assert.match(estado.textContent,/recorta una foto lateral/);
  assert.equal(guardado.mxp_vista_moto_ana,"3d");
});

test("la rotación táctil se habilita solo con el modelo 3D cargado", () => {
  const codigo=leer("mx-piloto.js"), clases=new Set(["modelo3d-listo"]);
  const boton={setAttribute(k,v){this[k]=v;}}, escena={classList:{
    contains:k=>clases.has(k),toggle(k,v){if(v)clases.add(k);else clases.delete(k);}
  }};
  const ctx={document:{addEventListener(){},getElementById:id=>id==="btn-girar-moto3d"?boton:null},window:{addEventListener(){}}};
  crearContexto(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("var _visor3DP = null;"),codigo.indexOf("function pintarShowroom()")),ctx);
  ctx._visor3DP={escena,visor:{loaded:true},fotoVisible:false};
  ctx.actualizarControlGiroMoto3DP();
  assert.equal(boton.disabled,false);
  assert.equal(boton["aria-pressed"],"false");
  ctx.alternarGiroMoto3DP();
  assert.equal(clases.has("giro-activo"),true);
  assert.equal(boton["aria-pressed"],"true");
  ctx._visor3DP.fotoVisible=true;
  ctx.actualizarControlGiroMoto3DP();
  assert.equal(boton.disabled,true);
});

test("el pellizco amplía la escena manteniendo el punto de contacto", () => {
  const eventos={}, wrapper={scrollLeft:50,scrollTop:0,addEventListener:(nombre,fn)=>{eventos[nombre]=fn;}};
  let escala=1;
  const panoramica={style:{setProperty:(nombre,valor)=>{escala=Number(valor);}},
    getBoundingClientRect:()=>({left:-wrapper.scrollLeft,top:-wrapper.scrollTop,width:400*escala,height:225*escala})};
  const ctx={window:{matchMedia:()=>({matches:true}),addEventListener(){}},document:{addEventListener(){}},console};
  const codigo=leer("mx-piloto.js");
  crearContexto(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("var _visor3DP = null;"),codigo.indexOf("function pintarShowroom()")),ctx);
  ctx.iniciarGestosTaller3DP(wrapper,panoramica);
  const evento=(x1,x2)=>({touches:[{clientX:x1,clientY:90},{clientX:x2,clientY:90}],preventDefault(){this.prevenido=true;},stopPropagation(){}});
  const inicio=evento(60,140);eventos.touchstart(inicio);
  const movimiento=evento(20,180);eventos.touchmove(movimiento);
  assert.equal(movimiento.prevenido,true);
  assert.equal(escala,2);
  assert.equal(wrapper.scrollLeft,200);
  assert.equal(wrapper.scrollTop,90);
});

test("el garaje presenta una barra compartida y miniaturas de fotos", () => {
  const slot={}, escena={}, fotos={addEventListener(){}};
  const nodos={slotGaraje:slot,escenaGaraje:escena,gridFotosGar:fotos,modalRecorteFoto:{}};
  const document={getElementById:id=>nodos[id]};
  const ctx={document,_s:{cfg:{ingeniero:true},idx:0,motos:[{fotos:["moto.jpg","","",""]}]},
    mxIngeniero:{formulario:()=>'<div id="asistenteSetup"></div>'},mxFichaFormulario:()=>'<div id="reglajes"></div>',
    mxHangarHtml:()=>"",mxFotoHangar:()=>"",esc:s=>s};
  const codigo=leer("mx-garaje.js"), inicio=codigo.indexOf("  function injectUI()"), fin=codigo.indexOf("  function pintarMuestras()");
  crearContexto(ctx);vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.injectUI();
  const orden=["selMotoGar","escenaGaraje","gridFotosGar","lblFirmaGar","reglajes","gEstadoSetup","infoDesgasteGar"];
  const posiciones=orden.map(id=>slot.innerHTML.indexOf('id="'+id+'"'));
  assert.ok(posiciones.every(n=>n>=0));
  assert.deepEqual(posiciones,[...posiciones].sort((a,b)=>a-b));
  for(const id of ["fotoCamaraNativa","fotoGaleria","btnFotoPodio","btnRetirarFotoPodio","boxCapGar"]) assert.ok(slot.innerHTML.includes('id="'+id+'"'),id);
  assert.match(slot.innerHTML,/mxGar\.guardarMoto\(\)/);
  assert.equal((slot.innerHTML.match(/data-foto-accion="abrirCamFoto"/g)||[]).length,1);
  assert.equal((slot.innerHTML.match(/data-foto-accion="abrirGaleriaFoto"/g)||[]).length,1);
  ctx.pintarFotos();
  for(const lado of ["LADO IZQ","LADO DER","FRONTAL","DETALLE"]) assert.ok(fotos.innerHTML.includes(lado));
  assert.equal((fotos.innerHTML.match(/mxGar\.abrirCamFoto/g)||[]).length,0);
  assert.equal((fotos.innerHTML.match(/mxGar\.abrirGaleriaFoto/g)||[]).length,0);
  assert.equal((fotos.innerHTML.match(/borrarFoto\(/g)||[]).length,1);
  assert.match(fotos.innerHTML,/moto\.jpg/);
});

test("los accesos rápidos abren el garaje y despliegan el reglaje solicitado", () => {
  const exterior={open:false}, grupo={open:false,parentElement:{closest:()=>exterior}}, el={closest:s=>s==="details"?grupo:null,scrollIntoView(){this.visible=true;}};
  const ctx={_tabAct:"showroom",verTab(t){ctx._tabAct=t;},window:{addEventListener(){}},document:{addEventListener(){},getElementById:id=>id==="gGyro"?el:null}};
  const codigo=leer("mx-piloto.js"), inicio=codigo.indexOf("function abrirAccesoGaraje("), fin=codigo.indexOf("function pintarShowroom()");
  crearContexto(ctx);vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.abrirAccesoGaraje("gGyro");
  assert.equal(ctx._tabAct,"garaje");
  assert.equal(grupo.open,true);
  assert.equal(exterior.open,true);
  assert.equal(el.visible,true);
});

test("las acciones compartidas apuntan a la foto elegida y deshabilitan operaciones sin foto", () => {
  const miniaturas=Array.from({length:4},()=>({setAttribute(k,v){this[k]=v;}}));
  const nombres=["abrirCamFoto","abrirGaleriaFoto","quitarFondoIA","abrirEditorFoto","restaurarFotoOriginal","borrarFoto"];
  const acciones=nombres.map(n=>({getAttribute:()=>n,disabled:false}));
  const ctx={document:{querySelectorAll:s=>s.includes("#gridFotosGar")?miniaturas:acciones,getElementById:()=>({children:[],clientWidth:0})},console};
  crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
  ctx.mxGar._s.motos=[{fotos:["foto","","otra",""],fotosRecortadas:["recorte","","",""]}];
  ctx.mxGar.seleccionarFoto(1);
  assert.deepEqual(miniaturas.map(x=>x["aria-pressed"]),["false","true","false","false"]);
  assert.deepEqual(acciones.map(x=>x.disabled),[false,false,true,true,true,true]);
  let slot;
  ctx.mxGar.abrirGaleriaFoto=i=>{slot=i;};
  ctx.mxGar.accionFotoSeleccionada("abrirGaleriaFoto");
  assert.equal(slot,1);
  ctx.mxGar.seleccionarFoto(0);
  assert.deepEqual(acciones.map(x=>x.disabled),[false,false,false,false,false,false]);
  ctx.mxGar.seleccionarFoto(2);
  assert.equal(acciones[4].disabled,true);
  assert.throws(()=>ctx.mxGar.accionFotoSeleccionada("accion-invalida"),/no válida/);
});

test("el carrusel selecciona la moto centrada y alterna solo entre sus fotos", () => {
  let temporizador, cambiada, imagen={innerHTML:""};
  const tarjetas=[{getBoundingClientRect:()=>({left:-260,width:280})},{getBoundingClientRect:()=>({left:10,width:280})}];
  const carrusel={clientWidth:300,getBoundingClientRect:()=>({left:0}),querySelectorAll:()=>tarjetas,
    querySelector:s=>s.includes("imagen")?imagen:null};
  const ctx={document:{querySelector:()=>carrusel},setTimeout:fn=>{temporizador=fn;return 1;},clearTimeout(){},
    mxFotoHangar:m=>m.fotos[0],mxFotoDataValida:()=>true,esc:String};
  crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
  ctx.mxGar._s.motos=[{modelo:"Una",fotos:["foto1","foto2"]},{modelo:"Dos",fotos:[]}];
  ctx.mxGar.cambiarMoto=i=>{cambiada=i;ctx.mxGar._s.idx=i;};
  ctx.mxGar.alternarFotoCarrusel(1);assert.match(imagen.innerHTML,/foto2/);
  ctx.mxGar.alternarFotoCarrusel(1);assert.match(imagen.innerHTML,/foto1/);
  ctx.mxGar.desplazarCarrusel();temporizador();assert.equal(cambiada,1);
  assert.throws(()=>ctx.mxGar.seleccionarMotoCarrusel(5),/Moto no válida/);
});

test("la radio en Solo conserva activa la vista de pista y permite volver sin cerrar la cámara", () => {
  const ids={};for(const id of ["sec_showroom","sec_sala","sec_garaje","sec_ingeniero","sec_tiempos"]) ids[id]={style:{}};
  for(const id of ["tShow","tSala","tGar","tIng","tTmp"]) ids[id]={};
  const clases=new Set(),ctx={_soloIndividual:{},_tabAct:"sala",_vistaPiloto:"sala",_historialVistasPiloto:[],vozP:false,
    document:{getElementById:id=>ids[id],body:{classList:{toggle:(k,on)=>on?clases.add(k):clases.delete(k)}}},
    mxGar:{cerrarCamaras(){},pintarGaraje(){},pintarTiempos(){}},establecerVistaLimpiaP(){},actualizarLipoP(){},activarWakeLock(){},ubicarVisor3DP(){},
    mxCancelarVoz(){},alert(){throw Error("La radio debería estar disponible");}};
  const codigo=leer("mx-piloto.js"), inicio=codigo.indexOf("function verTab("),fin=codigo.indexOf("function abrirAccesoGaraje(");
  crearContexto(ctx);vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.verTab("ingeniero");
  assert.equal(ctx._tabAct,"sala");assert.equal(ids.sec_sala.style.display,"block");
  assert.equal(ids.sec_ingeniero.style.display,"block");assert.equal(clases.has("radio-en-solo"),true);
  ctx.verTab("ingeniero");
  assert.equal(ctx._tabAct,"sala");assert.equal(ids.sec_sala.style.display,"block");
  assert.equal(ids.sec_ingeniero.style.display,"none");assert.equal(clases.has("radio-en-solo"),false);
});

test("al entrar en Pista reproduce directamente el audio local sin depender de síntesis",()=>{
  const ids={};for(const id of ["sec_showroom","sec_sala","sec_garaje","sec_ingeniero","sec_tiempos"]) ids[id]={style:{}};
  for(const id of ["tShow","tSala","tGar","tIng","tTmp"]) ids[id]={};
  const reproducciones=[],audios=[],ctx={_soloIndividual:null,_tabAct:"showroom",_vistaPiloto:"showroom",_historialVistasPiloto:[],vozP:true,
    document:{getElementById:id=>ids[id],body:{classList:{toggle(){}}}},
    Audio:function(src){this.src=src;this.play=()=>{reproducciones.push(src);return Promise.resolve();};this.addEventListener=()=>{};audios.push(this);},
    console,mxGar:{cerrarCamaras(){}},establecerVistaLimpiaP(){},actualizarLipoP(){},activarWakeLock(){},ubicarVisor3DP(){},
    mxTelemetriaBLE:{recuperar(){}},comprobarEntradaPushP(){},getTratoPiloto:()=>"Piloto",
    hablarEnCola(){throw Error("La entrada a Pista no debe depender del motor de síntesis.");}};
  const codigo=leer("mx-piloto.js"),inicio=codigo.indexOf("function verTab("),fin=codigo.indexOf("function abrirAccesoGaraje(");
  crearContexto(ctx);vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.verTab("sala");
  assert.deepEqual(reproducciones,["audio-pista-abierta-es.wav"]);
  assert.equal(audios[0].volume,1);
});

test("la radio escucha al cambiar de Pista a Garaje, Ingeniero y Tiempos hasta apagarla", async () => {
  const ids={};for(const id of ["sec_showroom","sec_sala","sec_garaje","sec_ingeniero","sec_tiempos"]) ids[id]={style:{}};
  for(const id of ["tShow","tSala","tGar","tIng","tTmp"]) ids[id]={};
  const instancias=[],comandos=[],estados=[];
  class Reconocimiento {constructor(){instancias.push(this);} start(){} abort(){this.abortado=true;}}
  const doc={visibilityState:"visible",addEventListener(){},getElementById:id=>ids[id],body:{classList:{toggle(){}}}};
  const ctx={_soloIndividual:null,_tabAct:"sala",_vistaPiloto:"sala",_historialVistasPiloto:[],vozP:false,document:doc,
    window:{SpeechRecognition:Reconocimiento,addEventListener(){}},console,setTimeout,clearTimeout,Promise,
    mxGar:{cerrarCamaras(){},pintarGaraje(){},pintarTiempos(){}},establecerVistaLimpiaP(){},actualizarLipoP(){},activarWakeLock(){},ubicarVisor3DP(){},
    reconciliarNotasVozP(){},pintarShowroom(){},mxCancelarVoz(){throw Error("No debe cancelar la voz al cambiar de pestaña.");},
    alert(){throw Error("Cambio de pestaña inesperadamente bloqueado.");}};
  crearContexto(ctx);vm.runInContext(leer("mx-radio.js"),ctx);
  ctx._radioMicroP=ctx.mxRadio.crearMicrofono({nombre:()=>"Gigi",estado:(texto,activo)=>estados.push(activo),procesar:c=>comandos.push(c.tipo)});
  const codigo=leer("mx-piloto.js");vm.runInContext(codigo.slice(codigo.indexOf("function verTab("),codigo.indexOf("function abrirAccesoGaraje(")),ctx);
  ctx._radioMicroP.alternar();
  for (const [indice,tab] of ["garaje","ingeniero","tiempos"].entries()) {
    ctx.verTab(tab);
    assert.equal(instancias[0].abortado,undefined,tab);
    const results=[];results[indice]={0:{transcript:"Gigi, me recibes"},isFinal:true};
    instancias[0].onresult({resultIndex:indice,results});
    await Promise.resolve();
    assert.equal(comandos[indice],"prueba_radio",tab);
  }
  ctx._radioMicroP.alternar();assert.equal(instancias[0].abortado,true);
  assert.equal(estados[estados.length-1],false);
});

test("el acabado limpia halos, añade margen incluso en bordes y limita el ancho", () => {
  const raw=new Uint8ClampedArray(1200*4);
  raw[3]=24; raw[4*1+3]=255; raw[4*1199+3]=255;
  let limpiado, salida;
  const source={width:1200,height:1,getContext:()=>({getImageData:()=>({data:raw}),putImageData:i=>{limpiado=i.data;}})};
  const ctx={document:{createElement:()=>salida={width:0,height:0,getContext:()=>({drawImage(){},getImageData:()=>({data:new Uint8ClampedArray(salida.width*salida.height*4)}),putImageData(){}}),toDataURL:()=>"png"}},Uint8ClampedArray,Math,Error};
  crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
  ctx.mxOptimizarFoto=()=>"png";
  assert.equal(ctx.mxAcabadoFoto(source,true),"png");
  assert.equal(limpiado[3],0); assert.equal(limpiado[7],255);
  assert.equal(salida.width,900); assert.ok(salida.height>1);
  raw.fill(0); assert.throws(()=>ctx.mxAcabadoFoto(source,true),/No queda imagen visible/);
});

test("la compresión respeta dimensiones, tamaño y transparencia incluso sin WebP", () => {
  for (const transparente of [false,true]) for (const webp of [false,true]) {
    let canvas, llamadas=[];
    const ctx={document:{createElement:()=>canvas={
      width:0,height:0,
      getContext:()=>({drawImage(){},getImageData(){return {data:new Uint8ClampedArray([0,0,0,transparente?0:255])};}}),
      toDataURL(tipo,calidad){
        llamadas.push({tipo,calidad,w:this.width,h:this.height});
        const formato=tipo==="image/webp"&&!webp?"image/png":tipo;
        return "data:"+formato+";base64,"+"A".repeat(Math.ceil(this.width*this.height*0.7));
      }
    }},Uint8ClampedArray,Math,Error};
    crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
    const salida=ctx.mxOptimizarFoto({},4000,3000);
    assert.ok(salida.length<250*1024);
    assert.ok(Math.max(canvas.width,canvas.height)<=(transparente?900:1080));
    assert.match(salida,webp?/^data:image\/webp/:transparente?/^data:image\/png/:/^data:image\/jpeg/);
    assert.equal(llamadas[0].calidad,0.80);
    assert.ok(llamadas.length>1);
  }
});

test("si falla la cuota al guardar una foto se conserva la imagen anterior", () => {
  const nodos={fotoGaleria:{click(){}},estadoFotosGar:{}}, avisos=[];
  class Imagen {constructor(){this.naturalWidth=20;this.naturalHeight=20;} set src(v){this.onload();}}
  class Lector {readAsDataURL(f){this.result=f.data;this.onload();}}
  const ctx={Image:Imagen,FileReader:Lector,console:{error(){}},document:{getElementById:id=>nodos[id]},
    localStorage:{setItem(){throw Object.assign(new Error("quota"),{name:"QuotaExceededError"});}},alert:msg=>avisos.push(msg)};
  crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);ctx.mxOptimizarFoto=()=>"foto-comprimida";
  const moto={fotos:["anterior"],fotosRecortadas:["recorte"],fotoShowroomSlot:0};
  ctx.mxGar._s.motos=[moto];ctx.mxGar._s.cfg={uid:"ana"};
  ctx.mxGar.abrirGaleriaFoto(0);ctx.mxGar.recibirFoto({files:[{type:"image/jpeg",data:"foto"}]});
  assert.equal(moto.fotos[0],"anterior");assert.equal(moto.fotosRecortadas[0],"recorte");
  assert.match(avisos[0],/almacenamiento de esta aplicación/);
  assert.match(nodos.estadoFotosGar.textContent,/No se pudo guardar/);
});

test("clima usa las coordenadas del circuito y respeta modo offline", async () => {
  const nodos={modalClimaP:{style:{}},estadoClimaP:{},contenidoClimaP:{}}, urls=[];
  const datos={current:{time:"2026-12-02T15:15",temperature_2m:18,relative_humidity_2m:60,wind_speed_10m:12,weather_code:2},
    hourly:{time:["2026-12-02T15:00"],precipitation_probability:[70]},
    daily:{time:["2026-12-02","2026-12-03","2026-12-04","2026-12-05","2026-12-06","2026-12-07"],
      weather_code:[0,1,2,3,61,0],temperature_2m_min:[1,2,3,4,5,6],temperature_2m_max:[10,11,12,13,14,15],
      precipitation_probability_max:[0,10,20,30,40,50],wind_speed_10m_max:[1,2,3,4,5,6]}};
  const ctx={document:{getElementById:id=>nodos[id]},localStorage:{getItem:()=>"METROPOLITANO"},circMeta:{gps:{lat:40.5,lng:-3.8}},circNom:"Circuito",_modoOfflineP:false,
    navigator:{onLine:true},fetch:url=>{urls.push(url);return Promise.resolve({ok:true,json:()=>Promise.resolve(datos)});},
    esc:String,console,setTimeout,clearTimeout,Date,Number,Promise,encodeURIComponent};
  const codigo=leer("mx-piloto.js");crearContexto(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function conexionDisponiblePiloto()"),codigo.indexOf("function getTratoPiloto()")),ctx);
  assert.equal(urls.length,0);ctx.abrirClimaP();await new Promise(r=>setImmediate(r));
  assert.match(urls[0],/latitude=40\.433056&longitude=-3\.596111/);
  assert.match(urls[0],/hourly=precipitation_probability/);
  assert.match(nodos.contenidoClimaP.innerHTML,/Humedad 60 %/);
  assert.match(nodos.contenidoClimaP.innerHTML,/Lluvia 70 %/);
  assert.equal((nodos.contenidoClimaP.innerHTML.match(/class="clima-dia"/g)||[]).length,5);
  ctx._modoOfflineP=true;ctx.abrirClimaP();assert.equal(urls.length,1);assert.match(nodos.estadoClimaP.textContent,/Offline/);
  ctx._modoOfflineP=false;ctx.circMeta.gps=null;
  ctx.fetch=url=>{urls.push(url);return Promise.resolve({ok:false,status:503});};
  ctx.abrirClimaP();await new Promise(r=>setImmediate(r));
  assert.match(urls[1],/latitude=40\.433056&longitude=-3\.596111/);
  assert.match(nodos.estadoClimaP.textContent,/HTTP 503/);
});

test("cámara y galería guardan la misma ranura sin perder el original, y el pincel se deshace", () => {
  let guardado, restauraciones=0, borrados=0;
  const ctx2d={drawImage(){},getImageData:()=>({data:new Uint8ClampedArray(400*4)}),putImageData(){restauraciones++;},save(){},restore(){},beginPath(){},arc(){},fill(){borrados++;},moveTo(){},lineTo(){},stroke(){}};
  const canvas={width:20,height:20,getContext:()=>ctx2d,getBoundingClientRect:()=>({left:0,top:0,width:20,height:20}),setPointerCapture(){}};
  const elementos={canvasRecorteFoto:canvas,modalRecorteFoto:{style:{}},estadoRecorteFoto:{},estadoFotosGar:{},pincelFoto:{value:"5"},escenaGaraje:{},gridFotosGar:{addEventListener(){}},fotoCamaraNativa:{click(){this.clicked=true;}},fotoGaleria:{click(){this.clicked=true;}}};
  class Imagen { constructor(){this.naturalWidth=20;this.naturalHeight=20;} set src(v){this.fuente=v;this.onload();} }
  class Lector { readAsDataURL(f){this.result=f.data;this.onload();} }
  const context={console,Image:Imagen,FileReader:Lector,Uint8ClampedArray,Math,
    document:{getElementById:id=>elementos[id]}, localStorage:{setItem:(k,v)=>{guardado=JSON.parse(v);}},
    alert:msg=>{throw Error(msg);},mxHangarHtml:()=>"",mxFotoHangar:()=>"",mxFotoDataValida:()=>true,esc:String};
  vm.createContext(context);vm.runInContext(leer("mx-garaje.js"),context);
  context.mxOptimizarFoto=img=>img.fuente;
  const m={fotos:[""],colores:[]};context.mxGar._s.motos=[m];context.mxGar._s.cfg={uid:"ana"};
  const foto="data:image/jpeg;base64,b3JpZ2luYWw=";
  context.mxGar.abrirCamFoto(0);assert.equal(elementos.fotoCamaraNativa.clicked,true);
  context.mxGar.recibirFoto({files:[{type:"image/jpeg",data:foto}]});
  assert.equal(m.fotos[0],foto);assert.equal(guardado[0].fotos[0],foto);
  context.mxGar.abrirGaleriaFoto(0);assert.equal(elementos.fotoGaleria.clicked,true);
  context.mxGar.recibirFoto({files:[{type:"image/jpeg",data:foto}]});
  context.mxGar.abrirEditorFoto(0);
  const ev={pointerId:1,clientX:10,clientY:10,preventDefault(){}};
  context.mxGar.iniciarTrazoFoto(ev);context.mxGar.moverTrazoFoto(ev);context.mxGar.terminarTrazoFoto(ev);
  assert.equal(borrados,1); context.mxGar.deshacerRecorteFoto(); assert.equal(restauraciones,1);
  context.mxAcabadoFoto=()=>"data:image/png;base64,cmVjb3J0ZQ==";
  context.mxGar.guardarRecorteFoto();
  assert.equal(m.fotos[0],foto);assert.equal(m.fotosRecortadas[0],"data:image/png;base64,cmVjb3J0ZQ==");
  context.mxGar.restaurarFotoOriginal(0);assert.equal(m.fotos[0],foto);assert.equal(m.fotosRecortadas[0],"");
});

test("IA se carga al solicitarla, conserva el original y descarta resultados obsoletos", async () => {
  let cargar=0, finalizar, opciones, guardado;
  const elementos={estadoFotosGar:{},escenaGaraje:{},gridFotosGar:{}};
  class Imagen {constructor(){this.naturalWidth=20;this.naturalHeight=10;} set src(v){this.onload();}}
  const ctx={console,Image:Imagen,URL:{createObjectURL:()=>"blob:foto",revokeObjectURL(){}},
    fetch:()=>Promise.resolve({ok:true,blob:()=>Promise.resolve({})}),
    document:{getElementById:id=>elementos[id],createElement:()=>({getContext:()=>({drawImage(){}})})},
    localStorage:{setItem:(k,v)=>{guardado=JSON.parse(v);}},alert:msg=>{throw Error(msg);},
    mxHangarHtml:()=>"",mxFotoHangar:()=>"",esc:String};
  crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
  ctx.mxCargarModeloFoto=()=>{cargar++;return Promise.resolve({removeBackground:(blob,opts)=>{opciones=opts;return new Promise(r=>{finalizar=r;});}});};
  ctx.mxAcabadoFoto=()=>"data:image/png;base64,cmVjb3J0ZQ==";
  const original="data:image/jpeg;base64,b3JpZ2luYWw=",m={fotos:[original],colores:[]};
  ctx.mxGar._s.motos=[m];ctx.mxGar._s.cfg={uid:"ana"};
  assert.equal(cargar,0);ctx.mxGar.quitarFondoIA(0);
  await new Promise(r=>setImmediate(r));assert.equal(cargar,1);assert.equal(opciones.model,"isnet");assert.equal(opciones.output.format,"image/png");
  finalizar({});await new Promise(r=>setImmediate(r));
  assert.equal(m.fotos[0],original);assert.equal(guardado[0].fotosRecortadas[0],"data:image/png;base64,cmVjb3J0ZQ==");
  ctx.mxGar.quitarFondoIA(0);await new Promise(r=>setImmediate(r));m.fotos[0]="otra foto";
  finalizar({});await new Promise(r=>setImmediate(r));
  assert.match(elementos.estadoFotosGar.textContent,/cambió durante el recorte/);
  assert.equal(m.fotosRecortadas[0],"data:image/png;base64,cmVjb3J0ZQ==");
});

test("Paddock recibe una copia reducida sin alterar la foto de alta calidad", async () => {
  let salida, original;
  class Imagen {constructor(){this.naturalWidth=4000;this.naturalHeight=3000;}set src(v){original=v;this.onload();}}
  const ctx={Image:Imagen,Promise,Math,Error,document:{createElement:()=>salida={getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=>"data:image/jpeg;base64,YQ=="}}};
  crearContexto(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function mxFotoFirebase("),core.indexOf("function mxRegistrarVisita(")),ctx);
  vm.runInContext(leer("mx-garaje.js"),ctx);
  assert.equal(await ctx.mxFotoPaddock("original"),"data:image/jpeg;base64,YQ==");
  assert.equal(original,"original");assert.equal(salida.width,400);assert.equal(salida.height,300);
});

test("el showroom prioriza el último recorte sin modificar fotos originales", () => {
  const core=leer("mx-core.js"), ctx={Number}; crearContexto(ctx);
  vm.runInContext(core.slice(core.indexOf("function mxFotoHangar"),core.indexOf("function mxHangarHtml")),ctx);
  const moto={fotos:["original-1","original-2"],fotosRecortadas:["recorte-1","recorte-2"],fotoShowroomSlot:1};
  assert.equal(ctx.mxFotoHangar(moto),"recorte-2");
  moto.fotosRecortadas[1]=""; assert.equal(ctx.mxFotoHangar(moto),"original-2"); moto.fotosRecortadas[1]="recorte-2";
  moto.fotos[1]=""; assert.equal(ctx.mxFotoHangar(moto),"recorte-1");
  moto.fotosRecortadas=[]; assert.equal(ctx.mxFotoHangar(moto),"original-1");
});

test("la varita de firma se inicializa y registra el gesto de captura", () => {
  let handler;
  const cv={addEventListener:(name,fn)=>{if(name==="pointerdown")handler=fn;}};
  const ctx={mxGar:{_s:{}},document:{getElementById:()=>cv}};
  crearContexto(ctx); vm.runInContext(leer("mx-garaje-color.js"),ctx);
  ctx.mxGar._initColor();
  assert.equal(ctx.mxGar._s.CW,240); assert.equal(ctx.mxGar._s.CH,160); assert.equal(typeof handler,"function");
});

test("el historial muestra las vueltas antiguas sin inventar distancia y calcula las nuevas por tanda", () => {
  const codigo=leer("mx-tiempos.js"), ctx={Number,Array,Math,Date,_s:{motos:[{disc:"MX"}],idx:0},esc:String,fmt:n=>(n/1000).toFixed(2)+" s"};
  crearContexto(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function formatearMinutosSegundos("),core.indexOf("function hashTxt(")),ctx);
  const ficha=leer("mx-ficha.js");
  vm.runInContext(ficha.slice(ficha.indexOf("function mxColorVuelta("),ficha.indexOf("function mxPosterCabecera(")),ctx);
  vm.runInContext(ficha.slice(ficha.indexOf("function mxEstadisticasTanda("),ficha.indexOf("function mxGenerarTandaCanvas(")),ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("  function agruparVueltasDia"),codigo.indexOf("  Object.assign(mxGar,")),ctx);
  const dia={fecha:"30/11/2026",vtas:[12000,10000,11000,20000],tandas:[
    {desde:1,hasta:3,circuito:"Circuito A",metros:200,inicio:1796033700000,hora_inicio:{hhmm:"10:15",timestamp:1796033700000},fin:1796034480000,hora_fin:{hhmm:"10:28",timestamp:1796034480000}},
    {desde:3,hasta:4,circuito:"Circuito B",metros:100}
  ]};
  const html=ctx.renderHistorialDia(dia,0);
  assert.match(html,/tanda no registrada/); assert.match(html,/distancia del circuito no registrada/);
  assert.match(html,/Circuito A/); assert.match(html,/MEJOR/); assert.match(html,/\+00:01\.000/);
  assert.match(html,/10:15 → 10:28 · 13:00\.000/);assert.match(html,/heat-record/);assert.match(html,/hist-heat-legend/);
  assert.match(html,/hist-heat-badge/);assert.match(html,/V01/);assert.match(html,/Fallo &gt; 00:02\.000/);
  assert.match(html,/72\.0 km\/h/); assert.match(html,/65\.5 km\/h/); assert.match(html,/18\.0 km\/h/);
  assert.equal((html.match(/compartirTandaHistorial/g)||[]).length,3);
  const vacia={fecha:"30/11/2026",vtas:[12000],tandas:[
    {id:"con-vuelta",desde:0,hasta:1,circuito:"Circuito A",fin:1796034480000},
    {id:"sin-vueltas",desde:0,hasta:0,circuito:"Circuito B",fin:1796034480000}
  ]};
  const htmlVacia=ctx.renderHistorialDia(vacia,0);
  assert.match(htmlVacia,/Circuito B/);assert.match(htmlVacia,/Sin vueltas válidas/);
  assert.equal((htmlVacia.match(/compartirTandaHistorial/g)||[]).length,2);
  const notaDia={fecha:"30/11/2026",vtas:[],tandas:[{id:"nota",desde:0,hasta:0,circuito:"Circuito A",notasVoz:[{hora:"12:31",vuelta:1,texto:"Revisar <freno>"}]}]};
  ctx.esc=s=>String(s).replace(/</g,"&lt;").replace(/>/g,"&gt;");
  const htmlNotas=ctx.renderHistorialDia(notaDia,0);
  assert.match(htmlNotas,/12:31 · V1 · Revisar &lt;freno&gt;/);
  assert.match(htmlNotas,/Sin vueltas válidas/);
});
test("ranking mundial muestra vuelta y tiempo teórico con milésimas",async()=>{
  const codigo=leer("mx-index.js"),core=leer("mx-core.js"),elementos={filSupMun:{value:"MX"},ordMun:{value:"TEO"},listaMundial:{}};
  const ctx={Number,Math,String,Date,Object,console,_mundialConsulta:0,FB_ROOT:"/firebase",esIngles:false,disc:"MX",
    document:{getElementById:id=>elementos[id]},mxCabeceraTv:()=>"",mxPlacaTv:()=>"",esc:String,
    mxFirebaseCache:{leer:url=>Promise.resolve(url.includes("rankingMundial")?{a:{nombre:"Ana",disc:"MX",mejorMs:29480,teorico200Ms:74320}}:null)}};
  crearContexto(ctx);
  vm.runInContext(core.slice(core.indexOf("function formatearMinutosSegundos("),core.indexOf("function hashTxt(")),ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("function cargarMundial("),codigo.indexOf("function darLikePaddock(")),ctx);
  ctx.cargarMundial();await new Promise(r=>setImmediate(r));
  assert.match(elementos.listaMundial.innerHTML,/VR: 00:29\.480/);
  assert.match(elementos.listaMundial.innerHTML,/200m Teo: 01:14\.320/);
});

test("la tanda activa se bloquea y se habilita al caducar o finalizar", () => {
  const codigo=leer("mx-piloto.js"), inicio=codigo.indexOf("function tandaActualParaCompartir()");
  const monitor={id:"m",estado:"ACTIVO",modo:"ENTRENAMIENTO",inicio:1000,inicioCrono:1000,participantes:{ana:{situacion:"ACTIVO",tsUltimoPaso:2000,tiempos:[{ms:700}]}}};
  const ctx={console,modoDemo:false,comparativaGuardadaP:()=>null,comparativaActualP:()=>null,claveResultadoIndividual:()=>"individual",horaLocalTanda:ts=>ts?{hhmm:"10:00",timestamp:ts}:null,_soloIndividual:null,usarSalaAmistosa:()=>false,rootCache:{sala:{monitor},pilotos:{}},uid:"ana",circNom:"Circuito",circId:"c",
    ahoraSrv:()=>5000,mxMonitor:{maximoVuelta:()=>4000,limite:()=>0},performance:{now:()=>6000},localStorage:{getItem:()=>null},mxGar:{_s:{hist:[]}}};
  crearContexto(ctx);vm.runInContext(codigo.slice(inicio,codigo.indexOf("mxIngeniero.init(",inicio)),ctx);
  assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,true);
  monitor.participantes.ana.detencionTs=3000;
  assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
  assert.equal(ctx.tandaActualParaCompartir().fin,3000);
  delete monitor.participantes.ana.detencionTs;
  ctx.ahoraSrv=()=>6001;assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
  ctx.ahoraSrv=()=>5000;monitor.participantes.ana.vueltaInvalidada=true;assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
  monitor.participantes.ana.vueltaInvalidada=false;monitor.estado="FINALIZADO";assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
  ctx._soloIndividual={fase:"en_curso",ultimoPaso:2000,maxLapMs:3000,tiempos:[10000],fecha:1000};
  assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
  ctx._soloIndividual=null;monitor.estado="ACTIVO";monitor.participantes.ana.tsUltimoPaso=2500;
  ctx.localStorage.getItem=()=>JSON.stringify({fecha:1500,fin:3000,sessionId:"individual:1",tiempos:[]});
  assert.equal(ctx.tandaActualParaCompartir().id,"individual:1");
  assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
  monitor.participantes.ana.tsUltimoPaso=3500;
  assert.equal(ctx.tandaActualParaCompartir().id,"monitor:m");
  monitor.modo="NORMAL";monitor.participantes.ana.tsUltimoPaso=2500;
  assert.equal(ctx.tandaActualParaCompartir().id,"monitor:m");
});

test("el botón manual respeta el mínimo en entrenamiento y rodar solo",()=>{
  const codigo=leer("mx-piloto.js"),inicio=codigo.indexOf("function minimoManualP("),fin=codigo.indexOf("function manejarEventoAntena(",inicio);
  const elementos={lblDeltaVivo:{},estadoIndividual:{},tiemposIndividual:{}};
  let ahora=13999,pasos=0,guardados=0;
  const piloto={tsUltimoPaso:10000},sala={estado:"EN_CURSO",modoJuego:"ENTRENAMIENTO",minLapSec:4};
  const ctx={Number,Math,Promise,uid:"ana",rootCache:{sala,pilotos:{ana:piloto}},_soloIndividual:null,
    usarSalaAmistosa:()=>false,ahoraSrv:()=>ahora,performance:{now:()=>ahora},document:{getElementById:id=>elementos[id]},
    mxMonitor:{minimoVuelta:(sala,defecto)=>Math.max(defecto,(sala.minLapSec||0)*1000)},
    desbloquearAudioP(){},registrarVuelta(){pasos++;},guardarResultadoIndividual(){guardados++;},sincronizarHistorialIndividual(){},
    textoTiemposIndividual:()=>"tiempos",avisarPasoMetaP(){},registrarUsoMantenimientoP(){}};
  crearContexto(ctx);vm.runInContext(codigo.slice(inicio,fin),ctx);
  ctx.sumarVueltaManual();assert.equal(pasos,0);assert.match(elementos.lblDeltaVivo.textContent,/tiempo mínimo/);
  ahora=14000;ctx.sumarVueltaManual();assert.equal(pasos,1);
  ctx._soloIndividual={fase:"en_curso",ultimoPaso:10000,vueltas:0,tiempos:[],maxLapMs:60000};
  ahora=13999;ctx.sumarVueltaManual();assert.equal(ctx._soloIndividual.vueltas,0);
  ahora=14000;ctx.sumarVueltaManual();assert.equal(ctx._soloIndividual.vueltas,1);assert.equal(guardados,1);
  assert.equal(ctx._soloIndividual.tiempos[0].manual,true);
});
test("parar desde pista solicita el cierre compartido también en entrenamiento",async()=>{
  const codigo=leer("mx-piloto.js"),inicio=codigo.indexOf("function cerrarMonitorPiloto("),fin=codigo.indexOf("function cambioMenuAmistoso()",inicio);
  const elementos={btnFinalizarTandaP:{},vivoReloj:{},estadoMicroRadioP:{},lblDeltaVivo:{}};
  const sala={monitor:{id:"m",modo:"ENTRENAMIENTO",estado:"ACTIVO",participantes:{ana:{tiempos:[10000]}}}};
  let cierre;
  const ctx={Promise,console,uid:"ana",FB:"/circuito",_deteniendoTandaP:false,_soloIndividual:null,rootCache:{sala},
    usarSalaAmistosa:()=>false,motoActivaSnapshot:()=>({setup:{}}),
    document:{getElementById:id=>elementos[id]},
    mxMonitor:{finalizar:async(base,id,forzar)=>{cierre={base,id,forzar};return {cambiado:true,sala:{monitor:{...sala.monitor,cierreTs:123}},resultado:{cierrePendiente:true}};}},
    pintarSalaUI(){}};
  crearContexto(ctx);vm.runInContext(codigo.slice(inicio,fin),ctx);
  await ctx.finalizarTandaPiloto();
  assert.equal(cierre.id,"m");assert.equal(cierre.forzar,true);
  assert.equal(ctx.rootCache.sala.monitor.estado,"ACTIVO");
  assert.match(elementos.lblDeltaVivo.textContent,/60 segundos/);
});

test("las nuevas vueltas mantienen el formato anterior y guardan el rango y distancia de su tanda", () => {
  const hoy=new Date().toLocaleDateString("es-ES"), hist=[{fecha:hoy,vtas:[12000]}];
  const inicio=Date.now(),root={sala:{monitor:{id:"a",inicio,modo:"NORMAL"}},pilotos:{ana:{vueltas:1}}};
  const ctx={console,Date,Number,Array,Math,Promise,JSON,FB_ROOT:"/firebase",ahoraSrv:()=>1000,
    mxGar:{_setupTxt:()=>"",actualizarRango(){},_s:{hist,motos:[{vtas:0}],idx:0,cfg:{uid:"ana",circId:"c1",circNom:"Circuito",getNom:()=>"Ana",getRoot:()=>root,getCircMeta:()=>({metros:200,metrosConocidos:true,factor:1})}}},
    document:{getElementById:()=>({})},localStorage:{setItem(){}},fmt:String,fmtVoz:String,mxBeep(){},flashRecord(){},
    mxTransaccionFirebase:()=>Promise.resolve(true),
    fetch:()=>Promise.resolve({ok:true})
  };
  cargarTiempos(ctx);
  ctx.mxGar.procesarMiVuelta(11000,11000,[],"delta","bol");
  ctx.mxGar.procesarMiVuelta(10000,10000,[],"delta","bol");
  root.sala.monitor={id:"b",inicio:inicio+1000,modo:"NORMAL"};
  ctx.mxGar.procesarMiVuelta(15000,10000,[],"delta","bol");
  assert.deepEqual(hist[0].vtas,[12000,11000,10000,15000]);
  assert.deepEqual(Array.from(hist[0].tandas,x=>[x.desde,x.hasta,x.metros]),[[1,3,200],[3,4,200]]);
  assert.equal(hist[0].tandas[0].hora_inicio.timestamp,inicio);
  assert.deepEqual(hist[0].tandas[0].setup_snapshot,{});
});

test("sincroniza timestamps y setup congelado sin duplicar ni perder vueltas locales", () => {
  const hist=[],stored=[];
  const ctx={console,Date,Number,Array,Object,String,Math,JSON,localStorage:{setItem:(k,v)=>stored.push(JSON.parse(v))},
    ahoraSrv:()=>Date.now(),esc:String,fmt:String,FB_ROOT:"/firebase",mxGar:{_s:{hist,cfg:{uid:"ana",circId:"c1",circNom:"Circuito"},motos:[],idx:0}}};
  cargarTiempos(ctx);
  const inicio=Date.now(),setup={ficha:{ganancia:"45"}},meta={id:"amistosa:r:h",inicio,circuito:"Circuito",setup_snapshot:setup,moto:{modelo:"Losi",dorsal:"7"}};
  ctx.mxGar.sincronizarTandaLocal(meta,[10000,11000]);
  setup.ficha.ganancia="90";
  ctx.mxGar.sincronizarTandaLocal(meta,[10000,11000,10500]);
  assert.equal(hist.length,1);assert.deepEqual(Array.from(hist[0].vtas),[10000,11000,10500]);
  assert.deepEqual(JSON.parse(JSON.stringify(hist[0].tandas[0].setup_snapshot)),{ficha:{ganancia:"45"}});
  assert.equal(hist[0].tandas[0].hora_inicio.timestamp,inicio);
  ctx.mxGar.finalizarTandaLocal(meta.id,inicio+780000);
  assert.equal(hist[0].tandas[0].hora_fin.timestamp,inicio+780000);
  assert.equal(stored.length,3);
});

test("una tanda de otra categoría se actualiza sin modificar el historial activo", () => {
  const hist=[{fecha:"01/01/2026",vtas:[9000],tandas:[]}],almacen={};
  const ctx={console,Date,Number,Array,Object,String,Math,JSON,
    localStorage:{getItem:k=>almacen[k]||null,setItem:(k,v)=>{almacen[k]=v;}},
    ahoraSrv:()=>Date.now(),esc:String,fmt:String,FB_ROOT:"/firebase",
    mxGar:{claveHistorial:disc=>"hist_"+(disc||"SM"),_s:{hist,cfg:{uid:"ana",circId:"c1",circNom:"Circuito"},motos:[{disc:"SM"}],idx:0}}};
  cargarTiempos(ctx);
  const meta={id:"monitor:mx",inicio:Date.now(),moto:{disc:"MX"}};
  ctx.mxGar.sincronizarTandaLocal(meta,[11000,12000]);
  ctx.mxGar.sincronizarTandaLocal(meta,[11000,12000,13000]);
  assert.deepEqual(hist,[{fecha:"01/01/2026",vtas:[9000],tandas:[]}]);
  assert.deepEqual(JSON.parse(almacen.hist_MX)[0].vtas,[11000,12000,13000]);
  assert.equal(almacen.hist_SM,undefined);
});

test("la sincronización no marca como conflicto una tanda equivalente con formato de vuelta antiguo", async () => {
  const estado={textContent:""},meta={
    id:"monitor:rally",circId:"c1",circuito:"Circuito",inicio:1000,fin:0,metros:null,
    moto:{modelo:"Rally RC",dorsal:"7",disc:"RALLY"},setup_snapshot:null
  };
  let actual={meta:{setup_snapshot:null,moto:{disc:"RALLY",dorsal:"7",modelo:"Rally RC"},metros:null,fin:0,inicio:1000,circuito:"Circuito",circId:"c1",id:"monitor:rally"},
    vueltas:[10000,11000],actualizadoTs:1},escrituras=0;
  const ctx={console,Date,Number,Array,Object,String,Math,Promise,JSON,FB_ROOT:"/firebase",
    document:{getElementById:id=>id==="estadoCategoriasP"?estado:null},
    localStorage:{getItem:()=>null,setItem(){}},
    fbJson:()=>Promise.resolve({}),
    mxTransaccionFirebase:(ruta,modificar)=>{
      const nuevo=modificar(actual);
      if(nuevo!==undefined){actual=nuevo;escrituras++;}
      return Promise.resolve(nuevo!==undefined);
    }};
  crearContexto(ctx);
  vm.runInContext(leer("mx-garaje.js"),ctx);
  ctx.mxGar._s.cfg={uid:"ana",circId:"c1",circNom:"Circuito",demo:false};
  ctx.mxGar._s.motos=[{disc:"RALLY"}];
  await ctx.mxGar.cargarCategoriasNube();
  ctx.mxGar.sincronizarTandaNube(meta,[10000,{ms:11000,incidente:"",manual:false,fueraTiempo:false,invalidada:false}],"RALLY");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(escrituras,0);
  assert.doesNotMatch(estado.textContent,/Tanda sin sincronizar/);
});

test("el marcador global borra historial local obsoleto antes de cargar tandas",async()=>{
  const almacen={
    mxp_hist_ana:JSON.stringify([{vtas:[9000],tandas:[]}]),
    mxp_hist_ana_MX:JSON.stringify([{vtas:[10000],tandas:[]}]),
    mxp_hist_ana_categorias_v1:"1",
    mxp_gar_ana:JSON.stringify([{modelo:"Losi"}])
  };
  const localStorage={
    getItem:k=>Object.prototype.hasOwnProperty.call(almacen,k)?almacen[k]:null,
    setItem:(k,v)=>{almacen[k]=v;},
    removeItem:k=>{delete almacen[k];},
    get length(){return Object.keys(almacen).length;},
    key:i=>Object.keys(almacen)[i]||null
  };
  const ctx={console,Date,Number,Array,Object,String,Math,Promise,JSON,localStorage,FB_ROOT:"/firebase",
    document:{getElementById:()=>null},fbJson:url=>Promise.resolve(url.includes("tandasResetTs.json")?200:null)};
  crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
  ctx.mxGar._s.cfg={uid:"ana",circId:"c1",circNom:"Circuito",demo:false};
  ctx.mxGar._s.motos=[{disc:"RALLY"}];
  ctx.mxGar._s.hist=[{vtas:[9000],tandas:[]}];
  await ctx.mxGar.cargarCategoriasNube();
  assert.equal(almacen.mxp_hist_ana,undefined);
  assert.equal(almacen.mxp_hist_ana_MX,undefined);
  assert.equal(almacen.mxp_hist_ana_categorias_v1,undefined);
  assert.equal(almacen.mxp_tandas_reset_ana,"200");
  assert.ok(almacen.mxp_gar_ana);
  assert.equal(ctx.mxGar._s.hist.length,0);
});

test("reintenta guardar el historial tras un fallo de almacenamiento", () => {
  let falla=true,guardados=0;
  const ctx={console,Date,Number,Array,Object,String,Math,JSON,localStorage:{setItem(){if(falla)throw Error("almacenamiento lleno");guardados++;}},
    ahoraSrv:()=>1000,esc:String,fmt:String,FB_ROOT:"/firebase",mxGar:{_s:{hist:[],cfg:{uid:"ana",circId:"c1",circNom:"Circuito"},motos:[],idx:0}}};
  cargarTiempos(ctx);
  const meta={id:"individual:1",inicio:1000,fin:2000};
  assert.throws(()=>ctx.mxGar.sincronizarTandaLocal(meta,[]),/almacenamiento lleno/);
  falla=false;ctx.mxGar.sincronizarTandaLocal(meta,[]);
  assert.equal(guardados,1);
});
test("al cerrar una tanda congela la comparativa y conserva su hora de parada",()=>{
  const hist=[],ctx={console,Date,Number,Array,Object,String,Math,JSON,localStorage:{setItem(){}},
    ahoraSrv:()=>Date.now(),esc:String,fmt:String,FB_ROOT:"/firebase",mxGar:{_s:{hist,cfg:{uid:"ana",circId:"c1",circNom:"Circuito"},motos:[],idx:0}}};
  cargarTiempos(ctx);
  const inicio=Date.now(),meta={id:"monitor:x",inicio,comparativa:{resumen:"comparación al cerrar"}};
  ctx.mxGar.sincronizarTandaLocal(meta,[10000]);meta.fin=inicio+30000;ctx.mxGar.sincronizarTandaLocal(meta,[10000]);
  meta.comparativa.resumen="comparación posterior";ctx.mxGar.sincronizarTandaLocal(meta,[10000]);
  ctx.mxGar.finalizarTandaLocal(meta.id,inicio+60000);
  assert.equal(hist[0].tandas[0].comparativa.resumen,"comparación al cerrar");
  assert.equal(hist[0].tandas[0].fin,inicio+30000);
});

test("el historial conserva las vueltas con incidentes y guarda sus marcas por separado",()=>{
  const hist=[],stored=[];
  const ctx={console,Date,Number,Array,Object,String,Math,JSON,localStorage:{setItem:(k,v)=>stored.push(JSON.parse(v))},
    ahoraSrv:()=>Date.now(),esc:String,fmt:String,FB_ROOT:"/firebase",mxGar:{_s:{hist,cfg:{uid:"ana",circId:"c1",circNom:"Circuito"},motos:[],idx:0}}};
  cargarTiempos(ctx);
  const meta={id:"monitor:m",inicio:Date.now()};
  ctx.mxGar.sincronizarTandaLocal(meta,[{ms:10000,incidente:"caida"},{ms:11000},{ms:12000,manual:true}]);
  assert.deepEqual(Array.from(hist[0].vtas),[10000,11000,12000]);
  assert.deepEqual(Array.from(hist[0].tandas[0].incidentes),["caida","",""]);
  ctx.mxGar.sincronizarTandaLocal(meta,[{ms:10000,incidente:"trafico"},{ms:11000}]);
  assert.deepEqual(Array.from(stored.at(-1)[0].tandas[0].incidentes),["trafico",""]);
});
test("las notas se asocian a la tanda sin alterar vueltas y no se duplican al sincronizar",()=>{
  const hist=[],almacen={};
  const ctx={console,Date,Number,Array,Object,String,Math,JSON,localStorage:{setItem:(k,v)=>almacen[k]=v},
    ahoraSrv:()=>Date.now(),esc:String,fmt:String,FB_ROOT:"/firebase",mxGar:{_s:{hist,cfg:{uid:"ana",circId:"c1",circNom:"Circuito"},motos:[],idx:0}}};
  cargarTiempos(ctx);
  const meta={id:"monitor:x",inicio:Date.now()},nota={id:"n1",texto:"Revisar freno",hora:"12:30",fecha:"30/11/2026",vuelta:2};
  ctx.mxGar.agregarNotaTanda(meta,nota);ctx.mxGar.agregarNotaTanda(meta,nota);
  ctx.mxGar.sincronizarTandaLocal(meta,[10000,11000]);
  assert.deepEqual(Array.from(hist[0].vtas),[10000,11000]);
  assert.equal(hist[0].tandas[0].notasVoz.length,1);
  assert.equal(JSON.parse(almacen.mxp_hist_ana)[0].tandas[0].notasVoz[0].texto,"Revisar freno");
});
test("una tanda vacía con notas no se desplaza al añadir vueltas a otra tanda posterior",()=>{
  const hist=[],ctx={console,Date,Number,Array,Object,String,Math,JSON,localStorage:{setItem(){}},
    ahoraSrv:()=>Date.now(),esc:String,fmt:String,FB_ROOT:"/firebase",mxGar:{_s:{hist,cfg:{uid:"ana",circId:"c1",circNom:"Circuito"},motos:[],idx:0}}};
  cargarTiempos(ctx);
  const inicio=Date.now(),primera={id:"primera",inicio},segunda={id:"segunda",inicio:inicio+1000};
  ctx.mxGar.agregarNotaTanda(primera,{id:"n1",texto:"Primera"});

  test("telemetría BLE migra a IndexedDB y el historial local conserva las vueltas sin el bloque pesado",async()=>{
    const registros=new Map(),almacen={},telemetria={muestrasCron:[[1,2]],trazadaCron:[{lat:3,lon:4}]};
    const db={
      objectStoreNames:{contains:()=>true},
      transaction:function(){
        const tx={};
        tx.objectStore=function(){
          return {
            put:function(registro){return solicitar(function(){registros.set(registro.key,registro);return registro.key;});},
            get:function(clave){return solicitar(function(){return registros.get(clave);});}
          };
        };
        function solicitar(accion){
          const request={};
          Promise.resolve().then(function(){
            try{request.result=accion();if(request.onsuccess)request.onsuccess();if(tx.oncomplete)tx.oncomplete();}
            catch(err){request.error=err;if(request.onerror)request.onerror();if(tx.onerror)tx.onerror();}
          });
          return request;
        }
        return tx;
      }
    };
    const indexedDB={open:function(){
      const request={result:db};
      setImmediate(function(){if(request.onupgradeneeded)request.onupgradeneeded();if(request.onsuccess)request.onsuccess();});
      return request;
    }};
    const ctx={console,Promise,JSON,localStorage:{setItem:(k,v)=>{almacen[k]=v;},getItem:k=>almacen[k]||null},
      window:{indexedDB}};
    crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
    ctx.mxGar._s.cfg={uid:"ana",circId:"c1",demo:false};
    const meta={id:"monitor:t",circId:"c1",moto:{disc:"MX"}};
    await ctx.mxGar.guardarTelemetriaHistorial(meta,telemetria,"MX");
    const historial=[{fecha:"14/12/2026",vtas:[9000],tandas:[{id:meta.id,circId:"c1",moto:{disc:"MX"},telemetriaBLE:telemetria}]}];
    ctx.mxGar.guardarHistorialLocal(historial,"mxp_hist_ana_MX");
    assert.equal(JSON.parse(almacen.mxp_hist_ana_MX)[0].vtas[0],9000);
    assert.equal(JSON.parse(almacen.mxp_hist_ana_MX)[0].tandas[0].telemetriaBLE,undefined);
    assert.equal(historial[0].tandas[0].telemetriaBLE,telemetria);
    const cargado=[{tandas:[{id:meta.id,circId:"c1",moto:{disc:"MX"}}]}];
    await ctx.mxGar.hidratarTelemetriaHistorial(cargado,"MX");
    assert.deepEqual(JSON.parse(JSON.stringify(cargado[0].tandas[0].telemetriaBLE)),telemetria);
  });
  ctx.mxGar.agregarNotaTanda(segunda,{id:"n2",texto:"Segunda"});
  ctx.mxGar.sincronizarTandaLocal(segunda,[10000]);
  assert.equal(hist[0].tandas[0].desde,0);assert.equal(hist[0].tandas[0].hasta,0);
  assert.equal(hist[0].tandas[1].desde,0);assert.equal(hist[0].tandas[1].hasta,1);
});
test("la migración elimina la copia histórica duplicada tras conservar las vueltas por categoría",async()=>{
  const telemetria={muestrasCron:[[1,2]],trazadaCron:[{lat:3,lon:4}]},registros=new Map();
  const almacen={
    mxp_hist_ana:JSON.stringify([{fecha:"14/12/2026",vtas:[9000],tandas:[{
      id:"t1",circId:"c1",desde:0,hasta:1,moto:{disc:"MX"},telemetriaBLE:telemetria
    }]}])
  };
  const localStorage={
    getItem:k=>Object.prototype.hasOwnProperty.call(almacen,k)?almacen[k]:null,
    setItem:(k,v)=>{almacen[k]=v;},
    removeItem:k=>{delete almacen[k];},
    get length(){return Object.keys(almacen).length;},
    key:i=>Object.keys(almacen)[i]||null
  };
  const db={
    objectStoreNames:{contains:()=>true},
    transaction:function(){
      const tx={};
      tx.objectStore=function(){
        return {
          put:function(registro){return solicitar(function(){registros.set(registro.key,registro);return registro.key;});},
          get:function(clave){return solicitar(function(){return registros.get(clave);});}
        };
      };
      function solicitar(accion){
        const request={};
        Promise.resolve().then(function(){
          try{request.result=accion();if(request.onsuccess)request.onsuccess();if(tx.oncomplete)tx.oncomplete();}
          catch(err){request.error=err;if(request.onerror)request.onerror();if(tx.onerror)tx.onerror();}
        });
        return request;
      }
      return tx;
    }
  };
  const indexedDB={open:function(){
    const request={result:db};
    setImmediate(function(){if(request.onupgradeneeded)request.onupgradeneeded();if(request.onsuccess)request.onsuccess();});
    return request;
  }};
  const ctx={console,Date,Number,Array,Object,String,Math,Promise,JSON,localStorage,
    document:{getElementById:()=>null,createElement:()=>({}),body:{appendChild(){}}},window:{indexedDB},
    mxFichaSeleccionar(){},migrarReglajesLosi:m=>m};
  crearContexto(ctx);
  vm.runInContext(leer("mx-garaje.js"),ctx);
  ctx.mxGar.actualizarRango=()=>{};
  ctx.mxGar.pintarGaraje=()=>{};
  ctx.mxGar.init({uid:"ana",circId:"c1",circNom:"Circuito",demo:false,categoriaInicial:"MX"});
  await ctx.mxGar.esperarHistorialTelemetria();
  assert.equal(almacen.mxp_hist_ana,undefined);
  assert.deepEqual(JSON.parse(almacen.mxp_hist_ana_MX)[0].vtas,[9000]);
  assert.equal(JSON.parse(almacen.mxp_hist_ana_MX)[0].tandas[0].telemetriaBLE,undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.mxGar._s.hist[0].tandas[0].telemetriaBLE)),telemetria);
});
function entornoNotasVoz(){
  const datos={},asociadas=[],p={fase:"en_curso",hora_inicio:Date.now(),vueltas:2,sessionId:"individual:1"},estado={solo:true,id:p.sessionId,piloto:p,sala:{}};
  let fallaGlobal=false,fallaHistorial=false;
  const c={console,Date,Number,Math,JSON,String,Array,uid:"ana",circId:"c1",circNom:"Circuito",circMeta:{metrosConocidos:false},
    _tabAct:"garaje",_lipoBoxesP:null,nombreIngenieroP:"Yiyi",
    radioContextoP:()=>estado,ingenieroEnPistaP:()=>true,cargarAliasIngenieroP:()=>[],
    localStorage:{getItem:k=>datos[k]||null,setItem:(k,v)=>{if(fallaGlobal)throw Error("sin espacio");datos[k]=v;}},
    mxGar:{agregarNotaTanda:(m,n)=>{if(fallaHistorial)throw Error("historial lleno");asociadas.push({m,n});}}};
  vm.createContext(c);vm.runInContext(leer("mx-radio.js"),c);
  const codigo=leer("mx-piloto.js");vm.runInContext(codigo.slice(codigo.indexOf("function cargarNotasVozP()"),codigo.indexOf("function sincronizarHistorialIndividual(")),c);
  return {c,datos,asociadas,estado,p,setFallaGlobal:v=>fallaGlobal=v,setFallaHistorial:v=>fallaHistorial=v};
}
test("bloc de voz guarda fecha, hora y vuelta y lee solo notas del piloto de hoy",()=>{
  const e=entornoNotasVoz();
  assert.equal(e.c.guardarNotaVozP("Revisar freno delantero"),"Nota guardada.");
  const notas=JSON.parse(e.datos.notasVozPiloto),n=notas[0];
  assert.equal(n.texto,"Revisar freno delantero");assert.equal(n.vuelta,3);assert.equal(n.tanda.id,"individual:1");
  assert.match(n.hora,/^\d{2}:\d{2}$/);assert.equal(e.asociadas.length,1);
  notas.push({...n,uid:"otra",texto:"Nota ajena"},{...n,fecha:"01/01/2000",texto:"Nota antigua"});
  e.datos.notasVozPiloto=JSON.stringify(notas);
  assert.match(e.c.leerNotasVozP(),/Revisar freno delantero/);assert.doesNotMatch(e.c.leerNotasVozP(),/Nota ajena|Nota antigua/);
  e.c._tabAct="sala";assert.match(e.c.leerNotasVozP(),/entra en boxes/);
  e.c._lipoBoxesP={id:"individual:1",vueltas:2};assert.match(e.c.leerNotasVozP(),/Revisar freno delantero/);
  e.p.vueltas=3;assert.match(e.c.leerNotasVozP(),/entra en boxes/);
});
test("bloc conserva la nota y reintenta si falla la asociación al historial",()=>{
  const e=entornoNotasVoz();e.setFallaHistorial(true);
  assert.throws(()=>e.c.guardarNotaVozP("Revisar cadena"),/guardó en el bloc.*reintentará/);
  assert.equal(JSON.parse(e.datos.notasVozPiloto)[0].texto,"Revisar cadena");
  e.setFallaHistorial(false);e.c.reconciliarNotasVozP();assert.equal(e.asociadas.length,1);
  e.setFallaGlobal(true);assert.throws(()=>e.c.guardarNotaVozP("Freno"),/No se pudo guardar/);
  assert.equal(e.asociadas.length,1);
});
test("una nota fuera de tanda queda en el bloc sin asociarse a otra sesión",()=>{
  const e=entornoNotasVoz();e.p.fase="finalizada";
  e.c.guardarNotaVozP("Revisar moto");
  const n=JSON.parse(e.datos.notasVozPiloto)[0];
  assert.equal(n.vuelta,null);assert.equal(n.tanda,null);
  e.c.reconciliarNotasVozP();assert.equal(e.asociadas.length,0);
});
test("el ingeniero admite notas habladas con y sin palabra de activación",()=>{
  const e=entornoNotasVoz();
  assert.equal(e.c.procesarNotaIngenieroP("Yiyi anota revisar batería").texto,"Nota guardada.");
  assert.equal(e.c.procesarNotaIngenieroP("apunta fijar tornillo").texto,"Nota guardada.");
  assert.match(e.c.procesarNotaIngenieroP("lee mis notas").texto,/revisar batería.*fijar tornillo/);
  assert.equal(e.c.procesarNotaIngenieroP("recomienda neumáticos"),null);
});

test("mantenimiento cuenta vueltas una vez por sesión y reinicia piezas independientemente",()=>{
  const elementos={infoDesgasteGar:{},notaMantenimiento_cadena:{value:"Cadena nueva"}}, datos={};
  const ctx={console,JSON,Number,Array,Object,String,Math,Date,Promise,esc:String,alert(){},
    document:{getElementById:id=>elementos[id]||null},localStorage:{setItem:(k,v)=>datos[k]=v}};
  crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
  const moto={vtas:12};ctx.mxGar._s.motos=[moto];ctx.mxGar._s.cfg={uid:"ana"};
  ctx.mxGar.registrarUsoMantenimiento("tanda",0);
  ctx.mxGar.registrarUsoMantenimiento("tanda",3);
  ctx.mxGar.registrarUsoMantenimiento("tanda",3);
  assert.equal(moto.mantenimiento.total,15);
  ctx.mxGar.revisarMantenimiento("cadena");
  assert.equal(moto.mantenimiento.componentes.cadena.desde,15);
  assert.equal(moto.mantenimiento.componentes.cadena.nota,"Cadena nueva");
  assert.match(elementos.infoDesgasteGar.innerHTML,/Cadena nueva/);
  ctx.mxGar.registrarUsoMantenimiento("tanda",5);
  ctx.mxGar.revisarMantenimiento("freno","Pastillas");
  assert.equal(moto.mantenimiento.total,17);
  assert.equal(moto.mantenimiento.componentes.cadena.desde,15);
  assert.equal(moto.mantenimiento.componentes.freno.desde,17);
  ctx.mxGar.revisarMantenimiento("todos","");
  assert.ok(Object.values(moto.mantenimiento.componentes).every(c=>c.desde===17 && c.fecha>0));
  assert.equal(moto.mantenimiento.componentes.cadena.nota,"Cadena nueva");
  assert.equal(moto.mantenimiento.componentes.freno.nota,"Pastillas");
  assert.equal(JSON.parse(datos.mxp_gar_ana)[0].mantenimiento.total,17);
  const otra={vtas:4};ctx.mxGar._s.motos.push(otra);ctx.mxGar._s.idx=1;
  ctx.mxGar.registrarUsoMantenimiento("tanda",5);
  ctx.mxGar.registrarUsoMantenimiento("tanda",6);
  assert.equal(otra.mantenimiento.total,5);
  assert.equal(moto.mantenimiento.total,17);
});
test("las caídas de mantenimiento son idempotentes y quedan asociadas a la moto activa",()=>{
  const datos={},ctx={console,JSON,Number,Array,Object,String,Math,Date,Promise,esc:String,alert(){},
    document:{getElementById:()=>null},localStorage:{setItem:(k,v)=>datos[k]=v}};
  crearContexto(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
  const primera={vtas:0},segunda={vtas:0};ctx.mxGar._s.motos=[primera,segunda];ctx.mxGar._s.cfg={uid:"ana"};
  ctx.mxGar.registrarCaidasMantenimiento("tanda",0);
  ctx.mxGar.registrarCaidasMantenimiento("tanda",1);
  ctx.mxGar.registrarCaidasMantenimiento("tanda",1);
  ctx.mxGar._s.idx=1;ctx.mxGar.registrarCaidasMantenimiento("tanda",1);
  ctx.mxGar.registrarCaidasMantenimiento("tanda",2);
  assert.equal(primera.mantenimiento.caidas,1);assert.equal(segunda.mantenimiento.caidas,1);
  assert.equal(JSON.parse(datos.mxp_gar_ana)[1].mantenimiento.caidas,1);
});
test("la pizarra prioriza la revisión LiPo sin afirmar que mide la carga",()=>{
  const codigo=leer("mx-piloto.js"),board={hidden:true,textContent:""};
  const ctx={document:{getElementById:()=>board},_lipoP:{ms:0},esNitroP:()=>false,setTimeout:()=>1,clearTimeout(){}};
  crearContexto(ctx);
  vm.runInContext(codigo.slice(codigo.indexOf("var _pitBoardTimerP="),codigo.indexOf("function esRecordTandaP(")),ctx);
  ctx.mostrarPitBoardP(true,3);assert.match(board.textContent,/RÉCORD/);
  ctx._lipoP.ms=600000;ctx.mostrarPitBoardP(true,4);
  assert.match(board.textContent,/REVISAR LIPO/);assert.doesNotMatch(board.textContent,/LIPO BAJA/);
  assert.equal(board.hidden,false);
});

test("LiPo cuenta solo pista visible, pausa en boxes y persiste el reset",()=>{
  const codigo=leer("mx-piloto.js"), almacen={},dichos=[],elementos={estadoLipoP:{},barLipoP:{style:{}},lblLipoP:{}};
  let ahora=0,rodando=true,falla=false;
  const piloto={vueltas:0,tsUltimoPaso:0},ctx={console,Number,Math,JSON,uid:"ana",miNom:"Ana",vozP:true,_bateriasListasP:false,mxGar:{_s:{motos:[{disc:"MX"}],idx:0}},document:{visibilityState:"visible",getElementById:id=>elementos[id]},
    performance:{now:()=>ahora},localStorage:{getItem:k=>almacen[k]||null,setItem:(k,v)=>{if(falla)throw Error("sin espacio");almacen[k]=v;}},
    _soloIndividual:null,_tabAct:"showroom",_lipoActivoP:false,_lipoMarcaP:0,_lipoUltimaSesionP:"",_lipoUltimasVueltasP:0,_lipoUltimoGuardadoP:0,_lipoBoxesP:null,_lipoUltimoPasoP:"",_lipoFinVentanaP:0,_pilotoCerrandoP:false,
    _lipoP:{ms:0,vueltas:0,avisada:false},avisoLipoP:false,radioContextoP:()=>({id:"tanda",piloto,sala:{tsInicio:1}}),ingenieroEnPistaP:()=>rodando,ahoraSrv:()=>ahora,
    mxHablar:t=>dichos.push(t),radioResponderP:t=>dichos.push(t),formatearMinutosSegundos:String};
  crearContexto(ctx);vm.runInContext(codigo.slice(codigo.indexOf("function getTratoPiloto()"),codigo.indexOf("var ultimoUsoNombreMs")),ctx);
  ctx.actualizarLipoP();ahora=800000;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,0);assert.equal(dichos.length,0);
  ctx._tabAct="sala";ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,0);
  piloto.tsUltimoPaso=ahora;ctx.actualizarLipoP();
  ahora+=60000;piloto.tsUltimoPaso=ahora;piloto.vueltas=1;ctx.actualizarLipoP();
  assert.equal(ctx._lipoP.ms,60000);assert.equal(ctx._lipoP.vueltas,1);
  ctx.marcarBoxesLipoP({id:"tanda",piloto});assert.equal(ctx._lipoBoxesP.vueltas,piloto.vueltas);
  ahora+=500000;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,60000);
  piloto.vueltas=2;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,60000);
  piloto.tsUltimoPaso=ahora;ctx.actualizarLipoP();ahora+=30000;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,90000);
  ctx._lipoP.ms=719000;ahora+=1000;ctx.actualizarLipoP();
  assert.equal(ctx._lipoP.ms,720000);assert.equal(dichos.filter(t=>/12 minutos/.test(t)).length,1);
  ctx.document.visibilityState="hidden";ctx.actualizarLipoP();ahora+=500000;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,720000);
  falla=true;assert.equal(ctx.reiniciarLipoP(),false);assert.equal(ctx._lipoP.ms,720000);
  assert.match(elementos.estadoLipoP.textContent,/No se pudo guardar/);falla=false;
  assert.equal(ctx.reiniciarLipoP(),true);assert.equal(ctx._lipoP.ms,0);assert.equal(ctx._lipoP.vueltas,0);
  assert.equal(JSON.parse(almacen.mxp_lipo_ana).avisada,false);assert.match(dichos.at(-1),/Batería reiniciada a cero/);
});
test("LiPo de Modo Solo empieza al dar salida y se detiene al cerrar la tanda",()=>{
  const codigo=leer("mx-piloto.js"),elementos={estadoLipoP:{},barLipoP:{style:{}},lblLipoP:{}};
  let ahora=0,rodando=true;
  const solo={fase:"valla",hora_inicio:0,ultimoPaso:0},piloto={vueltas:0},ctx={console,Number,Math,JSON,uid:"ana",miNom:"Ana",vozP:false,_bateriasListasP:false,mxGar:{_s:{motos:[{disc:"MX"}],idx:0}},
    document:{visibilityState:"visible",getElementById:id=>elementos[id]},performance:{now:()=>ahora},
    localStorage:{getItem:()=>null,setItem(){}},_soloIndividual:solo,_tabAct:"sala",_lipoActivoP:false,_lipoMarcaP:0,_lipoUltimoPasoP:"",_lipoFinVentanaP:0,
    _lipoUltimaSesionP:"",_lipoUltimasVueltasP:0,_lipoUltimoGuardadoP:0,_lipoBoxesP:null,_pilotoCerrandoP:false,
    _lipoP:{ms:0,vueltas:0,avisada:false},radioContextoP:()=>({solo:true,id:"solo",piloto:solo}),ingenieroEnPistaP:()=>rodando,ahoraSrv:()=>ahora,
    mxHablar(){},radioResponderP(){},formatearMinutosSegundos:String};
  crearContexto(ctx);vm.runInContext(codigo.slice(codigo.indexOf("function getTratoPiloto()"),codigo.indexOf("var ultimoUsoNombreMs")),ctx);
  ctx.actualizarLipoP();ahora=600000;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,0);
  solo.fase="en_curso";solo.hora_inicio=ahora;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,0);
  solo.ultimoPaso=ahora;ctx.actualizarLipoP();
  ahora+=5000;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,5000);
  ahora+=2000;ctx.actualizarLipoP();ctx._soloIndividual=null;rodando=false;ctx.actualizarLipoP();
  ahora+=600000;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,7000);
});
test("LiPo deja de sumar exactamente al cumplir dos minutos desde el último paso",()=>{
  const codigo=leer("mx-piloto.js"),elementos={estadoLipoP:{},barLipoP:{style:{}},lblLipoP:{}};
  let ahora=5000;const piloto={vueltas:0,tsUltimoPaso:ahora},ctx={console,Number,Math,JSON,uid:"ana",miNom:"Ana",vozP:false,_bateriasListasP:false,mxGar:{_s:{motos:[{disc:"MX"}],idx:0}},
    document:{visibilityState:"visible",getElementById:id=>elementos[id]},performance:{now:()=>ahora},
    localStorage:{getItem:()=>null,setItem(){}},_soloIndividual:null,_tabAct:"sala",_lipoActivoP:false,_lipoMarcaP:0,
    _lipoUltimoPasoP:"",_lipoFinVentanaP:0,_lipoUltimaSesionP:"",_lipoUltimasVueltasP:0,_lipoUltimoGuardadoP:0,
    _lipoBoxesP:null,_pilotoCerrandoP:false,_lipoP:{ms:0,vueltas:0,avisada:false},
    radioContextoP:()=>({id:"tanda",piloto,sala:{tsInicio:1}}),ingenieroEnPistaP:()=>true,ahoraSrv:()=>ahora,
    mxHablar(){},radioResponderP(){},formatearMinutosSegundos:String};
  crearContexto(ctx);vm.runInContext(codigo.slice(codigo.indexOf("function getTratoPiloto()"),codigo.indexOf("var ultimoUsoNombreMs")),ctx);
  ctx.actualizarLipoP();ahora+=120001;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,120000);
  ahora+=300000;ctx.actualizarLipoP();assert.equal(ctx._lipoP.ms,120000);assert.equal(ctx._lipoActivoP,false);
});
test("clasificación conjunta usa solo intervalos solapados y no altera los originales",async()=>{
  const inicio=new Date(2026,0,2,12,0,0).getTime(),dato={
    ana:{a:{sessionId:"a",nombre:"Ana",inicio,fin:inicio+600000,tiempos:[10000,11000,{ms:5000,manual:true}]}},
    luis:{b:{sessionId:"b",nombre:"Luis",inicio:inicio+300000,fin:inicio+720000,tiempos:[9000,12000]}},
    carlos:{c:{sessionId:"c",nombre:"Carlos",inicio:inicio+360000,fin:inicio+500000,tiempos:[12000,13000,14000]}},
    rosa:{d:{sessionId:"d",nombre:"Rosa",inicio:inicio+900000,fin:inicio+1200000,tiempos:[8000,9000]}}
  },original=JSON.stringify(dato),resultado={innerHTML:"",textContent:""},boton={disabled:false};
  const ctx={console,Date,Number,Array,Object,String,Math,JSON,Promise,fetch:async()=>({ok:true,json:async()=>dato}),
    localStorage:{setItem(){}},document:{getElementById:id=>id==="resultadoTandasCoincidentes"?resultado:id==="btnUnirTandasCoincidentes"?boton:null},
    ahoraSrv:()=>inicio,esc:String,fmt:n=>String(n),FB_ROOT:"/firebase",
    mxGar:{_s:{hist:[],cfg:{uid:"ana",circId:"c1",circNom:"Circuito",fbCirc:"/circuito"}}}};
  crearContexto(ctx);vm.runInContext(leer("mx-tiempos.js"),ctx);
  assert.equal(await ctx.mxGar.unirTandasCoincidentes(),true);
  assert.ok(resultado.innerHTML.indexOf("Carlos")<resultado.innerHTML.indexOf("Luis"));
  assert.ok(resultado.innerHTML.indexOf("Luis")<resultado.innerHTML.indexOf("Ana"));
  assert.doesNotMatch(resultado.innerHTML,/Rosa/);
  assert.match(resultado.innerHTML,/los registros individuales no se modifican/);
  assert.equal(JSON.stringify(dato),original);assert.equal(boton.disabled,false);
});
