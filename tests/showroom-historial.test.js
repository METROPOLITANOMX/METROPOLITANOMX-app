"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");

test("el acabado limpia halos, añade margen incluso en bordes y limita el ancho", () => {
  const raw=new Uint8ClampedArray(1200*4);
  raw[3]=24; raw[4*1+3]=255; raw[4*1199+3]=255;
  let limpiado, salida;
  const source={width:1200,height:1,getContext:()=>({getImageData:()=>({data:raw}),putImageData:i=>{limpiado=i.data;}})};
  const ctx={document:{createElement:()=>salida={width:0,height:0,getContext:()=>({drawImage(){},getImageData:()=>({data:new Uint8ClampedArray(salida.width*salida.height*4)}),putImageData(){}}),toDataURL:()=>"png"}},Uint8ClampedArray,Math,Error};
  vm.createContext(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
  assert.equal(ctx.mxAcabadoFoto(source,true),"png");
  assert.equal(limpiado[3],0); assert.equal(limpiado[7],255);
  assert.equal(salida.width,950); assert.ok(salida.height>1);
  raw.fill(0); assert.throws(()=>ctx.mxAcabadoFoto(source,true),/No queda imagen visible/);
});

test("cámara y galería guardan la misma ranura sin perder el original, y el pincel se deshace", () => {
  let guardado, restauraciones=0, borrados=0;
  const ctx2d={drawImage(){},getImageData:()=>({data:new Uint8ClampedArray(400*4)}),putImageData(){restauraciones++;},save(){},restore(){},beginPath(){},arc(){},fill(){borrados++;},moveTo(){},lineTo(){},stroke(){}};
  const canvas={width:20,height:20,getContext:()=>ctx2d,getBoundingClientRect:()=>({left:0,top:0,width:20,height:20}),setPointerCapture(){}};
  const elementos={canvasRecorteFoto:canvas,modalRecorteFoto:{style:{}},estadoRecorteFoto:{},estadoFotosGar:{},pincelFoto:{value:"5"},escenaGaraje:{},gridFotosGar:{},fotoCamaraNativa:{click(){this.clicked=true;}},fotoGaleria:{click(){this.clicked=true;}}};
  class Imagen { constructor(){this.naturalWidth=20;this.naturalHeight=20;} set src(v){this.onload();} }
  class Lector { readAsDataURL(f){this.result=f.data;this.onload();} }
  const context={console,Image:Imagen,FileReader:Lector,Uint8ClampedArray,Math,
    document:{getElementById:id=>elementos[id]}, localStorage:{setItem:(k,v)=>{guardado=JSON.parse(v);}},
    alert:msg=>{throw Error(msg);},mxHangarHtml:()=>"",mxFotoHangar:()=>"",mxFotoDataValida:()=>true,esc:String};
  vm.createContext(context);vm.runInContext(leer("mx-garaje.js"),context);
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
  vm.createContext(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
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
  let salida, calidad;
  class Imagen {constructor(){this.naturalWidth=4000;this.naturalHeight=3000;}set src(v){this.onload();}}
  const ctx={Image:Imagen,Promise,Math,Error,document:{createElement:()=>salida={getContext:()=>({drawImage(){}}),toDataURL:(tipo,q)=>{assert.equal(tipo,"image/jpeg");calidad=q;return "data:image/jpeg;base64,YQ==";}}}};
  vm.createContext(ctx);vm.runInContext(leer("mx-garaje.js"),ctx);
  assert.equal(await ctx.mxFotoPaddock("original"),"data:image/jpeg;base64,YQ==");
  assert.equal(salida.width,427);assert.equal(salida.height,320);assert.equal(calidad,0.7);
});

test("el showroom prioriza el último recorte sin modificar fotos originales", () => {
  const core=leer("mx-core.js"), ctx={Number}; vm.createContext(ctx);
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
  vm.createContext(ctx); vm.runInContext(leer("mx-garaje-color.js"),ctx);
  ctx.mxGar._initColor();
  assert.equal(ctx.mxGar._s.CW,240); assert.equal(ctx.mxGar._s.CH,160); assert.equal(typeof handler,"function");
});

test("el historial muestra las vueltas antiguas sin inventar distancia y calcula las nuevas por tanda", () => {
  const codigo=leer("mx-tiempos.js"), ctx={Number,Array,Math,Date,esc:String,fmt:n=>(n/1000).toFixed(2)+" s"};
  vm.createContext(ctx);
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
  assert.match(html,/Circuito A/); assert.match(html,/MEJOR/); assert.match(html,/\+1\.00 s/);
  assert.match(html,/10:15 → 10:28 · 13 min/);assert.match(html,/heat-record/);assert.match(html,/hist-heat-legend/);
  assert.match(html,/hist-heat-badge/);assert.match(html,/V01/);assert.match(html,/Fallo &gt;0,8 s/);
  assert.match(html,/72\.0 km\/h/); assert.match(html,/65\.5 km\/h/); assert.match(html,/18\.0 km\/h/);
  assert.equal((html.match(/compartirTandaHistorial/g)||[]).length,3);
});

test("la tanda activa se bloquea y se habilita al caducar o finalizar", () => {
  const codigo=leer("mx-piloto.js"), inicio=codigo.indexOf("function tandaActualParaCompartir()");
  const monitor={estado:"ACTIVO",modo:"ENTRENAMIENTO",inicio:1000,inicioCrono:1000,participantes:{ana:{situacion:"ACTIVO",tsUltimoPaso:2000,tiempos:[{ms:700}]}}};
  const ctx={console,claveResultadoIndividual:()=>"individual",horaLocalTanda:ts=>ts?{hhmm:"10:00",timestamp:ts}:null,_soloIndividual:null,usarSalaAmistosa:()=>false,rootCache:{sala:{monitor},pilotos:{}},uid:"ana",circNom:"Circuito",circId:"c",
    ahoraSrv:()=>5000,mxMonitor:{maximoVuelta:()=>4000,limite:()=>0},performance:{now:()=>6000},localStorage:{getItem:()=>null},mxGar:{_s:{hist:[]}}};
  vm.createContext(ctx);vm.runInContext(codigo.slice(inicio,codigo.indexOf("mxIngeniero.init(",inicio)),ctx);
  assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,true);
  ctx.ahoraSrv=()=>6001;assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
  ctx.ahoraSrv=()=>5000;monitor.participantes.ana.vueltaInvalidada=true;assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
  monitor.participantes.ana.vueltaInvalidada=false;monitor.estado="FINALIZADO";assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
  ctx._soloIndividual={fase:"en_curso",ultimoPaso:2000,maxLapMs:3000,tiempos:[10000],fecha:1000};
  assert.equal(ctx.tandaActualParaCompartir().vueltaActiva,false);
});

test("las nuevas vueltas mantienen el formato anterior y guardan el rango y distancia de su tanda", () => {
  const hoy=new Date().toLocaleDateString("es-ES"), hist=[{fecha:hoy,vtas:[12000]}];
  const inicio=Date.now(),root={sala:{monitor:{id:"a",inicio,modo:"NORMAL"}},pilotos:{ana:{vueltas:1}}};
  const ctx={console,Date,Number,Array,Math,Promise,JSON,FB_ROOT:"/firebase",ahoraSrv:()=>1000,
    mxGar:{_setupTxt:()=>"",_s:{hist,motos:[{vtas:0}],idx:0,cfg:{uid:"ana",circId:"c1",circNom:"Circuito",getNom:()=>"Ana",getRoot:()=>root,getCircMeta:()=>({metros:200,metrosConocidos:true,factor:1})}}},
    document:{getElementById:()=>({})},localStorage:{setItem(){}},fmt:String,fmtVoz:String,mxBeep(){},flashRecord(){},
    fetch:()=>Promise.resolve({ok:true})
  };
  vm.createContext(ctx);vm.runInContext(leer("mx-tiempos.js"),ctx);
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
  vm.createContext(ctx);vm.runInContext(leer("mx-tiempos.js"),ctx);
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

test("el historial conserva las vueltas con incidentes y guarda sus marcas por separado",()=>{
  const hist=[],stored=[];
  const ctx={console,Date,Number,Array,Object,String,Math,JSON,localStorage:{setItem:(k,v)=>stored.push(JSON.parse(v))},
    ahoraSrv:()=>Date.now(),esc:String,fmt:String,FB_ROOT:"/firebase",mxGar:{_s:{hist,cfg:{uid:"ana",circId:"c1",circNom:"Circuito"},motos:[],idx:0}}};
  vm.createContext(ctx);vm.runInContext(leer("mx-tiempos.js"),ctx);
  const meta={id:"monitor:m",inicio:Date.now()};
  ctx.mxGar.sincronizarTandaLocal(meta,[{ms:10000,incidente:"caida"},{ms:11000},{ms:12000,manual:true}]);
  assert.deepEqual(Array.from(hist[0].vtas),[10000,11000]);
  assert.deepEqual(Array.from(hist[0].tandas[0].incidentes),["caida",""]);
  ctx.mxGar.sincronizarTandaLocal(meta,[{ms:10000,incidente:"trafico"},{ms:11000}]);
  assert.deepEqual(Array.from(stored.at(-1)[0].tandas[0].incidentes),["trafico",""]);
});
