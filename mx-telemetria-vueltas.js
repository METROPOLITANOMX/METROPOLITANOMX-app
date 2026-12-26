var mxTelemetriaVueltas = (function() {
  var reproductor=null, indicePublico={}, revisionVista=0;
  function ruta(s){return encodeURIComponent(String(s)).replace(/\./g,"%2E");}
  function claveSesion(s){
    return Array.prototype.map.call(new TextEncoder().encode(String(s)),function(b){return b.toString(16).padStart(2,"0");}).join("");
  }
  function rutas(uid,disc,circ,id,fin) {
    var clave=String(fin)+"_"+claveSesion(id), raiz=ruta(disc)+"/"+ruta(circ)+"/"+ruta(uid)+"/"+clave;
    return {
      vuelta:FB_ROOT+"/telemetriaVueltas/"+raiz+".json",
      indice:FB_ROOT+"/telemetriaIndice/"+raiz+".json",
      gps:FB_ROOT+"/telemetriaTrazadas/"+ruta(uid)+"/"+ruta(disc)+"/"+ruta(circ)+"/"+clave+".json"
    };
  }
  function crear(intervalo,datos) {
    var temperatura=null,velocidad=null,inclinacion=null,inclinacionIzq=null,inclinacionDer=null,frenadaAceleracionG=null;
    var gas=0,freno=0,del=0,nGas=0,nDel=0;
    var muestras=datos.map(function(m){
      if(typeof m[1]==="number")velocidad=velocidad===null?m[1]:Math.max(velocidad,m[1]);
      if(typeof m[5]==="number"){
        inclinacion=inclinacion===null?Math.abs(m[5]):Math.max(inclinacion,Math.abs(m[5]));
        if(m[5]<0)inclinacionIzq=inclinacionIzq===null?Math.abs(m[5]):Math.max(inclinacionIzq,Math.abs(m[5]));
        else inclinacionDer=inclinacionDer===null?m[5]:Math.max(inclinacionDer,m[5]);
      }
      if(typeof m[13]==="number"&&typeof m[14]==="number"){
        var fuerza=Math.hypot(m[13],m[14]);
        frenadaAceleracionG=frenadaAceleracionG===null?fuerza:Math.max(frenadaAceleracionG,fuerza);
      }
      [m[9],m[10],m[11]].forEach(function(t){if(typeof t==="number")temperatura=temperatura===null?t:Math.max(temperatura,t);});
      if(typeof m[2]==="number"){gas+=Math.max(0,m[2]);freno+=Math.max(0,-m[2]);nGas++;}
      if(typeof m[3]==="number"){del+=m[3];nDel++;}
      return [Math.floor(m[0]-intervalo.inicio),m[1],m[2],m[3],m[4],m[5],m[6],m[7],m[8],
        typeof m[13]==="number"?m[13]:null,typeof m[14]==="number"?m[14]:null,
        typeof m[15]==="number"?m[15]:null,typeof m[16]==="number"?m[16]:null,typeof m[17]==="number"?m[17]:null,
        typeof m[18]==="number"?m[18]:null,m[19]===true?1:0];
    });
    return {inicio:intervalo.inicio,fin:intervalo.fin,ms:intervalo.fin-intervalo.inicio,
      velocidadMax:velocidad,inclinacionMax:inclinacion,inclinacionIzqMax:inclinacionIzq,
      inclinacionDerMax:inclinacionDer,frenadaAceleracionMaxG:frenadaAceleracionG,temperaturaMax:temperatura,
      gasMedio:nGas?gas/nGas:null,frenoTrasMedio:nGas?freno/nGas:null,frenoDelMedio:nDel?del/nDel:null,muestras:muestras};
  }
  function publicar(uid,disc,circ,id,nombre,vuelta,compartirGps) {
    var urls=rutas(uid,disc,circ,id,vuelta.fin), gps={};
    var publico=Object.assign({},vuelta,{piloto:String(nombre||"Piloto").slice(0,40),uid:uid,disc:disc,circuito:circ,sesion:id,
      campos:["tsRelativo","spd","g","fb","s","roll","pitch","gx","gy","gz","rx","ry","yaw","gzCalibrado"]});
    var originales=vuelta.muestras, cantidad=Math.min(120,originales.length), codificador=new TextEncoder();
    do {
      gps={};
      publico.muestras=Array.from({length:cantidad},function(_,i){
        var m=originales[cantidad===1?0:Math.round(i*(originales.length-1)/(cantidad-1))];
        if(compartirGps && typeof m[7]==="number" && typeof m[8]==="number")
          gps[i]=[Math.round(m[7]*10000000)/10000000,Math.round(m[8]*10000000)/10000000];
        return m.slice(0,7).concat([m[9],m[10],m[11],m[12],m[13],m[14],m[15]].map(function(x){return x===undefined?null:x;}))
          .map(function(v,j){return typeof v==="number"&&j>0?Math.round(v*100)/100:v;});
      });
      var indice=Object.assign({},publico);delete indice.muestras;delete indice.campos;
      if(codificador.encode(JSON.stringify(publico)).length+codificador.encode(JSON.stringify(gps)).length+codificador.encode(JSON.stringify(indice)).length<5000)break;
      cantidad=Math.floor(cantidad*0.9);
    } while(cantidad>0);
    if(!cantidad)throw new Error("No se pudo reducir la vuelta pública a menos de 5 KB.");
    var resumen=Object.assign({},publico);delete resumen.muestras;delete resumen.campos;
    return fbJson(urls.vuelta,{method:"PUT",body:JSON.stringify(publico)}).then(function(){
      return fbJson(urls.gps,{method:Object.keys(gps).length?"PUT":"DELETE",body:Object.keys(gps).length?JSON.stringify(gps):undefined});
    }).then(function(){return fbJson(urls.indice,{method:"PUT",body:JSON.stringify(resumen)});});
  }
  function eliminarGps(uid) {
    return fbJson(FB_ROOT+"/telemetriaTrazadas/"+ruta(uid)+".json",{method:"DELETE",keepalive:true});
  }
  function publicarSesion(uid,disc,circ,nombre,meta,datos) {
    var resumen={uid:uid,disc:disc,circuito:circ,piloto:String(nombre||"Piloto").slice(0,40),sesion:String(meta.id),
      inicio:Number(meta.inicio),fin:Number(meta.fin)||0,velocidadMax:datos.velocidadMax,inclinacionMax:datos.inclinacionMax,
      inclinacionIzqMax:datos.inclinacionIzqMax,inclinacionDerMax:datos.inclinacionDerMax,
      frenadaAceleracionMaxG:datos.frenadaAceleracionMaxG,mejorVueltaGpsMs:datos.mejorVueltaGpsMs,
      gasFondoPct:datos.gasFondoPct,
      vueltasGPS:(Array.isArray(datos.vueltasGPS)?datos.vueltasGPS:[]).slice(-50).map(function(v){
        return {origen:"gps",lapSeq:Number(v.lapSeq)||0,tiempoVueltaMs:Number(v.tiempoVueltaMs)||0,
          timestampGpsMs:Number(v.timestampGpsMs)||0,tSector1Ms:Number(v.tSector1Ms)||0,
          tSector2Ms:Number(v.tSector2Ms)||0,tSector3Ms:Number(v.tSector3Ms)||0,
          vmaxKmh:Number(v.vmaxKmh)||0,rollMaxIzq:Number(v.rollMaxIzq)||0,rollMaxDer:Number(v.rollMaxDer)||0,
          frenadaMaxG:Number(v.frenadaMaxG)||0,acelMaxG:Number(v.acelMaxG)||0,
          gasFondoPct:Number(v.gasFondoPct)||0,msFrenando:Number(v.msFrenando)||0};
      }),
      temperaturaMax:datos.temperaturaMax,gasMedio:datos.muestrasGas?datos.sumaGas/datos.muestrasGas:null,
      frenoTrasMedio:datos.muestrasGas?datos.sumaFrenoTras/datos.muestrasGas:null,
      frenoDelMedio:datos.muestrasFrenoDel?datos.sumaFrenoDel/datos.muestrasFrenoDel:null};
    var path=ruta(disc)+"/"+ruta(circ)+"/"+ruta(uid)+"/"+claveSesion(meta.id);
    return fbJson(FB_ROOT+"/telemetriaSesiones/"+path+".json",{method:"PUT",body:JSON.stringify(resumen)});
  }
  function modal() {
    var box=document.getElementById("mxVueltasBLE");
    if(box)return box;
    box=document.createElement("div");box.id="mxVueltasBLE";box.className="modal";
    box.innerHTML='<div class="modal-box ble-vueltas-box"><h3>📊 TELEMETRÍA DE VUELTAS</h3><div class="ble-vueltas-estado" role="status"></div><button type="button" class="ble-vueltas-actualizar">🔄 Actualizar</button><div class="ble-vueltas-lista"></div><div class="ble-vueltas-detalle"></div><button type="button" class="ble-vueltas-cerrar">CERRAR</button></div>';
    box.querySelector(".ble-vueltas-cerrar").onclick=function(){revisionVista++;parar();box.style.display="none";};
    document.body.appendChild(box);return box;
  }
  function estado(texto){modal().querySelector(".ble-vueltas-estado").textContent=texto;}
  function listar(disc,circ,forzar) {
    parar();var revision=++revisionVista;
    var box=modal();box.style.display="flex";box.querySelector(".ble-vueltas-actualizar").onclick=function(){listar(disc,circ,true);};box.querySelector(".ble-vueltas-lista").replaceChildren();box.querySelector(".ble-vueltas-detalle").replaceChildren();
    estado("Cargando vueltas públicas de "+circ+" · "+disc+"...");
    try {
      propias(disc,circ).sort(function(a,b){return a.ms-b.ms;}).forEach(function(v){
        var boton=document.createElement("button");boton.type="button";boton.textContent="📍 MI VUELTA · "+fmt(v.ms);
        boton.onclick=function(){revisionVista++;presentar(v,box);};box.querySelector(".ble-vueltas-lista").appendChild(boton);
      });
    } catch(err){console.error("No se pudo leer el historial BLE propio:",err);estado("No se pudo leer el historial propio: "+err.message);}
    return Promise.all([
      mxFirebaseCache.leer(FB_ROOT+"/telemetriaIndice/"+ruta(disc)+"/"+ruta(circ)+".json",forzar===true),
      mxFirebaseCache.leer(FB_ROOT+"/telemetriaSesiones/"+ruta(disc)+"/"+ruta(circ)+".json",forzar===true)
    ]).then(function(resultado){
      if(revision!==revisionVista)return;
      indicePublico=resultado[0]||{};var sesiones=resultado[1]||{},filas=[];
      Object.keys(indicePublico).forEach(function(pid){Object.keys(indicePublico[pid]||{}).forEach(function(k){
        var r=indicePublico[pid][k];if(r && Number(r.ms)>0)filas.push({uid:pid,clave:k,datos:r});
      });});
      filas.sort(function(a,b){return Number(a.datos.ms)-Number(b.datos.ms);});
      estado(filas.length?"Vueltas públicas · marcas de tiempo estimadas; la ubicación se muestra solo si el piloto la comparte.":"No hay vueltas públicas con telemetría en este circuito y categoría.");
      var lista=box.querySelector(".ble-vueltas-lista");
      filas.forEach(function(f){
        var boton=document.createElement("button");boton.type="button";boton.textContent="📡 "+String(f.datos.piloto||"Piloto")+" · "+fmt(Number(f.datos.ms));
        boton.onclick=function(){abrir(f.uid,disc,circ,f.clave);};lista.appendChild(boton);
      });
      Object.keys(sesiones).forEach(function(pid){Object.keys(sesiones[pid]||{}).forEach(function(k){
        var s=sesiones[pid][k];if(!s)return;
        var boton=document.createElement("button");boton.type="button";boton.textContent="📋 TANDA · "+String(s.piloto||"Piloto")+" · "+new Date(Number(s.inicio)).toLocaleString("es-ES");
        boton.onclick=function(){revisionVista++;parar();estado("Resumen público de tanda; no corresponde a una vuelta individual.");var detalle=box.querySelector(".ble-vueltas-detalle");detalle.replaceChildren();detalle.textContent=resumen(s);};
        lista.appendChild(boton);
      });});
      if(!filas.length && Object.keys(sesiones).length)estado("Hay resúmenes de tandas públicas; aún no hay vueltas grabadas.");
    }).catch(function(err){if(revision!==revisionVista)return;console.error("No se pudieron cargar las vueltas públicas:",err);estado("No se pudieron cargar las vueltas públicas: "+err.message+". Las vueltas locales siguen disponibles.");});
  }
  function leerVuelta(uid,disc,circ,clave) {
    var base=ruta(disc)+"/"+ruta(circ)+"/"+ruta(uid)+"/"+ruta(clave);
    return Promise.all([
      fbJson(FB_ROOT+"/telemetriaVueltas/"+base+".json"),
      fbJson(FB_ROOT+"/telemetriaTrazadas/"+ruta(uid)+"/"+ruta(disc)+"/"+ruta(circ)+"/"+ruta(clave)+".json")
    ]).then(function(r){
      if(!r[0] || !r[0].muestras)throw new Error("La vuelta ya no está disponible.");
      var v=r[0], gps=r[1]||{};
      v.muestras=Object.keys(v.muestras).map(function(k){
        var m=v.muestras[k],p=gps[k]||[];
        return [Number(m[0]),m[1],m[2],m[3],m[4],m[5],m[6],p[0],p[1],m[7],m[8],m[9],m[10],m[11],m[12],m[13]];
      }).filter(function(m){return Number.isFinite(m[0]);}).sort(function(a,b){return a[0]-b[0];});
      if(!v.muestras.length)throw new Error("La vuelta no contiene muestras válidas.");
      return v;
    });
  }
  function texto(v,u) {return typeof v==="number"&&Number.isFinite(v)?(Math.round(v*100)/100)+" "+u:"--";}
  function resumen(v) {
    return "Velocidad: "+texto(v.velocidadMax,"km/h")+" · Inclinación izq/der: "+texto(v.inclinacionIzqMax,"°")+" / "+texto(v.inclinacionDerMax,"°")+
      " · Freno/aceleración: "+texto(v.frenadaAceleracionMaxG,"G")+" · Temperatura: "+texto(v.temperaturaMax,"°C")+
      " · Gas medio: "+texto(v.gasMedio,"%")+" · Freno delantero / trasero medio: "+texto(v.frenoDelMedio,"%")+" / "+texto(v.frenoTrasMedio,"%");
  }
  function parar(){if(reproductor){clearInterval(reproductor);reproductor=null;}}
  function prepararTrazada(canvas,muestras) {
    var cx=canvas.getContext("2d"),w=canvas.width,h=canvas.height,fondo=document.createElement("canvas");
    fondo.width=w;fondo.height=h;var dibujo=fondo.getContext("2d");
    dibujo.fillStyle="#101e29";dibujo.fillRect(0,0,w,h);
    var puntos=muestras.filter(function(m){return typeof m[7]==="number"&&typeof m[8]==="number";});
    if(!puntos.length){dibujo.fillStyle="#ddd";dibujo.fillText("Sin GPS compartido",12,25);return function(){cx.drawImage(fondo,0,0);};}
    var cos=Math.max(0.01,Math.cos(puntos[0][7]*Math.PI/180));
    var xs=puntos.map(function(p){return p[8]*cos;}),ys=puntos.map(function(p){return p[7];});
    var x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    xs.forEach(function(x,i){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,ys[i]);y1=Math.max(y1,ys[i]);});
    var escala=Math.min((w-24)/(x1-x0||1e-8),(h-24)/(y1-y0||1e-8));
    function xy(p){return [(w-(x1-x0)*escala)/2+(p[8]*cos-x0)*escala,(h-(y1-y0)*escala)/2+(y1-p[7])*escala];}
    dibujo.beginPath();dibujo.strokeStyle="#39e6ac";dibujo.lineWidth=2;
    puntos.forEach(function(p,i){var q=xy(p);if(i)dibujo.lineTo(q[0],q[1]);else dibujo.moveTo(q[0],q[1]);});dibujo.stroke();
    return function(actual){
      cx.drawImage(fondo,0,0);
      if(actual && typeof actual[7]==="number"&&typeof actual[8]==="number"){var q=xy(actual);cx.fillStyle="#ffcd55";cx.beginPath();cx.arc(q[0],q[1],5,0,Math.PI*2);cx.fill();}
    };
  }
  function pintarPaso(v,n,box,trazada) {
    var m=v.muestras[n],visual=box.querySelector(".ble-replay-actitud");
    box.querySelector(".ble-replay-tiempo").textContent="Tiempo: "+texto(m[0]/1000,"s")+" · Velocidad: "+texto(m[1],"km/h")+" · Dirección: "+texto(m[4],"%");
    [["g",m[2],100],["fb",m[3],0]].forEach(function(p){var el=box.querySelector('[data-replay="'+p[0]+'"]');el.hidden=typeof p[1]!=="number";if(!el.hidden)el.value=p[1]+p[2];});
    mxTelemetriaVisual.dibujar(visual,{s:m[4],g:m[2],fb:m[3],roll:m[5],pitch:m[6],gx:m[9],gy:m[10]},v.disc,v.inclinacionMax);
    trazada(m);
  }
  function dibujarCurvas(canvas,v,velocidadMax) {
    var c=canvas.getContext("2d"),w=canvas.width,h=canvas.height;c.clearRect(0,0,w,h);c.fillStyle="#101e29";c.fillRect(0,0,w,h);
    [[1,"#50cfff",velocidadMax],[2,"#39e6ac",100],[3,"#ffca55",100],[2,"#ff5964",100,true]].forEach(function(canal){
      c.beginPath();c.strokeStyle=canal[1];var iniciado=false;
      v.muestras.forEach(function(m){if(typeof m[canal[0]]!=="number"){iniciado=false;return;}
        var x=10+(w-20)*m[0]/Math.max(1,v.ms),valor=canal[3]?Math.max(0,-m[2]):Math.max(0,m[canal[0]]),n=valor/canal[2],y=h-10-(h-20)*n;
        if(iniciado)c.lineTo(x,y);else{c.moveTo(x,y);iniciado=true;}
      });c.stroke();
    });
  }
  function propias(disc,circ) {
    var actual=localStorage.getItem("mxp_uid");if(!actual)return [];
    var candidatas=[],hist;
    try {hist=JSON.parse(localStorage.getItem("mxp_hist_"+actual+"_"+disc)||"[]");}
    catch(err){console.error("No se pudo leer la telemetría propia:",err);throw new Error("No se pudo leer el historial propio.");}
    if(!Array.isArray(hist))throw new Error("El historial propio no es válido.");
    hist.forEach(function(d){(d.tandas||[]).forEach(function(t){if(t.circId===circ && t.telemetriaBLE)(t.telemetriaBLE.vueltasBLE||[]).forEach(function(v){if(v.muestras&&v.muestras.length)candidatas.push(Object.assign({disc:disc,circuito:circ,piloto:"Tu vuelta"},v));});});});
    return candidatas;
  }
  function mejorPropia(disc,circ) {
    return propias(disc,circ).sort(function(a,b){return a.ms-b.ms;})[0]||null;
  }
  function comparar(v,box) {
    var propia;
    try{propia=mejorPropia(v.disc,v.circuito);}catch(err){estado(err.message);return;}
    var cont=box.querySelector(".ble-comparacion");cont.replaceChildren();
    if(!propia){cont.textContent="No hay una vuelta propia con telemetría guardada en este navegador para este circuito y categoría.";return;}
    var escalaVelocidad=Math.max(1,Number(v.velocidadMax)||0,Number(propia.velocidadMax)||0);
    [v,propia].forEach(function(x,i){
      var bloque=document.createElement("div"),titulo=document.createElement("b"),datos=document.createElement("p"),leyenda=document.createElement("small"),canvas=document.createElement("canvas");
      titulo.textContent=i?"Tu mejor vuelta con telemetría · "+fmt(x.ms):"Vuelta seleccionada · "+fmt(x.ms);datos.textContent=resumen(x);
      leyenda.textContent="Azul: velocidad (escala común "+texto(escalaVelocidad,"km/h")+") · verde: gas · rojo: freno trasero · amarillo: freno delantero; eje horizontal: progreso temporal.";
      canvas.width=400;canvas.height=150;bloque.append(titulo,datos,leyenda,canvas);cont.appendChild(bloque);dibujarCurvas(canvas,x,escalaVelocidad);
    });
  }
  function presentar(v,box) {
      parar();var detalle=box.querySelector(".ble-vueltas-detalle");
      estado("Vuelta de "+String(v.piloto||"Piloto")+" · "+fmt(v.ms)+" · sincronización estimada.");
      detalle.innerHTML='<p class="ble-resumen"></p><button type="button" class="ble-reproducir">▶️ REPRODUCIR VUELTA</button><button type="button" class="ble-comparar">📊 COMPARAR TELEMETRÍA</button><div class="ble-replay-actitud"></div><div class="ble-replay-tiempo"></div><label>Gas / freno trasero <progress data-replay="g" max="200"></progress></label><label>Freno delantero <progress data-replay="fb" max="100"></progress></label><canvas class="ble-replay-traza" width="400" height="200"></canvas><input class="ble-replay-pos" type="range" min="0" value="0"><div class="ble-comparacion"></div>';
      detalle.querySelector(".ble-resumen").textContent=resumen(v);
      var trazada=prepararTrazada(detalle.querySelector(".ble-replay-traza"),v.muestras);
      var barra=detalle.querySelector(".ble-replay-pos");barra.max=v.muestras.length-1;
      barra.oninput=function(){parar();detalle.querySelector(".ble-reproducir").textContent="▶️ REPRODUCIR VUELTA";pintarPaso(v,Number(barra.value),detalle,trazada);};
      detalle.querySelector(".ble-comparar").onclick=function(){comparar(v,detalle);};
      detalle.querySelector(".ble-reproducir").onclick=function(){
        if(reproductor){parar();this.textContent="▶️ REPRODUCIR VUELTA";return;}
        if(Number(barra.value)>=v.muestras.length-1)barra.value=0;
        var boton=this,inicio=performance.now()-v.muestras[Number(barra.value)][0];boton.textContent="⏸️ PAUSAR";
        reproductor=setInterval(function(){
          var t=performance.now()-inicio,n=Number(barra.value);
          while(n<v.muestras.length-1 && v.muestras[n+1][0]<=t)n++;
          barra.value=n;pintarPaso(v,n,detalle,trazada);
          if(n>=v.muestras.length-1){parar();boton.textContent="▶️ REPRODUCIR VUELTA";}
        },100);
      };
      pintarPaso(v,0,detalle,trazada);
  }
  function abrir(uid,disc,circ,clave) {
    parar();var revision=++revisionVista,box=modal(),detalle=box.querySelector(".ble-vueltas-detalle");detalle.replaceChildren();estado("Cargando vuelta...");
    return leerVuelta(uid,disc,circ,clave).then(function(v){if(revision===revisionVista)presentar(v,box);})
      .catch(function(err){if(revision!==revisionVista)return;console.error("No se pudo abrir la vuelta:",err);estado("No se pudo abrir la vuelta: "+err.message);});
  }
  function abrirVueltaPublica(uid,disc,circ,id,fin) {
    if(!uid || !disc || !circ || !id || !Number.isFinite(Number(fin)))return Promise.reject(new Error("Falta identificar la vuelta pública."));
    return abrir(uid,disc,circ,String(Number(fin))+"_"+claveSesion(id));
  }
  var estudioRevision=0, estudioOpciones={}, estudioVueltas=[null,null], estudioCursor=0, estudioPreparado=false;
  function estudioEstado(s){document.getElementById("bleEstudioEstado").textContent=s;}
  function estudioOpcion(select,valor,texto) {
    var opcion=document.createElement("option");opcion.value=valor;opcion.textContent=texto;select.appendChild(opcion);
  }
  function estudioNormalizar(v) {
    if(!v || !Array.isArray(v.muestras) || !Number.isFinite(Number(v.ms)) || Number(v.ms)<=0)
      throw new Error("La vuelta no contiene tiempos y muestras válidos.");
    var muestras=v.muestras.filter(function(m){return Array.isArray(m) && Number.isFinite(m[0]) && m[0]>=0 && m[0]<=Number(v.ms);}).slice().sort(function(a,b){return a[0]-b[0];});
    if(!muestras.length)throw new Error("La vuelta no contiene muestras válidas dentro de su duración.");
    return Object.assign({},v,{ms:Number(v.ms),muestras:muestras});
  }
  function estudioActualizar(forzar) {
    var revision=++estudioRevision, a=document.getElementById("bleEstudioA"), b=document.getElementById("bleEstudioB");
    var disc=(mxGar._s.motos[mxGar._s.idx]||{}).disc||"MX", circ=circId, locales;
    estudioOpciones={};estudioVueltas=[null,null];a.replaceChildren();b.replaceChildren();
    estudioOpcion(a,"","Selecciona una vuelta propia");estudioOpcion(b,"","Selecciona una vuelta");
    try {locales=propias(disc,circ);}
    catch(err){console.error("No se pudieron cargar las vueltas propias:",err);estudioEstado(err.message);estudioDibujar();return;}
    locales.forEach(function(v,i){
      var id="local"+i, etiqueta="Propia · "+fmt(v.ms)+" · "+new Date(Number(v.inicio)).toLocaleString("es-ES");
      estudioOpciones[id]={vuelta:v};estudioOpcion(a,id,etiqueta);estudioOpcion(b,id,etiqueta);
    });
    if(locales.length)a.value="local0";
    if(locales.length>1)b.value="local1";
    if(!estudioPreparado){
      a.onchange=estudioSeleccionar;b.onchange=estudioSeleccionar;
      var control=document.getElementById("bleEstudioCursor");
      control.oninput=function(){estudioCursor=Number(control.value)/1000;estudioDibujar();};
      ["bleGrafVel","bleGrafMandos","bleGrafActitud"].forEach(function(id){
        var canvas=document.getElementById(id);
        function mover(e){
          var rect=canvas.getBoundingClientRect(), x=(e.clientX-rect.left)*canvas.width/rect.width;
          estudioCursor=Math.max(0,Math.min(1,(x-44)/(canvas.width-60)));
          control.value=Math.round(estudioCursor*1000);estudioDibujar();
        }
        canvas.addEventListener("pointerdown",function(e){canvas.setPointerCapture(e.pointerId);mover(e);});
        canvas.addEventListener("pointermove",function(e){if(e.pointerType==="mouse" || e.buttons)mover(e);});
      });
      estudioPreparado=true;
    }
    estudioSeleccionar();
    if(typeof modoDemo!=="undefined" && modoDemo){estudioEstado("La demo no consulta vueltas públicas.");return;}
    estudioEstado("Cargando vueltas públicas de "+circ+" · "+disc+"...");
    mxFirebaseCache.leer(FB_ROOT+"/telemetriaIndice/"+ruta(disc)+"/"+ruta(circ)+".json",forzar===true).then(function(indice){
      if(revision!==estudioRevision)return;
      var filas=[];
      Object.keys(indice||{}).forEach(function(pid){Object.keys(indice[pid]||{}).forEach(function(k){
        var v=indice[pid][k];if(v && Number(v.ms)>0)filas.push({uid:pid,clave:k,datos:v});
      });});
      filas.sort(function(x,y){return Number(x.datos.ms)-Number(y.datos.ms);});
      filas.forEach(function(f,i){
        var id="publica"+i;estudioOpciones[id]={uid:f.uid,disc:disc,circ:circ,clave:f.clave};
        estudioOpcion(b,id,"Pública · "+String(f.datos.piloto||"Piloto")+" · "+fmt(Number(f.datos.ms)));
      });
      estudioEstado((locales.length?locales.length+" vueltas propias.":"No hay vueltas propias guardadas para este circuito y categoría.")+" "+filas.length+" públicas disponibles.");
    }).catch(function(err){
      if(revision!==estudioRevision)return;
      console.error("No se pudieron cargar las vueltas públicas:",err);
      estudioEstado("No se pudieron cargar las vueltas públicas: "+err.message+". Puedes usar las vueltas locales.");
    });
  }
  var estudioSeleccionRevision=0;
  function estudioSeleccionar() {
    var revision=++estudioSeleccionRevision;
    var ids=[document.getElementById("bleEstudioA").value,document.getElementById("bleEstudioB").value];
    estudioVueltas=[null,null];estudioDibujar();
    ids.forEach(function(id,i){
      if(!id)return;
      var item=estudioOpciones[id];if(!item)return;
      var carga=item.vuelta?Promise.resolve(item.vuelta):leerVuelta(item.uid,item.disc,item.circ,item.clave);
      carga.then(function(v){
        if(revision!==estudioSeleccionRevision)return;
        estudioVueltas[i]=estudioNormalizar(v);estudioDibujar();
      }).catch(function(err){
        if(revision!==estudioSeleccionRevision)return;
        console.error("No se pudo abrir la vuelta para el estudio:",err);
        estudioEstado("No se pudo abrir la vuelta "+(i?"B":"A")+": "+err.message);estudioDibujar();
      });
    });
  }
  function estudioValor(v,canal,progreso) {
    if(!v)return null;
    var ms=v.ms*progreso, muestras=v.muestras, anterior=null;
    for(var i=0;i<muestras.length;i++){
      var m=muestras[i];
      if(m[0]===ms)return Number.isFinite(m[canal])?m[canal]:null;
      if(m[0]>ms){
        if(!anterior || !Number.isFinite(anterior[canal]) || !Number.isFinite(m[canal]))return null;
        return anterior[canal]+(m[canal]-anterior[canal])*(ms-anterior[0])/(m[0]-anterior[0]);
      }
      anterior=m;
    }
    return null;
  }
  function estudioGrafica(id,canales,minimos,maximos) {
    var canvas=document.getElementById(id), c=canvas.getContext("2d"), w=canvas.width,h=canvas.height, izq=44,der=w-16,arriba=12,abajo=h-24;
    c.fillStyle="#101e29";c.fillRect(0,0,w,h);c.font="11px sans-serif";c.fillStyle="#b6cbd0";
    c.strokeStyle="#35505c";c.lineWidth=1;
    for(var t=0;t<=4;t++){var y=arriba+(abajo-arriba)*t/4;c.beginPath();c.moveTo(izq,y);c.lineTo(der,y);c.stroke();}
    c.fillText(String(Math.round(maximos[0]*10)/10),2,arriba+4);c.fillText(String(Math.round(minimos[0]*10)/10),2,abajo);
    if(maximos.length>1){c.textAlign="right";c.fillText(String(Math.round(maximos[1]*10)/10),w-1,arriba+4);c.fillText(String(Math.round(minimos[1]*10)/10),w-1,abajo);c.textAlign="left";}
    c.fillText("0 %",izq, h-5);c.textAlign="right";c.fillText("100 %",der,h-5);c.textAlign="left";
    estudioVueltas.forEach(function(v,indice){
      if(!v)return;
      canales.forEach(function(canal){
        c.strokeStyle=canal.color;c.lineWidth=2;c.setLineDash(indice?[7,4]:[]);c.beginPath();var iniciado=false;
        v.muestras.forEach(function(m){
          var valor=canal.valor(m);
          if(!Number.isFinite(valor)){iniciado=false;return;}
          var x=izq+(der-izq)*m[0]/v.ms, y=abajo-(abajo-arriba)*(valor-minimos[canal.eje])/(maximos[canal.eje]-minimos[canal.eje]);
          if(iniciado)c.lineTo(x,y);else{c.moveTo(x,y);iniciado=true;}
        });c.stroke();
      });
    });
    c.setLineDash([]);c.strokeStyle="#fff";c.lineWidth=1;c.beginPath();c.moveTo(izq+(der-izq)*estudioCursor,arriba);c.lineTo(izq+(der-izq)*estudioCursor,abajo);c.stroke();
  }
  function estudioMapa() {
    var canvas=document.getElementById("bleGrafMapa"),c=canvas.getContext("2d"),w=canvas.width,h=canvas.height,puntos=[];
    c.fillStyle="#101e29";c.fillRect(0,0,w,h);
    estudioVueltas.forEach(function(v){if(v)v.muestras.forEach(function(m){if(Number.isFinite(m[7])&&Number.isFinite(m[8]))puntos.push(m);});});
    if(!puntos.length){c.fillStyle="#d6e8df";c.font="14px sans-serif";c.fillText("Sin coordenadas GPS disponibles",12,25);return;}
    var cos=Math.max(0.01,Math.cos(puntos[0][7]*Math.PI/180)),x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    puntos.forEach(function(m){x0=Math.min(x0,m[8]*cos);x1=Math.max(x1,m[8]*cos);y0=Math.min(y0,m[7]);y1=Math.max(y1,m[7]);});
    var escala=Math.min((w-30)/(x1-x0||1e-8),(h-30)/(y1-y0||1e-8));
    function xy(lat,lon){return [(w-(x1-x0)*escala)/2+(lon*cos-x0)*escala,(h-(y1-y0)*escala)/2+(y1-lat)*escala];}
    estudioVueltas.forEach(function(v,i){
      if(!v)return;var anterior=null;c.lineWidth=i?3:4;c.setLineDash(i?[6,4]:[]);
      v.muestras.forEach(function(m){
        if(!Number.isFinite(m[7])||!Number.isFinite(m[8])){anterior=null;return;}
        if(anterior){
          var p=xy(anterior[7],anterior[8]),q=xy(m[7],m[8]), g=m[2],fb=m[3];
          c.strokeStyle=(Number.isFinite(g)&&g<0 || Number.isFinite(fb)&&fb>0)?"#ff5964":Number.isFinite(g)&&g>0?"#3cdd92":Number.isFinite(g)?"#ffc55e":"#899ca3";
          c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.stroke();
        }
        anterior=m;
      });
      var lat=estudioValor(v,7,estudioCursor),lon=estudioValor(v,8,estudioCursor);
      if(lat!==null && lon!==null){var punto=xy(lat,lon);c.setLineDash([]);c.beginPath();c.arc(punto[0],punto[1],6,0,Math.PI*2);c.fillStyle=i?"#80dfff":"#fff";c.fill();c.strokeStyle="#000";c.stroke();}
    });
    c.setLineDash([]);
  }
  function estudioDibujar() {
    var maxVel=1,maxRoll=1,maxG=0.1;
    estudioVueltas.forEach(function(v){if(v)v.muestras.forEach(function(m){
      if(Number.isFinite(m[1]))maxVel=Math.max(maxVel,m[1]);
      if(Number.isFinite(m[5]))maxRoll=Math.max(maxRoll,Math.abs(m[5]));
      if(Number.isFinite(m[10]))maxG=Math.max(maxG,Math.abs(m[10]));
      if(Number.isFinite(m[11]))maxG=Math.max(maxG,Math.abs(m[11]));
    });});
    function campo(n){return function(m){return m[n];};}
    estudioGrafica("bleGrafVel",[{color:"#50cfff",eje:0,valor:campo(1)}],[0],[maxVel]);
    estudioGrafica("bleGrafMandos",[
      {color:"#3cdd92",eje:0,valor:function(m){return Number.isFinite(m[2])?Math.max(0,m[2]):null;}},
      {color:"#ff9d3e",eje:0,valor:function(m){return Number.isFinite(m[2])?Math.max(0,-m[2]):null;}},
      {color:"#ff5964",eje:0,valor:campo(3)}],[0],[100]);
    estudioGrafica("bleGrafActitud",[{color:"#cd89ff",eje:0,valor:campo(5)},{color:"#50dfff",eje:1,valor:campo(10)},{color:"#ffc55e",eje:1,valor:campo(11)}],[-maxRoll,-maxG],[maxRoll,maxG]);
    estudioMapa();
    var va=estudioValor(estudioVueltas[0],1,estudioCursor),vb=estudioValor(estudioVueltas[1],1,estudioCursor);
    function valor(n){return n===null?"--":n.toFixed(1);}
    document.getElementById("bleEstudioLectura").textContent="Progreso "+(estudioCursor*100).toFixed(1)+" % · A "+valor(va)+" km/h · B "+valor(vb)+" km/h · Δ A−B "+valor(va===null||vb===null?null:va-vb)+" km/h";
  }
  window.addEventListener("pagehide",parar);
  return {crear:crear,publicar:publicar,publicarSesion:publicarSesion,eliminarGps:eliminarGps,listar:listar,abrirVueltaPublica:abrirVueltaPublica,estudioActualizar:estudioActualizar};
})();
