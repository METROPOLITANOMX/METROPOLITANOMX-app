"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const leer=nombre=>fs.readFileSync(path.join(__dirname,"..",nombre),"utf8");
const {cargarCategoriasMx}=require("./test-helpers");

function entorno() {
  const canvases=[],imagenes=[];
  function elemento(tag) {
    if(tag==="canvas"){
      const posiciones=[],rectangulos=[];
      const cx={fillRect(x,y,w,h){rectangulos.push({x,y,w,h,color:cx.fillStyle});},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},setLineDash(){},arc(){},ellipse(){},fill(){},save(){},restore(){},translate(){},transform(){},drawImage(){},fillText(t,x,y){posiciones.push({texto:String(t),x,y,font:cx.font});},measureText:t=>({width:String(t).length*14})};
      const canvas={posiciones,rectangulos,getContext:()=>cx,toDataURL:()=>"data:image/png;base64,eA==",toBlob:cb=>cb(new Blob(["x"],{type:"image/png"}))};
      canvases.push(canvas);return canvas;
    }
    return {children:[],appendChild(child){this.children.push(child);},set textContent(v){this.texto=v;this.children=[];},get textContent(){return this.texto||"";},click(){this.clicked=true;}};
  }
  class Imagen {set src(src){imagenes.push(src);this.width=400;this.height=200;this.onload();}}
  const modal={style:{},mxFichaVersion:0,querySelector(q){return this[q];},
    ".setup-share-pages":elemento("div"),".setup-share-status":elemento("div"),".setup-share-button":elemento("button"),".setup-share-close":elemento("button")};
  const ctx={console,Promise,JSON,Number,Array,Object,String,Math,Image:Imagen,Blob,File,
    document:{createElement:elemento,getElementById:()=>modal},
    navigator:{userAgent:"Android",canShare:()=>true,share:d=>{ctx.compartido=d;return Promise.resolve();}},
    mxColorTv:()=>({fondo:"#00e5ff",texto:"#111"}),fmt:ms=>(ms/1000).toFixed(2)+"s",
    mxFotoHangar:m=>(m.fotosRecortadas||[]).find(Boolean)||(m.fotos||[]).find(Boolean)||""};
  vm.createContext(ctx);
  cargarCategoriasMx(ctx);
  const core=leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function esc("),core.indexOf("function mxMinLapValido")),ctx);
  vm.runInContext(core.slice(core.indexOf("function formatearMinutosSegundos("),core.indexOf("function hashTxt(")),ctx);
  vm.runInContext(leer("mx-ficha.js"),ctx);
  return {ctx,canvases,modal,imagenes};
}
const textos=paginas=>paginas.flatMap(p=>p.posiciones.map(x=>x.texto));
function comprobarPaginas(paginas){
  paginas.forEach((p,i)=>{
    assert.equal(p.width,1080);assert.equal(p.height,1350);
    assert.ok(p.posiciones.some(x=>x.texto===`PÁGINA ${i+1} / ${paginas.length}`));
    assert.ok(p.posiciones.every(x=>x.y<1350 && x.x+14*x.texto.length<=1080 && parseInt(x.font.match(/\d+/)[0],10)>=26));
  });
}
const esperar=()=>new Promise(resolve=>setImmediate(resolve));

test("ficha paginada conserva fotos, diales y estados de neumáticos",async()=>{
  const {ctx,imagenes}=entorno();
  const moto={modelo:"Losi",disc:"MX",dorsal:"7",fotos:["data:image/png;base64,YQ==","","data:image/jpeg;base64,Yg=="],setup:{ficha:{ganancia:"37",freno:"60",escFreno:"62.5%",estadoNeumaticoDel:"🟡 Medio uso",estadoNeumaticoTras:"Sin especificar"}}};
  const paginas=await ctx.mxGenerarFichaCanvas(moto,{nombre:"Ana"});
  comprobarPaginas(paginas);assert.ok(paginas.length>=2);
  assert.deepEqual(imagenes,["logo.png","data:image/png;base64,YQ==","data:image/jpeg;base64,Yg=="]);
  const t=textos(paginas);assert.ok(t.includes("37%"));assert.ok(t.includes("62.5%"));
  assert.ok(t.some(s=>s.includes("Estado neumático delantero: 🟡 Medio uso")));
  assert.ok(!t.some(s=>s.includes("Estado neumático trasero")));
});
test("setup largo se divide sin perder palabras ni reducir tipografía",async()=>{
  const {ctx}=entorno(),notas=Array.from({length:75},(_,i)=>"nota"+i).join(" ");
  const ficha={notas};
  for(const grupo of ctx.MX_FICHA_GRUPOS)for(const campo of grupo.campos){
    if(!campo.opciones&&!campo.tipo&&campo.key!=="disc"&&campo.key!=="notas")ficha[campo.key]="ajuste ".repeat(18);
  }
  const paginas=await ctx.mxGenerarFichaCanvas({fotos:[],setup:{ficha}});
  comprobarPaginas(paginas);assert.ok(paginas.length>2);
  const salida=textos(paginas).join(" ");
  for(let i=0;i<75;i++)assert.match(salida,new RegExp("\\bnota"+i+"\\b"));
});
test("tanda divide las vueltas en páginas de veinte y conserva acumulados y diferencias",async()=>{
  for(const cantidad of [1,20,21,40,41]){
    const {ctx}=entorno(),vueltas=Array.from({length:cantidad},(_,i)=>10000+i*100);
    const paginas=await ctx.mxGenerarTandaCanvas({vueltas,moto:{fotos:[]},nombre:"Ana"});
    comprobarPaginas(paginas);assert.equal(paginas.length,1+Math.ceil(cantidad/20));
    const hojas=paginas.slice(1),filas=hojas.flatMap(p=>p.posiciones.filter(x=>/^V\d+$/.test(x.texto)));
    assert.equal(filas.length,cantidad);
    assert.ok(hojas.every(p=>p.posiciones.filter(x=>/^V\d+$/.test(x.texto)).length<=20));
    assert.equal(filas[cantidad-1].texto,"V"+String(cantidad).padStart(2,"0"));
    assert.ok(textos(hojas).includes(ctx.mxTiempoPoster(vueltas.reduce((a,b)=>a+b,0))));
    if(cantidad>20)assert.ok(hojas[1].posiciones.some(x=>x.texto==="+00:00.100"));
    assert.ok(paginas[0].posiciones.some(x=>x.texto.includes("ENTRENAMIENTO LIBRE")));
    assert.ok(!paginas[0].posiciones.some(x=>/no registrado/i.test(x.texto)&&x.y<150));
    for(const titulo of ["VUELTA","TIEMPO","DIF. ANT.","DIF. RÉC.","ACUMULADO"])assert.ok(textos(hojas).includes(titulo));
  }
});
test("colores y rectángulos térmicos respetan los umbrales exactos",async()=>{
  const {ctx}=entorno();
  assert.equal(ctx.mxColorVuelta(10000,10000).color,"#6d9d7a");
  assert.equal(ctx.mxColorVuelta(11000,10000,"MX").color,"#6d9d7a");
  assert.equal(ctx.mxColorVuelta(11001,10000,"MX").color,"#b99148");
  assert.equal(ctx.mxColorVuelta(12000,10000,"MX").color,"#b99148");
  assert.equal(ctx.mxColorVuelta(12001,10000,"MX").color,"#b86d72");
  assert.equal(ctx.mxColorVuelta(10500,10000,"SM").color,"#6d9d7a");
  assert.equal(ctx.mxColorVuelta(10501,10000,"SM").color,"#b99148");
  assert.equal(ctx.mxColorVuelta(11001,10000,"SM").color,"#b86d72");
  const paginas=await ctx.mxGenerarTandaCanvas({vueltas:[10000,11000,11001,12001],moto:{}});
  const rect=paginas[1].rectangulos;
  for(const color of ["#6d9d7a","#b99148","#b86d72"]){
    assert.ok(rect.some(r=>r.color===color&&r.w===8&&r.h===46));
    assert.ok(rect.some(r=>r.color===color&&r.w===16&&r.h===16));
  }
});
test("las diferencias exportadas mantienen signo y minutos completos",async()=>{
  const {ctx}=entorno();
  const paginas=await ctx.mxGenerarTandaCanvas({vueltas:[10000,75120,10000],moto:{}});
  const salida=textos(paginas);
  assert.ok(salida.includes("+01:05.120"));assert.ok(salida.includes("-01:05.120"));
  comprobarPaginas(paginas);
});
test("estadísticas filtran vueltas inválidas sin eliminar incidentes",()=>{
  const {ctx}=entorno(),stats=ctx.mxEstadisticasTanda([10000,{ms:11000,incidente:"caida"},{ms:9000,manual:true},{ms:8000,invalidada:true}]);
  assert.deepEqual(Array.from(stats.vueltas),[10000,11000]);assert.equal(stats.total,21000);
  assert.throws(()=>ctx.mxEstadisticasTanda([{ms:20000,invalidada:true}]),/No hay vueltas válidas/);
});
test("una tanda detenida sin vueltas válidas se puede exportar sin inventar estadísticas",async()=>{
  const {ctx}=entorno();
  const paginas=await ctx.mxGenerarTandaCanvas({vueltas:[{ms:7000,manual:true}],moto:{}});
  comprobarPaginas(paginas);assert.equal(paginas.length,1);
  assert.ok(textos(paginas).includes("Sin vueltas válidas"));
  assert.ok(!textos(paginas).includes("100.0 %"));
});
test("comparativa incluye líder, rival cercano y diferencias precisas en la exportación",async()=>{
  const {ctx}=entorno();
  ctx.ordenarPilotos=pilotos=>Object.values(pilotos);
  const pilotos={
    lider:{id:"lider",nombre:"Luis",dorsal:"1",vueltas:3,tsUltimoPaso:10000,tiempos:[10000,10100,10200]},
    ana:{id:"ana",nombre:"Ana",dorsal:"42",vueltas:3,tsUltimoPaso:10400,tiempos:[10340,10400,10500,{ms:9000,manual:true}]},
    otro:{id:"otro",nombre:"Rosa",dorsal:"7",vueltas:3,tsUltimoPaso:10500,tiempos:[10600,10700,10800]}
  };
  const cmp=ctx.mxComparativaSala(pilotos,{modoJuego:"NORMAL"},"ana");
  assert.equal(cmp.filas[1].nombre,"Luis");assert.equal(cmp.filas[2].nombre,"Rosa");
  assert.equal(cmp.filas[0].mejor,10340);assert.equal(cmp.filas[0].vueltas,3);assert.equal(cmp.filas[0].record,1);
  assert.equal(ctx.mxDiferenciaPoster(cmp.filas[0].mejor,cmp.filas[1].mejor),"+00:00.340");
  const paginas=await ctx.mxGenerarTandaCanvas({vueltas:[10340,10400],moto:{},comparativa:cmp});
  comprobarPaginas(paginas);
  const salida=textos(paginas).join(" ");
  for(const texto of ["COMPARATIVA FRENTE A RIVALES","Rival cercano","DIF. LÍDER: +00:00.340","REGULARIDAD","VUELTAS: 3","RÉCORD: V1",cmp.resumen])assert.ok(salida.includes(texto),texto);
});
test("informe largo y evolución diaria conservan todos los datos en hojas adicionales",async()=>{
  const {ctx}=entorno();
  const cambios=Array.from({length:5},(_,i)=>({campo:"Campo"+i,antes:"antes"+i+" ".repeat(1)+"texto ".repeat(16),despues:"despues"+i+" "+"dato ".repeat(16)}));
  const evolucionDia=Array.from({length:50},(_,i)=>({id:"t"+i,label:"Tanda"+i,mejor:10000+i,media:11000+i,regularidad:90}));
  const paginas=await ctx.mxGenerarTandaCanvas({vueltas:[10000,11000,12000,13000,14000,15000],moto:{},tandaId:"t49",evolucionDia,informeAnterior:{stats:{media:12000},cambios}});
  comprobarPaginas(paginas);
  const salida=textos(paginas).join(" ");
  assert.match(salida,/INFORME DEL INGENIERO/);assert.match(salida,/CONTINUACIÓN/);
  for(let i=0;i<5;i++){assert.ok(salida.includes("Campo"+i));assert.ok(salida.includes("despues"+i));}
  for(let i=0;i<50;i++)assert.ok(salida.includes("Tanda"+i));
});
test("vista previa y envío incluyen todas las hojas en una sola llamada",async()=>{
  const {ctx,modal}=entorno();
  ctx.mxCompartirFichaVisual({modelo:"Losi",fotos:[],setup:{}},{nombre:"Ana"});await esperar();
  assert.equal(ctx.compartido,undefined);
  const vistas=modal[".setup-share-pages"].children;
  assert.ok(vistas.length>=2);assert.equal(vistas[0].children[0].textContent,"Hoja 1");
  assert.equal(modal[".setup-share-button"].disabled,false);modal[".setup-share-button"].onclick();
  assert.equal(ctx.compartido.title,"Metropolitano MX");
  assert.deepEqual(Array.from(ctx.compartido.files,f=>f.name),Array.from(vistas,(_,i)=>`hoja-${i+1}.png`));
});
test("incompatibilidad móvil es explícita y escritorio descarga cada hoja",async()=>{
  const {ctx,modal}=entorno();ctx.navigator.canShare=()=>false;
  ctx.mxCompartirFichaVisual({fotos:[],setup:{}});await esperar();
  assert.match(modal[".setup-share-status"].textContent,/no permite compartir imágenes/);
  assert.equal(modal[".setup-share-button"].disabled,true);
  ctx.navigator.userAgent="Desktop";const descargas=[];
  ctx.URL={createObjectURL:()=>"blob:poster",revokeObjectURL(){}};ctx.setTimeout=fn=>fn();
  const crear=ctx.document.createElement;ctx.document.createElement=tag=>tag==="a"?{click(){descargas.push(this.download);}}:crear(tag);
  ctx.mxCompartirFichaVisual({fotos:[],setup:{}});await esperar();modal[".setup-share-button"].onclick();
  assert.deepEqual(descargas,Array.from(modal[".setup-share-pages"].children,(_,i)=>`hoja-${i+1}.png`));
});
test("compartir respeta el bloqueo de vuelta activa y cancela resultados obsoletos",async()=>{
  const {ctx,modal}=entorno();let permitido=false,resolver;
  ctx.mxCompartirPoster(()=>new Promise(r=>{resolver=r;}),"tanda.png","la tanda",()=>permitido);
  await esperar();modal[".setup-share-close"].onclick();
  const paginas=await ctx.mxGenerarTandaCanvas({vueltas:[10000],moto:{}});
  resolver(paginas);await esperar();assert.equal(modal[".setup-share-pages"].children.length,0);
  ctx.mxCompartirPoster(()=>paginas,"tanda.png","la tanda",()=>permitido);await esperar();
  assert.equal(modal[".setup-share-button"].disabled,true);
  modal[".setup-share-button"].onclick();assert.equal(ctx.compartido,undefined);
  permitido=true;modal[".setup-share-button"].onclick();assert.equal(ctx.compartido.files.length,2);
});
