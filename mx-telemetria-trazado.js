var mxTrazadoGps = (function() {
  var clave="mxp_trazado_gps_"+encodeURIComponent(circId), ruta=FB+"/trazadoGps.json";
  var guardado=null, puntos=[], saltos=[], vuelo=null, metros=0, aprendiendo=false, interrumpido=false, pendiente=false, publicando=false;
  var gpsDisponible=false, ultimaDirecta=0, ultimoDibujo=0, vistaActual="2d", giro=-0.65, inclinacion=0.8;
  var armado=false, ultimoPaso=0, sesionMeta=null, revision=0, arrastre=null;
  var canvas=document.getElementById("bleTrazadoCircuito"), contexto=canvas.getContext("2d");
  function estado(texto){document.getElementById("bleTrazadoEstado").textContent=texto;}
  function distancia(a,b) {
    var rad=Math.PI/180, dlat=(b.lat-a.lat)*rad, dlon=(b.lon-a.lon)*rad;
    var h=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlon/2)**2;
    return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
  }
  function coordenadas(p) {
    return p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat)<=90 && Math.abs(p.lon)<=180;
  }
  function validar(t) {
    return t && t.version===1 && Array.isArray(t.puntos) && t.puntos.length>=3 && t.puntos.length<=1000 &&
      t.puntos.every(coordenadas) && Number.isFinite(t.metrosCuerda) && t.metrosCuerda>0 &&
      (t.saltos==null || Array.isArray(t.saltos) && t.saltos.length<=100 && t.saltos.every(function(s){return coordenadas(s) && Number.isFinite(s.tiempoAireMs) && Number.isFinite(s.impactoG) && Number.isFinite(s.minG);})) &&
      t.meta && coordenadas(t.meta) && t.meta.radio===8 && t.meta.enfriamiento===10000;
  }
  function desdeFirebase(t) {
    if(t && t.puntos && !Array.isArray(t.puntos))t.puntos=Object.keys(t.puntos).sort(function(a,b){return Number(a)-Number(b);}).map(function(k){return t.puntos[k];});
    if(t && t.saltos && !Array.isArray(t.saltos))t.saltos=Object.keys(t.saltos).sort(function(a,b){return Number(a)-Number(b);}).map(function(k){return t.saltos[k];});
    return t;
  }
  function almacenar() {
    localStorage.setItem(clave,JSON.stringify({trazado:guardado,pendiente:pendiente}));
  }
  function recargarLocal() {
    try {
      var texto=localStorage.getItem(clave);
      if(!texto)return;
      var dato=JSON.parse(texto);
      if(!validar(dato.trazado))throw new Error("El trazado local no es válido.");
      guardado=dato.trazado;pendiente=dato.pendiente===true;
      estado(pendiente?"Trazado local pendiente de publicación.":"Trazado local cargado.");
    } catch(err){console.error("No se pudo leer el trazado:",err);estado("No se pudo leer el trazado local: "+err.message);}
  }
  function actualizarControles() {
    var boton=document.getElementById("bleAprender");
    boton.textContent=aprendiendo?"✅ Guardar Trazado":"🗺️ Aprender Trazado";
    boton.disabled=publicando || (aprendiendo?interrumpido:!gpsDisponible || Date.now()-ultimaDirecta>5000);
    document.getElementById("bleCancelarTrazado").hidden=!aprendiendo;
    document.getElementById("blePublicarTrazado").hidden=!pendiente || !guardado;
    document.getElementById("blePublicarTrazado").disabled=publicando;
    document.getElementById("bleTrazadoMetros").textContent="Cuerda estimada: "+(aprendiendo?metros:guardado?guardado.metrosCuerda:NaN).toFixed(1).replace("NaN","--")+" m";
    var lista=aprendiendo?saltos:guardado && Array.isArray(guardado.saltos)?guardado.saltos:[];
    document.getElementById("bleSaltosInfo").textContent=lista.length?lista.map(function(s,i){
      return "🚀 Posible salto "+(i+1)+": "+(s.tiempoAireMs/1000).toFixed(2)+" s · pico "+s.impactoG.toFixed(2)+" G"+(s.impactoG>1.8?" (alto)":"");
    }).join(" · "):"Sin posibles saltos detectados con Gz calibrada.";
  }
  function detectarSalto(m,ts) {
    if(!m.gzCalibrado || !Number.isFinite(m.gz) || !Number.isFinite(ts)){vuelo=null;return;}
    if(vuelo && (ts<vuelo.ultimo || ts-vuelo.ultimo>1500 || ts-vuelo.inicio>6000)){vuelo=null;}
    if(!vuelo && m.gz<0.3)vuelo={inicio:ts,ultimo:ts,lat:m.lat,lon:m.lon,minG:m.gz,fin:null,impactoG:null};
    if(!vuelo)return;
    vuelo.ultimo=ts;
    if(vuelo.fin===null){
      vuelo.minG=Math.min(vuelo.minG,m.gz);
      if(m.gz>=0.3){vuelo.fin=ts;vuelo.lat=m.lat;vuelo.lon=m.lon;vuelo.impactoG=m.gz;}
    } else vuelo.impactoG=Math.max(vuelo.impactoG,m.gz);
    if(vuelo.fin!==null && ts-vuelo.fin>=1000)finalizarSalto();
  }
  function finalizarSalto() {
    if(vuelo && vuelo.fin!==null && saltos.length<100){
      saltos.push({lat:vuelo.lat,lon:vuelo.lon,tiempoAireMs:Math.round(vuelo.fin-vuelo.inicio),
        impactoG:vuelo.impactoG,minG:vuelo.minG});
    }
    vuelo=null;
  }
  function recibir(m,ts) {
    if(document.visibilityState!=="visible"){perdida();return;}
    ultimaDirecta=Date.now();gpsDisponible=coordenadas(m);actualizarControles();
    if(!gpsDisponible){armado=false;if(aprendiendo){interrumpido=true;aprendiendo=false;estado("Se perdió la posición GPS. Vuelve a empezar el aprendizaje.");}actualizarControles();return;}
    if(aprendiendo) {
      detectarSalto(m,ts);
      var punto={lat:m.lat,lon:m.lon,pitch:m.pitch,roll:m.roll,gx:m.gx,gy:m.gy,gz:m.gz,rx:m.rx,ry:m.ry,yaw:m.yaw,gzCalibrado:m.gzCalibrado};
      var anterior=puntos[puntos.length-1], d=anterior?distancia(anterior,punto):0;
      if(!anterior || d>=0.5) {
        if(puntos.length>=1000){interrumpido=true;aprendiendo=false;estado("Límite de 1000 puntos alcanzado; vuelve a empezar el aprendizaje.");}
        else {puntos.push(punto);metros+=d;}
      }
      if(Date.now()-ultimoDibujo>=500){ultimoDibujo=Date.now();actualizarControles();dibujar();}
      return;
    }
    if(!_soloIndividual || _soloIndividual.modoSolo!=="LIBRE" || !_soloIndividual.metaGps || _soloIndividual.fase!=="en_curso" || _soloIndividual.pausado) {
      armado=false;sesionMeta=null;return;
    }
    if(sesionMeta!==_soloIndividual.sessionId){sesionMeta=_soloIndividual.sessionId;armado=false;ultimoPaso=0;}
    var separacion=distancia(_soloIndividual.metaGps,m), ahora=performance.now();
    if(separacion>12)armado=true;
    if(armado && separacion<=8 && (!ultimoPaso || ahora-ultimoPaso>=10000)) {
      armado=false;
      if(registrarPasoGpsIndividual()){ultimoPaso=ahora;estado("Meta GPS: paso aproximado registrado en entrenamiento individual.");}
    }
  }
  function perdida() {
    gpsDisponible=false;armado=false;sesionMeta=null;vuelo=null;
    if(aprendiendo){aprendiendo=false;interrumpido=true;estado("Se perdió el enlace BLE. Vuelve a empezar el aprendizaje.");}
    actualizarControles();dibujar();
  }
  function alternar() {
    if(publicando)return;
    if(!aprendiendo) {
      if(!gpsDisponible || Date.now()-ultimaDirecta>5000){estado("Espera una posición GPS reciente antes de aprender el trazado.");actualizarControles();return;}
      if(_soloIndividual){estado("Finaliza la sesión individual antes de aprender otro trazado.");return;}
      puntos=[];saltos=[];vuelo=null;metros=0;interrumpido=false;aprendiendo=true;armado=false;
      estado("Grabando: recorre una vuelta completa por el centro y vuelve a la meta.");
      actualizarControles();dibujar();return;
    }
    if(!gpsDisponible || Date.now()-ultimaDirecta>5000){perdida();estado("Se perdió la posición GPS. Vuelve a empezar el aprendizaje.");return;}
    if(puntos.length<3 || metros<5){estado("Recorre una vuelta completa antes de guardar.");return;}
    var cierre=distancia(puntos[0],puntos[puntos.length-1]);
    if(cierre>8){estado("El final está a "+cierre.toFixed(1)+" m del inicio; vuelve a menos de 8 m de la meta.");return;}
    if(!confirm("Se publicarán las coordenadas exactas y se sustituirá el trazado compartido de este circuito, incluso si la privacidad de ubicación está activada. Con las reglas actuales cualquiera podrá modificarlo. ¿Guardar y publicar?"))return;
    finalizarSalto();
    var anterior=guardado, anteriorPendiente=pendiente;
    guardado={version:1,metrosCuerda:metros+(cierre>=0.5?cierre:0),puntos:puntos.slice(),saltos:saltos.slice(),meta:{lat:puntos[0].lat,lon:puntos[0].lon,radio:8,enfriamiento:10000},actualizado:Date.now(),autor:String(uid||"").slice(0,128)};
    pendiente=true;
    try {almacenar();}
    catch(err){guardado=anterior;pendiente=anteriorPendiente;console.error("No se pudo guardar el trazado local:",err);estado("No se pudo guardar el trazado local: "+err.message);return;}
    aprendiendo=false;revision++;armado=false;actualizarControles();dibujar();publicar();
  }
  function publicar() {
    if(!guardado || !pendiente || publicando)return;
    if(modoDemo){estado("La demo no publica trazados; el trazado queda local.");return;}
    var copia=guardado, version=revision;
    publicando=true;actualizarControles();estado("Publicando trazado compartido...");
    fbJson(ruta,{method:"PUT",body:JSON.stringify(copia)}).then(function(){
      if(version!==revision || copia!==guardado)return;
      pendiente=false;
      try {almacenar();}
      catch(err){pendiente=true;console.error("No se pudo guardar el estado de publicación:",err);estado("Publicado, pero no se pudo guardar la confirmación local: "+err.message);actualizarControles();return;}
      estado("Trazado guardado localmente y publicado. La meta GPS es aproximada.");actualizarControles();
    }).catch(function(err){
      console.error("No se pudo publicar el trazado GPS:",err);
      estado("Trazado guardado localmente; no se pudo publicar: "+err.message+". Reintenta o comprueba las reglas Firebase.");
      actualizarControles();
    }).finally(function(){publicando=false;actualizarControles();});
  }
  function abrir() {
    actualizarControles();dibujar();
    if(modoDemo || pendiente || aprendiendo)return;
    var actual=revision;
    mxFirebaseCache.leer(ruta).then(function(datos){
      if(actual!==revision || pendiente || aprendiendo || !datos)return;
      datos=desdeFirebase(datos);
      if(!validar(datos))throw new Error("El trazado público no tiene un formato válido.");
      if(guardado && Number(guardado.actualizado)>=Number(datos.actualizado))return;
      guardado=datos;
      try {almacenar();}catch(err){console.error("No se pudo guardar la copia local del trazado:",err);estado("Trazado público cargado, sin copia local: "+err.message);actualizarControles();dibujar();return;}
      estado("Trazado público cargado. La meta GPS es aproximada.");actualizarControles();dibujar();
    }).catch(function(err){console.error("No se pudo cargar el trazado público:",err);estado("No se pudo cargar el trazado público: "+err.message+(guardado?". Se conserva la copia local.":""));});
  }
  function dibujar() {
    if(!contexto)return;
    var c=contexto,w=canvas.width,h=canvas.height,lista=aprendiendo?puntos:guardado?guardado.puntos:[], coords=[], z=0, relievePosible=true;
    c.fillStyle="#0b1821";c.fillRect(0,0,w,h);
    if(!lista.length){c.fillStyle="#bfd0d0";c.font="16px sans-serif";c.fillText("Sin trazado aprendido",20,30);return;}
    var origen=lista[0],cos=Math.cos(origen.lat*Math.PI/180);
    lista.forEach(function(p,i){
      var x=(p.lon-origen.lon)*Math.PI/180*6371000*cos, y=(p.lat-origen.lat)*Math.PI/180*6371000;
      if(i){
        var dist=distancia(lista[i-1],p);
        if(relievePosible && Number.isFinite(lista[i-1].pitch) && Math.abs(lista[i-1].pitch)<80)z+=dist*Math.tan(lista[i-1].pitch*Math.PI/180);
        else relievePosible=false;
      }
      coords.push({x:x,y:y,z:relievePosible?z:null,p:p});
    });
    function proyectar(p,sombra) {
      if(vistaActual==="2d")return [p.x,-p.y];
      var x=p.x*Math.cos(giro)-p.y*Math.sin(giro), y=p.x*Math.sin(giro)+p.y*Math.cos(giro);
      return [x,y*Math.sin(inclinacion)-(sombra || p.z===null?0:p.z)*Math.cos(inclinacion)];
    }
    var proyecciones=coords.map(function(p){return proyectar(p,false);}).concat(coords.map(function(p){return proyectar(p,true);}));
    var minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    proyecciones.forEach(function(p){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);});
    var escala=Math.min((w-70)/(maxX-minX||1),(h-70)/(maxY-minY||1));
    function pantalla(p,sombra){var v=proyectar(p,sombra);return [(w-(maxX-minX)*escala)/2+(v[0]-minX)*escala,(h-(maxY-minY)*escala)/2+(v[1]-minY)*escala];}
    function linea(sombra) {
      c.beginPath();c.strokeStyle=sombra?"#40515a":"#45e2a2";c.lineWidth=sombra?5:3;c.setLineDash(sombra?[5,5]:[]);
      var iniciado=false;
      coords.forEach(function(p){
        if(!sombra && vistaActual==="3d" && p.z===null){iniciado=false;return;}
        var v=pantalla(p,sombra);if(iniciado)c.lineTo(v[0],v[1]);else{c.moveTo(v[0],v[1]);iniciado=true;}
      });c.stroke();c.setLineDash([]);
    }
    if(vistaActual==="3d")linea(true);linea(false);
    c.font="18px sans-serif";
    coords.forEach(function(p,i){
      var anterior=coords[i-1], salto=Number.isFinite(p.p.pitch)&&Math.abs(p.p.pitch)>10 && (!anterior || !Number.isFinite(anterior.p.pitch)||Math.abs(anterior.p.pitch)<=10);
      var peralte=Number.isFinite(p.p.roll)&&Math.abs(p.p.roll)>15 && (!anterior || !Number.isFinite(anterior.p.roll)||Math.abs(anterior.p.roll)<=15);
      if(salto || peralte){var v=pantalla(p,false);c.fillText((salto?"↗":"")+(peralte?"📐":""),v[0]+3,v[1]-5);}
    });
    var eventos=aprendiendo?saltos:guardado && Array.isArray(guardado.saltos)?guardado.saltos:[];
    eventos.forEach(function(s){
      if(!coordenadas(s))return;
      var cercano=coords.reduce(function(mejor,p){return distancia(p.p,s)<distancia(mejor.p,s)?p:mejor;},coords[0]);
      var marca=pantalla({x:(s.lon-origen.lon)*Math.PI/180*6371000*cos,y:(s.lat-origen.lat)*Math.PI/180*6371000,z:cercano.z},false);
      c.fillText("🚀",marca[0]+3,marca[1]+18);
    });
    var meta=pantalla(coords[0],false);c.fillStyle="#ffce53";c.beginPath();c.arc(meta[0],meta[1],6,0,Math.PI*2);c.fill();
    if(vistaActual==="3d" && !relievePosible){c.fillStyle="#ffc96b";c.font="13px sans-serif";c.fillText("Relieve incompleto: faltan muestras de pitch.",15,h-12);}
  }
  canvas.addEventListener("pointerdown",function(e){if(vistaActual!=="3d")return;arrastre={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener("pointermove",function(e){
    if(!arrastre)return;giro+=(e.clientX-arrastre.x)*0.01;inclinacion=Math.max(0.15,Math.min(1.45,inclinacion+(e.clientY-arrastre.y)*0.01));
    arrastre={x:e.clientX,y:e.clientY};dibujar();
  });
  canvas.addEventListener("pointerup",function(){arrastre=null;});
  canvas.addEventListener("pointercancel",function(){arrastre=null;});
  var temporizadorPerdida=null;
  function iniciarMonitorPerdida() {
    if(temporizadorPerdida)return;
    temporizadorPerdida=setInterval(function(){if(gpsDisponible && Date.now()-ultimaDirecta>5000)perdida();},1000);
  }
  function detenerMonitorPerdida() {
    if(temporizadorPerdida)clearInterval(temporizadorPerdida);
    temporizadorPerdida=null;
  }
  window.addEventListener("pagehide",detenerMonitorPerdida);
  window.addEventListener("pageshow",function(ev){if(ev.persisted)iniciarMonitorPerdida();});
  iniciarMonitorPerdida();
  recargarLocal();actualizarControles();dibujar();
  return {
    muestra:recibir,perdida:perdida,abrir:abrir,alternar:alternar,publicar:publicar,
    cancelar:function(){aprendiendo=false;puntos=[];saltos=[];vuelo=null;metros=0;estado("Aprendizaje cancelado; se conserva el trazado guardado.");actualizarControles();dibujar();},
    resumen:function(){
      if(!guardado)return null;
      var lista=Array.isArray(guardado.saltos)?guardado.saltos:null;
      return {metrosCuerda:guardado.metrosCuerda,saltos:lista?lista.length:null,
        impactoMaxG:lista && lista.length?Math.max.apply(null,lista.map(function(s){return s.impactoG;})):null,
        vueloMaxMs:lista && lista.length?Math.max.apply(null,lista.map(function(s){return s.tiempoAireMs;})):null};
    },
    usarMeta:function(){return guardado && document.getElementById("bleMetaGps").checked && !aprendiendo?Object.assign({},guardado.meta):null;},
    vista:function(v){
      vistaActual=v==="3d"?"3d":"2d";
      document.getElementById("bleVista2D").setAttribute("aria-pressed",String(vistaActual==="2d"));
      document.getElementById("bleVista3D").setAttribute("aria-pressed",String(vistaActual==="3d"));dibujar();
    }
  };
})();
