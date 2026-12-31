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
    hist.forEach(function(d){(d.tandas||[]).forEach(function(t){if(t.circId===circ && t.telemetriaBLE)(t.telemetriaBLE.vueltasBLE||[]).forEach(function(v){if(v.muestras&&v.muestras.length)candidatas.push(Object.assign({disc:disc,circuito:circ,piloto:"Tu vuelta",setup_snapshot:t.setup_snapshot||null,moto:t.moto||t.moto_snapshot||null,sesionId:t.id||"",sesionInicio:t.inicio||0},v));});});});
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
  var estudioRevision=0, estudioOpciones={}, estudioVueltas=[null,null], estudioCursor=0, estudioPreparado=false,
    estudioEje="tiempo", estudioTimer=null, estudioCapaSatelite=false, estudioLeaflet=null,
    estudioLeafletBase=null, estudioLeafletTrazadas=null, estudioLeafletCarga=null,
    estudioReencuadrar=true, estudioTips=[], estudioDistanciaCache=new WeakMap();
  function estudioEstado(s){var el=document.getElementById("bleEstudioEstado");if(el)el.textContent=s;}
  function estudioOpcion(select,valor,texto) {
    var opcion=document.createElement("option");opcion.value=valor;opcion.textContent=texto;select.appendChild(opcion);
  }
  function estudioDistancias(v) {
    if(estudioDistanciaCache.has(v))return estudioDistanciaCache.get(v);
    var acumuladas=[],total=0,anterior=null;
    v.muestras.forEach(function(m){
      if(Number.isFinite(m[7])&&Number.isFinite(m[8])&&Math.abs(m[7])<=90&&Math.abs(m[8])<=180){
        if(anterior){
          var rad=Math.PI/180,lat1=anterior[7]*rad,lat2=m[7]*rad,dlat=lat2-lat1,dlon=(m[8]-anterior[8])*rad;
          var h=Math.sin(dlat/2)*Math.sin(dlat/2)+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dlon/2)*Math.sin(dlon/2);
          total+=12742000*Math.asin(Math.sqrt(Math.min(1,h)));
        }
        anterior=m;
      }
      acumuladas.push(total);
    });
    var datos={valores:acumuladas,total:total};
    estudioDistanciaCache.set(v,datos);return datos;
  }
  function estudioClave(v,indice) {
    if(estudioEje==="distancia"){
      var dist=estudioDistancias(v);
      return dist.total>0?dist.valores[indice]:null;
    }
    return v.muestras[indice][0];
  }
  function estudioRango(v) {
    if(!v)return 0;
    if(estudioEje==="distancia"){
      var dist=estudioDistancias(v);
      return dist.total;
    }
    return v.ms;
  }
  function estudioRangoGlobal() {
    return estudioVueltas.reduce(function(maximo,v){return Math.max(maximo,estudioRango(v));},0);
  }
  function estudioTiempo(ms) {
    var segundos=Math.max(0,Number(ms)||0)/1000;
    return Math.floor(segundos/60)+":"+String((segundos%60).toFixed(3)).padStart(6,"0");
  }
  function estudioValor(v,canal,progreso) {
    if(!v||!Number.isFinite(progreso))return null;
    var rango=estudioRango(v),global=estudioRangoGlobal();
    if(rango<=0||global<=0)return null;
    var objetivo=global*Math.max(0,Math.min(1,progreso)),anterior=null,anteriorClave=0;
    if(objetivo>rango)return null;
    for(var i=0;i<v.muestras.length;i++){
      var m=v.muestras[i],clave=estudioClave(v,i);
      if(clave===null)continue;
      if(clave===objetivo)return Number.isFinite(m[canal])?m[canal]:null;
      if(clave>objetivo){
        if(!anterior || !Number.isFinite(anterior[canal]) || !Number.isFinite(m[canal]))return null;
        var tramo=clave-anteriorClave;
        if(tramo<=0)return anterior[canal];
        return anterior[canal]+(m[canal]-anterior[canal])*(objetivo-anteriorClave)/tramo;
      }
      anterior=m;anteriorClave=clave;
    }
    return anterior&&Number.isFinite(anterior[canal])?anterior[canal]:null;
  }
  function estudioDatoMuestra(v,progreso) {
    if(!v)return null;
    var resultado=[];
    for(var i=0;i<16;i++)resultado.push(estudioValor(v,i,progreso));
    return resultado;
  }
  function estudioActivos() {
    var activa=(mxGar._s.motos[mxGar._s.idx]||{}), vuelta=estudioVueltas[0], moto=vuelta&&vuelta.moto||activa;
    var modelo=String(moto.modelo||moto.nombre||"Moto activa");
    if(moto.dorsal)modelo+=" · #"+moto.dorsal;
    document.getElementById("bleEstudioMoto").textContent=modelo;
    document.getElementById("bleEstudioCircuito").textContent=String(vuelta&&vuelta.circuito||circNom||"Circuito activo")+" · "+String(vuelta&&vuelta.disc||activa.disc||"MX");
    var boton=document.getElementById("bleEstudioSetupBoton"),panel=document.getElementById("bleEstudioSetup");
    var snapshot=vuelta&&vuelta.setup_snapshot;
    boton.disabled=!snapshot;
    boton.setAttribute("aria-expanded",String(!panel.hidden));
    if(snapshot)panel.textContent=JSON.stringify(snapshot,null,2);
    else{panel.textContent="Este registro no incluye una captura de setup.";panel.hidden=true;boton.setAttribute("aria-expanded","false");}
  }
  function estudioPrepararControles() {
    if(estudioPreparado)return;
    var a=document.getElementById("bleEstudioA"),b=document.getElementById("bleEstudioB");
    var control=document.getElementById("bleEstudioCursor");
    a.onchange=estudioSeleccionar;b.onchange=estudioSeleccionar;
    control.oninput=function(){estudioCursor=Number(control.value)/1000;estudioDibujar();};
    document.getElementById("bleEstudioEje").onchange=function(){estudioEje=this.value;estudioReencuadrar=true;estudioDibujar();};
    document.getElementById("bleEstudioVelocidad").onchange=function(){if(estudioTimer)estudioIniciarReplay();};
    document.getElementById("bleEstudioPlay").onclick=function(){if(estudioTimer)estudioDetenerReplay();else estudioIniciarReplay();};
    document.getElementById("bleEstudioCapa").onclick=estudioAlternarMapa;
    document.getElementById("bleEstudioCompartir").onclick=estudioCompartir;
    document.getElementById("bleEstudioSetupBoton").onclick=function(){
      var vuelta=estudioVueltas[0],panel=document.getElementById("bleEstudioSetup");
      if(!vuelta||!vuelta.setup_snapshot)return;
      panel.textContent=JSON.stringify(vuelta.setup_snapshot,null,2);
      panel.hidden=!panel.hidden;this.setAttribute("aria-expanded",String(!panel.hidden));
    };
    ["bleGrafVel","bleGrafMandos","bleGrafActitud","bleGrafG"].forEach(function(id){
      var canvas=document.getElementById(id);
      function mover(e){
        var rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*canvas.width/rect.width;
        estudioCursor=Math.max(0,Math.min(1,(x-44)/(canvas.width-60)));
        control.value=Math.round(estudioCursor*1000);estudioDibujar();
      }
      canvas.addEventListener("pointerdown",function(e){canvas.setPointerCapture(e.pointerId);mover(e);});
      canvas.addEventListener("pointermove",function(e){if(e.pointerType==="mouse"||e.buttons)mover(e);});
    });
    estudioPreparado=true;
  }
  function estudioNormalizar(v) {
    if(!v || !Array.isArray(v.muestras) || !Number.isFinite(Number(v.ms)) || Number(v.ms)<=0)
      throw new Error("La vuelta no contiene tiempos y muestras válidos.");
    var muestras=v.muestras.filter(function(m){return Array.isArray(m) && Number.isFinite(m[0]) && m[0]>=0 && m[0]<=Number(v.ms);}).slice().sort(function(a,b){return a[0]-b[0];});
    if(!muestras.length)throw new Error("La vuelta no contiene muestras válidas dentro de su duración.");
    return Object.assign({},v,{ms:Number(v.ms),muestras:muestras});
  }
  function estudioParticipantesSala() {
    if(typeof amistosaId!=="undefined"&&amistosaId&&typeof amistosaCache!=="undefined")
      return Object.keys(amistosaCache.pilotos||{});
    if(typeof rootCache==="undefined"||!rootCache.sala)return [];
    var monitor=rootCache.sala.monitor;
    if(monitor&&monitor.estado==="ACTIVO")return Object.keys(monitor.participantes||{});
    return [];
  }
  function estudioActualizar(forzar) {
    var revision=++estudioRevision, a=document.getElementById("bleEstudioA"), b=document.getElementById("bleEstudioB");
    var disc=(mxGar._s.motos[mxGar._s.idx]||{}).disc||"MX", circ=circId, locales;
    estudioDetenerReplay();estudioEje=document.getElementById("bleEstudioEje").value||"tiempo";
    estudioOpciones={};estudioVueltas=[null,null];a.replaceChildren();b.replaceChildren();
    estudioOpcion(a,"","Selecciona una vuelta propia");estudioOpcion(b,"","Selecciona una vuelta");
    try {locales=propias(disc,circ);}
    catch(err){console.error("No se pudieron cargar las vueltas propias:",err);estudioEstado(err.message);estudioDibujar();return;}
    locales.forEach(function(v,i){
      var id="local"+i, etiqueta=v.tipo==="cajaNegra"?
        "📦 "+new Date(Number(v.inicio)||Date.now()).toLocaleString("es-ES",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+
          " · Caja Negra ("+Math.floor(Number(v.ms)/60000)+"m "+String(Math.floor(Number(v.ms)/1000)%60).padStart(2,"0")+"s)":
        "Vuelta propia · "+fmt(v.ms)+" · "+new Date(Number(v.inicio)||Date.now()).toLocaleString("es-ES");
      estudioOpciones[id]={vuelta:v};estudioOpcion(a,id,etiqueta);estudioOpcion(b,id,etiqueta);
    });
    if(locales.length){
      var recordLocal=locales.slice().sort(function(x,y){return Number(x.ms)-Number(y.ms);})[0];
      estudioOpciones.recordLocal={vuelta:recordLocal};estudioOpcion(b,"recordLocal","Récord histórico con telemetría · "+fmt(recordLocal.ms));
    }
    if(locales.length)a.value="local0";
    if(locales.length>1)b.value="local1";
    else if(locales.length)b.value="recordLocal";
    estudioPrepararControles();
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
      var uidActual=localStorage.getItem("mxp_uid"), ajenas=filas.filter(function(f){return f.uid!==uidActual;});
      var participantes=estudioParticipantesSala(), mejoresSala=ajenas.filter(function(f){return participantes.indexOf(f.uid)>=0;});
      if(ajenas.length){
        var mejor=ajenas[0], idMejor="mejorCompartida";
        estudioOpciones[idMejor]={uid:mejor.uid,disc:disc,circ:circ,clave:mejor.clave};
        estudioOpcion(b,idMejor,"Mejor compartida del circuito · "+String(mejor.datos.piloto||"Piloto")+" · "+fmt(Number(mejor.datos.ms)));
      }
      if(mejoresSala.length){
        var mejorSala=mejoresSala[0];
        estudioOpciones.mejorSala={uid:mejorSala.uid,disc:disc,circ:circ,clave:mejorSala.clave};
        estudioOpcion(b,"mejorSala","Mejor de la sala · "+String(mejorSala.datos.piloto||"Piloto")+" · "+fmt(Number(mejorSala.datos.ms)));
      }
      filas.forEach(function(f,i){
        var id="publica"+i;estudioOpciones[id]={uid:f.uid,disc:disc,circ:circ,clave:f.clave};
        estudioOpcion(b,id,"Pública · "+String(f.datos.piloto||"Piloto")+" · "+fmt(Number(f.datos.ms)));
      });
      if(locales.length===1&&mejoresSala.length)b.value="mejorSala";
      else if(locales.length===1&&ajenas.length)b.value="mejorCompartida";
      estudioSeleccionar();
      estudioEstado((locales.length?locales.length+" vueltas propias.":"No hay vueltas propias guardadas para este circuito y categoría.")+" "+filas.length+" públicas disponibles.");
    }).catch(function(err){
      if(revision!==estudioRevision)return;
      console.error("No se pudieron cargar las vueltas públicas:",err);
      estudioEstado("No se pudieron cargar las vueltas públicas: "+err.message+". Puedes usar las vueltas locales.");
    });
  }
  var estudioSeleccionRevision=0, estudioTipsA=null, estudioTipsB=null, estudioTipsEje="",
    estudioLeafletFirmaA=null, estudioLeafletFirmaB=null, estudioLeafletFirmaEje="";
  function estudioSeleccionar() {
    estudioDetenerReplay();var revision=++estudioSeleccionRevision;
    var ids=[document.getElementById("bleEstudioA").value,document.getElementById("bleEstudioB").value];
    estudioVueltas=[null,null];estudioReencuadrar=true;estudioActivos();estudioDibujar();
    ids.forEach(function(id,i){
      if(!id)return;
      var item=estudioOpciones[id];if(!item)return;
      var carga=item.vuelta?Promise.resolve(item.vuelta):leerVuelta(item.uid,item.disc,item.circ,item.clave);
      carga.then(function(v){
        if(revision!==estudioSeleccionRevision)return;
        estudioVueltas[i]=estudioNormalizar(v);estudioReencuadrar=true;estudioActivos();estudioDibujar();
      }).catch(function(err){
        if(revision!==estudioSeleccionRevision)return;
        console.error("No se pudo abrir la vuelta para el estudio:",err);
        estudioEstado("No se pudo abrir la vuelta "+(i?"B":"A")+": "+err.message);estudioDibujar();
      });
    });
  }
  function estudioSeleccionarReciente() {
    var a=document.getElementById("bleEstudioA"),b=document.getElementById("bleEstudioB");
    var ids=Object.keys(estudioOpciones).filter(function(id){return /^local\d+$/.test(id);});
    if(!ids.length)return false;
    ids.sort(function(x,y){
      var xv=estudioOpciones[x].vuelta,yv=estudioOpciones[y].vuelta;
      return Number(yv.inicio||0)-Number(xv.inicio||0)||Number(y.slice(5))-Number(x.slice(5));
    });
    a.value=ids[0];
    b.value=estudioOpciones.recordLocal?"recordLocal":ids.slice().sort(function(x,y){
      return Number(estudioOpciones[x].vuelta.ms)-Number(estudioOpciones[y].vuelta.ms);
    })[0];
    estudioSeleccionar();
    return true;
  }
  function estudioProgresoMuestra(v,indice) {
    var rango=estudioRangoGlobal(),clave=estudioClave(v,indice);
    return rango>0&&clave!==null?clave/rango:null;
  }
  function estudioGrafica(id,canales,minimos,maximos) {
    var canvas=document.getElementById(id),c=canvas.getContext("2d"),w=canvas.width,h=canvas.height,izq=44,der=w-16,arriba=12,abajo=h-24;
    c.fillStyle="#0d1218";c.fillRect(0,0,w,h);c.font="11px sans-serif";c.fillStyle="#8895a5";c.strokeStyle="#27313c";c.lineWidth=1;
    for(var t=0;t<=4;t++){var y=arriba+(abajo-arriba)*t/4;c.beginPath();c.moveTo(izq,y);c.lineTo(der,y);c.stroke();}
    c.textAlign="left";c.fillText(String(Math.round(maximos[0]*10)/10),2,arriba+4);c.fillText(String(Math.round(minimos[0]*10)/10),2,abajo);
    if(maximos.length>1){c.textAlign="right";c.fillText(String(Math.round(maximos[1]*10)/10),w-1,arriba+4);c.fillText(String(Math.round(minimos[1]*10)/10),w-1,abajo);}
    c.textAlign="left";c.fillText(estudioEje==="distancia"?"0 m":"0 s",izq,h-5);c.textAlign="right";
    var rangoGlobal=estudioRangoGlobal(),etiquetaFinal=estudioEje==="distancia"?Math.round(rangoGlobal)+" m":(rangoGlobal/1000).toFixed(1)+" s";
    c.fillText(rangoGlobal?etiquetaFinal:"--",der,h-5);c.textAlign="left";
    estudioVueltas.forEach(function(v,indice){
      if(!v)return;
      canales.forEach(function(canal){
        c.strokeStyle=indice?"#f8fafc":canal.color;c.lineWidth=2;c.setLineDash(indice?[7,4]:[]);c.beginPath();var iniciado=false;
        v.muestras.forEach(function(m,j){
          var valor=canal.valor(m);
          var progreso=estudioProgresoMuestra(v,j);
          if(!Number.isFinite(valor)||progreso===null){iniciado=false;return;}
          var x=izq+(der-izq)*progreso,rango=maximos[canal.eje]-minimos[canal.eje]||1;
          var y=abajo-(abajo-arriba)*(valor-minimos[canal.eje])/rango;
          if(iniciado)c.lineTo(x,y);else{c.moveTo(x,y);iniciado=true;}
        });c.stroke();
      });
    });
    c.setLineDash([]);c.strokeStyle="#a855f7";c.lineWidth=1.5;c.beginPath();c.moveTo(izq+(der-izq)*estudioCursor,arriba);c.lineTo(izq+(der-izq)*estudioCursor,abajo);c.stroke();
  }
  function estudioPuntosGps() {
    var puntos=[];
    estudioVueltas.forEach(function(v){if(v)v.muestras.forEach(function(m){if(Number.isFinite(m[7])&&Number.isFinite(m[8])&&Math.abs(m[7])<=90&&Math.abs(m[8])<=180)puntos.push(m);});});
    return puntos;
  }
  function estudioSectores(v) {
    if(!v)return [];
    var datos=estudioDistancias(v),total=datos.total,resultado=[];
    [1,2].forEach(function(n){
      var objetivo=total>0?total*n/3:v.ms*n/3,punto=null;
      for(var i=0;i<v.muestras.length;i++){
        var m=v.muestras[i],medida=total>0?datos.valores[i]:m[0];
        if(medida>=objetivo&&Number.isFinite(m[7])&&Number.isFinite(m[8])){punto=m;break;}
      }
      if(punto)resultado.push({nombre:"S"+n,lat:punto[7],lon:punto[8]});
    });
    return resultado;
  }
  function estudioColorSegmento(m) {
    var gas=Number.isFinite(m[2])?Math.max(0,m[2]):null;
    var freno=Math.max(Number.isFinite(m[3])?m[3]:0,Number.isFinite(m[2])?Math.max(0,-m[2]):0);
    if(freno>=5)return "#ef4444";
    if(gas!==null&&gas>=5)return "#22c55e";
    return "#a9a078";
  }
  function estudioDibujarNumero(c,x,y,n) {
    c.beginPath();c.arc(x,y,12,0,Math.PI*2);c.fillStyle="#f8fafc";c.fill();c.strokeStyle="#101820";c.lineWidth=2;c.stroke();
    c.fillStyle="#0d1015";c.font="bold 12px sans-serif";c.textAlign="center";c.textBaseline="middle";c.fillText(String(n),x,y);c.textAlign="left";c.textBaseline="alphabetic";
  }
  function estudioMapa() {
    var canvas=document.getElementById("bleGrafMapa"),c=canvas.getContext("2d"),w=canvas.width,h=canvas.height,puntos=estudioPuntosGps();
    c.fillStyle="#0a0d12";c.fillRect(0,0,w,h);c.strokeStyle="#161d26";c.lineWidth=1;
    for(var grid=0;grid<8;grid++){c.beginPath();c.moveTo(grid*w/8,0);c.lineTo(grid*w/8,h);c.stroke();c.beginPath();c.moveTo(0,grid*h/8);c.lineTo(w,grid*h/8);c.stroke();}
    if(!puntos.length){c.fillStyle="#aab5c3";c.font="14px sans-serif";c.fillText("Sin coordenadas GPS disponibles para estas vueltas",18,28);return;}
    var cos=Math.max(.01,Math.cos(puntos[0][7]*Math.PI/180)),x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    puntos.forEach(function(m){x0=Math.min(x0,m[8]*cos);x1=Math.max(x1,m[8]*cos);y0=Math.min(y0,m[7]);y1=Math.max(y1,m[7]);});
    var escala=Math.min((w-64)/(x1-x0||1e-8),(h-64)/(y1-y0||1e-8));
    function xy(lat,lon){return [32+(w-64-(x1-x0)*escala)/2+(lon*cos-x0)*escala,32+(h-64-(y1-y0)*escala)/2+(y1-lat)*escala];}
    estudioVueltas.forEach(function(v,indice){
      if(!v)return;var anterior=null;c.lineWidth=indice?3:4;c.setLineDash(indice?[7,5]:[]);
      v.muestras.forEach(function(m){
        if(!Number.isFinite(m[7])||!Number.isFinite(m[8])){anterior=null;return;}
        if(anterior){
          var p=xy(anterior[7],anterior[8]),q=xy(m[7],m[8]);
          c.strokeStyle=indice?"#f8fafc":estudioColorSegmento(m);c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.stroke();
        }
        anterior=m;
      });
      if(!indice){
        estudioSectores(v).forEach(function(sector){var s=xy(sector.lat,sector.lon);c.setLineDash([]);c.beginPath();c.arc(s[0],s[1],7,0,Math.PI*2);c.fillStyle="#a855f7";c.fill();c.fillStyle="#fff";c.font="bold 10px sans-serif";c.fillText(sector.nombre,s[0]+9,s[1]-7);});
        var inicio=v.muestras.find(function(m){return Number.isFinite(m[7])&&Number.isFinite(m[8]);});
        if(inicio){var meta=xy(inicio[7],inicio[8]);c.fillStyle="#22c55e";c.beginPath();c.arc(meta[0],meta[1],5,0,Math.PI*2);c.fill();c.fillStyle="#e8edf4";c.font="bold 10px sans-serif";c.fillText("META",meta[0]+8,meta[1]+4);}
      }
    });
    c.setLineDash([]);
    estudioTips.forEach(function(t,i){var lat=estudioValor(estudioVueltas[0],7,t.progreso),lon=estudioValor(estudioVueltas[0],8,t.progreso);if(lat!==null&&lon!==null){var q=xy(lat,lon);estudioDibujarNumero(c,q[0],q[1],i+1);}});
    estudioVueltas.forEach(function(v,i){
      if(!v)return;var lat=estudioValor(v,7,estudioCursor),lon=estudioValor(v,8,estudioCursor);
      if(lat===null||lon===null)return;
      var q=xy(lat,lon);c.beginPath();c.arc(q[0],q[1],7,0,Math.PI*2);c.fillStyle=i?"#f8fafc":"#22c55e";c.fill();c.strokeStyle="#0b0e14";c.lineWidth=2;c.stroke();
    });
  }
  function estudioCargarLeaflet() {
    if(!document.querySelector('link[href*="leaflet.css"]')){
      var css=document.createElement("link");css.id="mxTelemetriaLeafletCss";css.rel="stylesheet";css.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";css.crossOrigin="anonymous";document.head.appendChild(css);
    }
    if(window.L)return Promise.resolve(window.L);
    if(estudioLeafletCarga)return estudioLeafletCarga;
    estudioLeafletCarga=new Promise(function(resolve,reject){
      var url="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",script=document.querySelector('script[src="'+url+'"]');
      function exito(){if(window.L)resolve(window.L);else{estudioLeafletCarga=null;reject(new Error("Leaflet se cargó sin inicializar la biblioteca."));}}
      function fallo(){estudioLeafletCarga=null;reject(new Error("No se pudo cargar Leaflet para la vista satélite."));}
      if(script){script.addEventListener("load",exito,{once:true});script.addEventListener("error",fallo,{once:true});if(window.L)exito();return;}
      script=document.createElement("script");script.src=url;script.crossOrigin="anonymous";script.onload=exito;script.onerror=fallo;document.head.appendChild(script);
    });
    return estudioLeafletCarga;
  }
  function estudioBaseLeaflet(L,tipo) {
    if(estudioLeafletBase&&estudioLeaflet)estudioLeaflet.removeLayer(estudioLeafletBase);
    var esSatelite=tipo==="satelite", fallos=0;
    var url=esSatelite?"https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg":"https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
    var atribucion=esSatelite?'© <a href="https://www.ign.es/" target="_blank" rel="noopener">IGN España · PNOA</a>':'© <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a> © OpenStreetMap';
    estudioLeafletBase=L.tileLayer(url,{maxZoom:19,attribution:atribucion,subdomains:"abcd"});
    estudioLeafletBase.on("tileerror",function(){
      if(!esSatelite||++fallos<3||!estudioLeaflet)return;
      estudioLeaflet.removeLayer(estudioLeafletBase);
      estudioLeafletBase=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:'Tiles © <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a>'}).addTo(estudioLeaflet);
    });
    estudioLeafletBase.addTo(estudioLeaflet);
  }
  function estudioClaseMapa(m) {
    var gas=Number.isFinite(m[2])?Math.max(0,m[2]):0;
    var freno=Math.max(Number.isFinite(m[3])?m[3]:0,Number.isFinite(m[2])?Math.max(0,-m[2]):0);
    return freno>=5?"freno":gas>=5?"gas":"coast";
  }
  function estudioActualizarLeaflet() {
    if(!estudioLeaflet||!estudioLeafletTrazadas)return;
    var L=window.L;
    if(estudioVueltas[0]!==estudioLeafletFirmaA||estudioVueltas[1]!==estudioLeafletFirmaB||estudioEje!==estudioLeafletFirmaEje){
      estudioLeafletFirmaA=estudioVueltas[0];estudioLeafletFirmaB=estudioVueltas[1];estudioLeafletFirmaEje=estudioEje;estudioLeafletTrazadas.clearLayers();
      estudioVueltas.forEach(function(v,indice){
        if(!v)return;
        var puntos=v.muestras.filter(function(m){return Number.isFinite(m[7])&&Number.isFinite(m[8])&&Math.abs(m[7])<=90&&Math.abs(m[8])<=180;});
        if(indice){
          if(puntos.length>1)L.polyline(puntos.map(function(m){return [m[7],m[8]];}),{color:"#f8fafc",weight:3,dashArray:"8 7",opacity:.95}).addTo(estudioLeafletTrazadas);
        }else{
          var grupo=[],clase=null;
          function cerrarGrupo(){if(grupo.length>1)L.polyline(grupo,{color:clase==="freno"?"#ef4444":clase==="gas"?"#22c55e":"#a9a078",weight:4,opacity:.95}).addTo(estudioLeafletTrazadas);grupo=[];}
          for(var j=0;j<v.muestras.length;j++){
            var m=v.muestras[j];
            if(!Number.isFinite(m[7])||!Number.isFinite(m[8])){cerrarGrupo();clase=null;continue;}
            var nueva=estudioClaseMapa(m);
            if(clase!==null&&clase!==nueva)cerrarGrupo();
            clase=nueva;grupo.push([m[7],m[8]]);
          }
          cerrarGrupo();
          var inicio=puntos[0];
          if(inicio)L.circleMarker([inicio[7],inicio[8]],{radius:6,color:"#22c55e",fillColor:"#22c55e",fillOpacity:1}).bindTooltip("META").addTo(estudioLeafletTrazadas);
          estudioSectores(v).forEach(function(s){L.circleMarker([s.lat,s.lon],{radius:5,color:"#c084fc",fillColor:"#a855f7",fillOpacity:1}).bindTooltip(s.nombre).addTo(estudioLeafletTrazadas);});
          estudioTips.forEach(function(t,i){
            var lat=estudioValor(v,7,t.progreso),lon=estudioValor(v,8,t.progreso);
            if(lat!==null&&lon!==null)L.marker([lat,lon],{icon:L.divIcon({className:"ble-estudio-tip-marker",html:String(i+1),iconSize:[26,26],iconAnchor:[13,13]})}).addTo(estudioLeafletTrazadas);
          });
          v.muestras.forEach(function(m,j){
            var flags=Number(m[16])||0;
            [[1,"META","🏁"],[2,"CAÍDA","⚠️"],[4,"SALTO","🚀"]].forEach(function(evento){
              if(!(flags&evento[0])||!Number.isFinite(m[7])||!Number.isFinite(m[8]))return;
              var marcador=L.marker([m[7],m[8]],{icon:L.divIcon({
                className:"ble-estudio-event-marker",html:evento[2],iconSize:[28,28],iconAnchor:[14,14]
              })}).bindTooltip(evento[1]);
              marcador.on("click",function(){
                var progreso=estudioProgresoMuestra(v,j);
                if(progreso===null)return;
                estudioCursor=progreso;
                var control=document.getElementById("bleEstudioCursor");
                if(control)control.value=Math.round(progreso*1000);
                estudioDibujar();
              });
              marcador.addTo(estudioLeafletTrazadas);
            });
          });
        }
      });
      if(estudioReencuadrar){
        var coords=[];estudioVueltas.forEach(function(v){if(v)v.muestras.forEach(function(m){if(Number.isFinite(m[7])&&Number.isFinite(m[8]))coords.push([m[7],m[8]]);});});
        if(coords.length)estudioLeaflet.fitBounds(L.latLngBounds(coords).pad(.12),{maxZoom:18});
        estudioReencuadrar=false;
      }
    }
    var puntosReplay=[];
    estudioVueltas.forEach(function(v,i){
      if(!v)return;var lat=estudioValor(v,7,estudioCursor),lon=estudioValor(v,8,estudioCursor);
      if(lat!==null&&lon!==null)puntosReplay.push({lat:lat,lon:lon,color:i?"#f8fafc":"#22c55e"});
    });
    if(estudioLeafletMoviles)estudioLeafletMoviles.clearLayers();
    estudioLeafletMoviles=L.layerGroup().addTo(estudioLeaflet);
    puntosReplay.forEach(function(p){L.circleMarker([p.lat,p.lon],{radius:7,color:"#0b0e14",weight:2,fillColor:p.color,fillOpacity:1}).addTo(estudioLeafletMoviles);});
  }
  var estudioLeafletMoviles=null;
  function estudioAlternarMapa() {
    var boton=document.getElementById("bleEstudioCapa"),canvas=document.getElementById("bleGrafMapa"),contenedor=document.getElementById("bleEstudioLeaflet");
    if(estudioCapaSatelite){
      estudioCapaSatelite=false;canvas.hidden=false;contenedor.hidden=true;boton.textContent="🛰️ VISTA SATÉLITE";boton.setAttribute("aria-pressed","false");
      estudioDibujar();return;
    }
    if(!estudioPuntosGps().length){estudioEstado("No hay coordenadas GPS compartidas para abrir el mapa.");return;}
    estudioCargarLeaflet().then(function(L){
      contenedor.hidden=false;
      if(!estudioLeaflet){
        estudioLeaflet=L.map(contenedor,{zoomControl:true,preferCanvas:true});
        estudioLeafletTrazadas=L.layerGroup().addTo(estudioLeaflet);estudioBaseLeaflet(L,"satelite");
      }else estudioBaseLeaflet(L,"satelite");
      estudioCapaSatelite=true;canvas.hidden=true;contenedor.hidden=false;boton.textContent="🌑 FONDO TÉCNICO";boton.setAttribute("aria-pressed","true");
      setTimeout(function(){estudioLeaflet.invalidateSize();estudioReencuadrar=true;estudioActualizarLeaflet();},0);
    }).catch(function(err){console.error("No se pudo abrir el mapa satélite de telemetría:",err);estudioEstado(err.message);});
  }
  function estudioGenerarTips() {
    var a=estudioVueltas[0],b=estudioVueltas[1],resultado=[];
    if(!a)return resultado;
    function inicioFrenada(v) {
      if(!v)return null;
      for(var i=0;i<v.muestras.length;i++){
        var m=v.muestras[i],freno=Math.max(Number.isFinite(m[3])?m[3]:0,Number.isFinite(m[2])?Math.max(0,-m[2]):0);
        if(freno>=5)return estudioProgresoMuestra(v,i);
      }
      return null;
    }
    var indiceFreno=0,picoFreno=-1;
    a.muestras.forEach(function(m,i){var freno=Math.max(Number.isFinite(m[3])?m[3]:0,Number.isFinite(m[2])?Math.max(0,-m[2]):0);if(freno>picoFreno){picoFreno=freno;indiceFreno=i;}});
    var progFreno=inicioFrenada(a),progFrenoB=inicioFrenada(b),hayFrenadaA=progFreno!==null;
    if(progFreno===null)progFreno=estudioProgresoMuestra(a,indiceFreno);
    var velA=estudioValor(a,1,progFreno),velB=estudioValor(b,1,progFreno);
    var timingFreno=!hayFrenadaA||progFrenoB===null?"":progFreno<progFrenoB?" · frenas antes que la referencia.":progFreno>progFrenoB?" · frenas después que la referencia.":" · punto de frenada alineado.";
    resultado.push({progreso:progFreno,texto:"Frenada · pico "+(picoFreno>0?picoFreno.toFixed(0)+" %":"sin freno registrado")+(velA!==null&&velB!==null?" · "+velA.toFixed(1)+" vs "+velB.toFixed(1)+" km/h.":" · compara la entrada de esta curva.")+timingFreno});
    var totalCoastA=0,totalCoastB=0,mejorCoast=0,progCoast=0;
    function coasting(v,esA){
      if(!v)return;var total=0,racha=0,rachaInicio=0,mejor=0,centro=0;
      for(var i=1;i<v.muestras.length;i++){
        var anterior=v.muestras[i-1],actual=v.muestras[i],dt=Math.max(0,actual[0]-anterior[0]);
        var coast=[anterior,actual].every(function(m){var gas=Number.isFinite(m[2])?Math.max(0,m[2]):0;var freno=Math.max(Number.isFinite(m[3])?m[3]:0,Number.isFinite(m[2])?Math.max(0,-m[2]):0);return gas<5&&freno<5;});
        if(coast){total+=dt;if(!racha)rachaInicio=anterior[0];racha+=dt;if(racha>mejor){mejor=racha;centro=(rachaInicio+actual[0])/2;}}
        else racha=0;
      }
      if(esA){
        totalCoastA=total;mejorCoast=mejor;
        var indiceCentro=0,diferenciaCentro=Infinity;
        v.muestras.forEach(function(m,i){var diferencia=Math.abs(m[0]-centro);if(diferencia<diferenciaCentro){diferenciaCentro=diferencia;indiceCentro=i;}});
        progCoast=estudioProgresoMuestra(v,indiceCentro);
      }
      else totalCoastB=total;
    }
    coasting(a,true);coasting(b,false);
    if(!mejorCoast)progCoast=0;
    resultado.push({progreso:progCoast,texto:"Aceleración / coasting · tiempo muerto total A "+(totalCoastA/1000).toFixed(2)+" s"+(b?" · B "+(totalCoastB/1000).toFixed(2)+" s":"")+"."});
    var indiceRoll=0,diferenciaRoll=-1;
    a.muestras.forEach(function(m,i){
      if(!Number.isFinite(m[5]))return;
      var progreso=estudioProgresoMuestra(a,i),rollB=estudioValor(b,5,progreso),diferencia=rollB===null?Math.abs(m[5]):Math.abs(m[5]-rollB);
      if(diferencia>diferenciaRoll){diferenciaRoll=diferencia;indiceRoll=i;}
    });
    var progresoRoll=estudioProgresoMuestra(a,indiceRoll),rollA=estudioValor(a,5,progresoRoll),rollRef=estudioValor(b,5,progresoRoll);
    var caidaA=Boolean(a.caida||a.caidaDetectada||Array.isArray(a.caidas)&&a.caidas.length);
    resultado.push({progreso:progresoRoll,texto:caidaA?"Inclinación / caída · hay una caída registrada en esta vuelta.":"Paso por curva · Roll "+(rollA===null?"--":rollA.toFixed(1)+"°")+(rollRef===null?" · referencia no disponible.":" frente a "+rollRef.toFixed(1)+"° de referencia.")});
    return resultado;
  }
  function estudioPintarTips() {
    var lista=document.getElementById("bleEstudioTips");lista.replaceChildren();
    estudioTips.forEach(function(t,i){
      var li=document.createElement("li"),boton=document.createElement("button");
      boton.type="button";boton.textContent=t.texto;boton.onclick=function(){
        if(!Number.isFinite(t.progreso)){estudioEstado("No se puede ubicar este tip porque falta GPS en la Vuelta A.");return;}
        estudioCursor=t.progreso;document.getElementById("bleEstudioCursor").value=Math.round(estudioCursor*1000);estudioDibujar();
      };
      li.appendChild(boton);lista.appendChild(li);
    });
    var a=estudioVueltas[0],b=estudioVueltas[1];
    document.getElementById("bleEstudioCoasting").textContent="COASTING TOTAL · A "+estudioCoastingTexto(a)+(b?" · B "+estudioCoastingTexto(b):"");
  }
  function estudioCoastingTexto(v) {
    if(!v)return "--";
    var total=0;
    for(var i=1;i<v.muestras.length;i++){
      var antes=v.muestras[i-1],actual=v.muestras[i],dt=Math.max(0,actual[0]-antes[0]);
      if([antes,actual].every(function(m){var gas=Number.isFinite(m[2])?Math.max(0,m[2]):0;var freno=Math.max(Number.isFinite(m[3])?m[3]:0,Number.isFinite(m[2])?Math.max(0,-m[2]):0);return gas<5&&freno<5;}))total+=dt;
    }
    return (total/1000).toFixed(2)+" s";
  }
  function estudioPintarLap(indice,progreso) {
    var v=estudioVueltas[indice],titulo=document.getElementById(indice?"bleEstudioTituloB":"bleEstudioTituloA"),datos=document.getElementById(indice?"bleEstudioDatosB":"bleEstudioDatosA");
    titulo.textContent=(indice?"VUELTA B · ":"VUELTA A · ")+(v?fmt(v.ms):"--:--.--");
    datos.replaceChildren();
    if(!v){datos.textContent="Selecciona una vuelta con muestras disponibles.";return;}
    var muestra=estudioDatoMuestra(v,progreso);
    var tiempoA=estudioVueltas[0]?estudioValor(estudioVueltas[0],0,progreso):null;
    var tiempoB=estudioVueltas[1]?estudioValor(estudioVueltas[1],0,progreso):null;
    var delta=Number.isFinite(tiempoA)&&Number.isFinite(tiempoB)?tiempoA-tiempoB:null;
    var valores=[
      ["Velocidad",Number.isFinite(muestra[1])?muestra[1].toFixed(1)+" km/h":"--"],
      ["Roll",Number.isFinite(muestra[5])?muestra[5].toFixed(1)+"°":"--"],
      ["Gas",Number.isFinite(muestra[2])?Math.max(0,muestra[2]).toFixed(0)+" %":"--"],
      ["Freno",Number.isFinite(muestra[3])||Number.isFinite(muestra[2])?Math.max(Number.isFinite(muestra[3])?muestra[3]:0,Number.isFinite(muestra[2])?Math.max(0,-muestra[2]):0).toFixed(0)+" %":"--"],
      ["Delta A−B",Number.isFinite(delta)?(delta>=0?"+":"")+ (delta/1000).toFixed(3)+" s":"--"]
    ];
    valores.forEach(function(item){var span=document.createElement("span"),strong=document.createElement("strong");span.textContent=item[0];strong.textContent=item[1];datos.append(span,strong);});
  }
  function estudioDibujar() {
    var maxVel=1,maxRoll=1,maxG=0.1,maxDireccion=1;
    estudioVueltas.forEach(function(v){if(v)v.muestras.forEach(function(m){
      if(Number.isFinite(m[1]))maxVel=Math.max(maxVel,m[1]);
      if(Number.isFinite(m[5]))maxRoll=Math.max(maxRoll,Math.abs(m[5]));
      if(Number.isFinite(m[4]))maxDireccion=Math.max(maxDireccion,Math.abs(m[4]));
      if(Number.isFinite(m[9]))maxG=Math.max(maxG,Math.abs(m[9]));
      if(Number.isFinite(m[10]))maxG=Math.max(maxG,Math.abs(m[10]));
    });});
    function campo(n){return function(m){return m[n];};}
    estudioGrafica("bleGrafVel",[{color:"#22c55e",eje:0,valor:campo(1)}],[0],[maxVel]);
    estudioGrafica("bleGrafMandos",[
      {color:"#22c55e",eje:0,valor:function(m){return Number.isFinite(m[2])?Math.max(0,m[2]):null;}},
      {color:"#ef4444",eje:0,valor:function(m){return Number.isFinite(m[2])?Math.max(0,-m[2]):null;}},
      {color:"#f97316",eje:0,valor:campo(3)}],[0],[100]);
    estudioGrafica("bleGrafActitud",[{color:"#a855f7",eje:0,valor:campo(5)},{color:"#38bdf8",eje:1,valor:campo(4)}],[-maxRoll,-maxDireccion],[maxRoll,maxDireccion]);
    estudioGrafica("bleGrafG",[{color:"#f97316",eje:0,valor:campo(9)},{color:"#38bdf8",eje:1,valor:campo(10)}],[-maxG,-maxG],[maxG,maxG]);
    if(estudioTipsA!==estudioVueltas[0]||estudioTipsB!==estudioVueltas[1]||estudioTipsEje!==estudioEje){
      estudioTipsA=estudioVueltas[0];estudioTipsB=estudioVueltas[1];estudioTipsEje=estudioEje;
      estudioTips=estudioGenerarTips();estudioPintarTips();estudioLeafletFirmaA=null;estudioLeafletFirmaB=null;
    }
    estudioMapa();
    if(estudioLeaflet&&estudioCapaSatelite)estudioActualizarLeaflet();
    var tiempo=estudioValor(estudioVueltas[0],0,estudioCursor);
    document.getElementById("bleEstudioTiempo").textContent=tiempo===null?"--:--.---":estudioTiempo(tiempo);
    estudioPintarLap(0,estudioCursor);estudioPintarLap(1,estudioCursor);
    var va=estudioValor(estudioVueltas[0],1,estudioCursor),vb=estudioValor(estudioVueltas[1],1,estudioCursor);
    function valor(n){return n===null?"--":n.toFixed(1);}
    var tiempoA=estudioValor(estudioVueltas[0],0,estudioCursor),tiempoB=estudioValor(estudioVueltas[1],0,estudioCursor);
    var gpsAusente=estudioEje==="distancia"&&estudioVueltas.some(function(v){return v&&estudioDistancias(v).total<=0;});
    document.getElementById("bleEstudioLectura").textContent="Cursor "+(estudioCursor*100).toFixed(1)+" % · A "+valor(va)+" km/h · B "+valor(vb)+" km/h · Δ velocidad "+valor(va===null||vb===null?null:va-vb)+" km/h · Δ tiempo "+(Number.isFinite(tiempoA)&&Number.isFinite(tiempoB)?((tiempoA-tiempoB)/1000).toFixed(3)+" s":"--")+(gpsAusente?" · Alineación por distancia incompleta: falta GPS en una vuelta.":"");
  }
  function estudioDetenerReplay() {
    if(estudioTimer){clearInterval(estudioTimer);estudioTimer=null;}
    var boton=document.getElementById("bleEstudioPlay");
    if(boton){boton.textContent="▶️ PLAY";boton.setAttribute("aria-pressed","false");}
  }
  function estudioIniciarReplay() {
    var vuelta=estudioVueltas[0];
    if(!vuelta){estudioEstado("Selecciona una Vuelta A para iniciar el replay.");return;}
    if(estudioTimer)clearInterval(estudioTimer);
    var inicioCursor=estudioCursor,inicio=performance.now(),velocidad=Number(document.getElementById("bleEstudioVelocidad").value)||1;
    var lapB=estudioVueltas[1],duracion=Math.max(1,Math.max(vuelta.ms,lapB?lapB.ms:0)*(1-inicioCursor)/velocidad),boton=document.getElementById("bleEstudioPlay");
    boton.textContent="⏸️ PAUSE";boton.setAttribute("aria-pressed","true");
    estudioTimer=setInterval(function(){
      estudioCursor=Math.min(1,inicioCursor+(performance.now()-inicio)/duracion);
      document.getElementById("bleEstudioCursor").value=Math.round(estudioCursor*1000);estudioDibujar();
      if(estudioCursor>=1)estudioDetenerReplay();
    },33);
  }
  function estudioCompartir() {
    if(!estudioVueltas[0]){estudioEstado("Selecciona una Vuelta A antes de compartir la ficha.");return;}
    var ficha=document.createElement("canvas");ficha.width=1200;ficha.height=820;
    var c=ficha.getContext("2d");c.fillStyle="#0d1015";c.fillRect(0,0,ficha.width,ficha.height);
    c.fillStyle="#f8fafc";c.font="800 30px sans-serif";c.fillText("METROPOLITANO MX · FICHA DE TELEMETRÍA",40,55);
    c.fillStyle="#9ca8b8";c.font="16px sans-serif";c.fillText(document.getElementById("bleEstudioMoto").textContent+" · "+document.getElementById("bleEstudioCircuito").textContent,40,88);
    c.drawImage(document.getElementById("bleGrafMapa"),40,120,720,450);
    c.fillStyle="#22c55e";c.font="bold 18px sans-serif";c.fillText("VUELTA A · "+fmt(estudioVueltas[0].ms),800,150);
    c.fillStyle="#f8fafc";c.fillText("VUELTA B · "+(estudioVueltas[1]?fmt(estudioVueltas[1].ms):"sin referencia"),800,185);
    var a=estudioVueltas[0],b=estudioVueltas[1];
    c.fillStyle="#d2dae4";c.font="14px sans-serif";
    [
      "V-MAX A · "+texto(a.velocidadMax,"km/h"),
      "Roll máximo A · "+texto(a.inclinacionMax,"°"),
      "Frenada G A · "+texto(a.frenadaAceleracionMaxG,"G"),
      "V-MAX B · "+texto(b&&b.velocidadMax,"km/h"),
      "Roll máximo B · "+texto(b&&b.inclinacionMax,"°"),
      "Frenada G B · "+texto(b&&b.frenadaAceleracionMaxG,"G")
    ].forEach(function(linea,i){c.fillText(linea,800,240+i*28);});
    c.fillStyle="#f8fafc";c.font="bold 17px sans-serif";c.fillText("TIPS DEL INGENIERO",800,450);
    c.font="13px sans-serif";c.fillStyle="#c3ccd7";
    estudioTips.forEach(function(t,i){
      var lineas=t.texto.match(/.{1,48}(\s|$)/g)||[t.texto],y=482+i*85;
      lineas.slice(0,2).forEach(function(linea,j){c.fillText((j?"":" "+(i+1)+". ")+linea.trim(),800,y+j*19);});
    });
    var enlace=document.createElement("a");enlace.download="metropolitanomx-ficha-"+Date.now()+".png";enlace.href=ficha.toDataURL("image/png");enlace.click();
  }
  window.addEventListener("pagehide",function(){parar();estudioDetenerReplay();});
  return {crear:crear,publicar:publicar,publicarSesion:publicarSesion,eliminarGps:eliminarGps,listar:listar,abrirVueltaPublica:abrirVueltaPublica,estudioActualizar:estudioActualizar,estudioSeleccionarReciente:estudioSeleccionarReciente};
})();
