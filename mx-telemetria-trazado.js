var mxTrazadoGps = (function() {
  var clave="mxp_trazado_gps_"+encodeURIComponent(circId), ruta=FB+"/trazadoGps.json";
  var guardado=null, puntos=[], puntosInterior=[], puntosExterior=[], saltos=[], vuelo=null, metros=0, aprendiendo=false, interrumpido=false, pendiente=false, publicando=false;
  var modoAprendizaje="linea", posicionActual=null;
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
    return t && (t.version===1 || t.version===2) && Array.isArray(t.puntos) && t.puntos.length>=3 && t.puntos.length<=1000 &&
      t.puntos.every(coordenadas) && Number.isFinite(t.metrosCuerda) && t.metrosCuerda>0 &&
      (t.version!==2 || (Array.isArray(t.puntosInterior) && t.puntosInterior.length>=3 && t.puntosInterior.length<=1000 &&
        t.puntosInterior.every(coordenadas) && Array.isArray(t.puntosExterior) && t.puntosExterior.length>=3 &&
        t.puntosExterior.length<=1000 && t.puntosExterior.every(coordenadas))) &&
      (t.saltos==null || Array.isArray(t.saltos) && t.saltos.length<=100 && t.saltos.every(function(s){return coordenadas(s) && Number.isFinite(s.tiempoAireMs) && Number.isFinite(s.impactoG) && Number.isFinite(s.minG);})) &&
      t.meta && coordenadas(t.meta) && t.meta.radio===8 && t.meta.enfriamiento===10000;
  }
  function desdeFirebase(t) {
    if(t && t.puntos && !Array.isArray(t.puntos))t.puntos=Object.keys(t.puntos).sort(function(a,b){return Number(a)-Number(b);}).map(function(k){return t.puntos[k];});
    if(t && t.saltos && !Array.isArray(t.saltos))t.saltos=Object.keys(t.saltos).sort(function(a,b){return Number(a)-Number(b);}).map(function(k){return t.saltos[k];});
    if(t && t.puntosInterior && !Array.isArray(t.puntosInterior))t.puntosInterior=Object.keys(t.puntosInterior).sort(function(a,b){return Number(a)-Number(b);}).map(function(k){return t.puntosInterior[k];});
    if(t && t.puntosExterior && !Array.isArray(t.puntosExterior))t.puntosExterior=Object.keys(t.puntosExterior).sort(function(a,b){return Number(a)-Number(b);}).map(function(k){return t.puntosExterior[k];});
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
    var boton=document.getElementById("bleAprender"), interior=document.getElementById("bleAprenderInterior"), exterior=document.getElementById("bleAprenderExterior");
    var activo=aprendiendo?modoAprendizaje:"";
    boton.textContent=activo==="linea"?"✅ Guardar Línea Rápida":"🗺️ Línea Rápida";
    interior.textContent=activo==="interior"?"✅ Guardar Borde Interior":"GRABAR BORDE INTERIOR";
    exterior.textContent=activo==="exterior"?"✅ Guardar Borde Exterior":"GRABAR BORDE EXTERIOR";
    var bloqueado=publicando || (aprendiendo?interrumpido:!gpsDisponible || Date.now()-ultimaDirecta>5000);
    boton.disabled=bloqueado || (aprendiendo && activo!=="linea");
    interior.disabled=bloqueado || (aprendiendo && activo!=="interior");
    exterior.disabled=bloqueado || (aprendiendo && activo!=="exterior");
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
    posicionActual={lat:m.lat,lon:m.lon};
    var anchoPosicion=posicionAncho(m);
    if(anchoPosicion)estado("Posición dentro del ancho: "+anchoPosicion.lado+" · "+anchoPosicion.porcentaje+"% desde el interior.");
    if(guardado && guardado.version===2 && Date.now()-ultimoDibujo>=500){ultimoDibujo=Date.now();dibujar();}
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
    gpsDisponible=false;armado=false;sesionMeta=null;vuelo=null;posicionActual=null;
    if(aprendiendo){aprendiendo=false;interrumpido=true;estado("Se perdió el enlace BLE. Vuelve a empezar el aprendizaje.");}
    actualizarControles();dibujar();
  }
  function alternar() {
    if(publicando)return;
    if(!aprendiendo) {
      if(!gpsDisponible || Date.now()-ultimaDirecta>5000){estado("Espera una posición GPS reciente antes de aprender el trazado.");actualizarControles();return;}
      if(_soloIndividual){estado("Finaliza la sesión individual antes de aprender otro trazado.");return;}
      puntos=[];saltos=[];vuelo=null;metros=0;interrumpido=false;aprendiendo=true;modoAprendizaje="linea";armado=false;
      estado("Grabando: recorre una vuelta completa por el centro y vuelve a la meta.");
      actualizarControles();dibujar();return;
    }
    if(modoAprendizaje!=="linea"){estado("Termina primero el borde activo.");return;}
    guardarAprendizaje();
  }
  function grabarBorde(tipo) {
    if(publicando)return;
    if(!aprendiendo) {
      if(!gpsDisponible || Date.now()-ultimaDirecta>5000){estado("Espera una posición GPS reciente antes de aprender el trazado.");actualizarControles();return;}
      if(_soloIndividual){estado("Finaliza la sesión individual antes de aprender otro trazado.");return;}
      puntos=[];saltos=[];vuelo=null;metros=0;interrumpido=false;aprendiendo=true;modoAprendizaje=tipo;armado=false;
      estado(tipo==="interior"?"Grabando borde interior: recorre una vuelta pegado al interior.":"Grabando borde exterior: recorre una vuelta pegado al exterior.");
      actualizarControles();dibujar();return;
    }
    if(modoAprendizaje!==tipo){estado("Termina primero el borde activo.");return;}
    guardarAprendizaje();
  }
  function guardarAprendizaje() {
    if(!gpsDisponible || Date.now()-ultimaDirecta>5000){perdida();estado("Se perdió la posición GPS. Vuelve a empezar el aprendizaje.");return;}
    if(puntos.length<3 || metros<5){estado("Recorre una vuelta completa antes de guardar.");return;}
    var cierre=distancia(puntos[0],puntos[puntos.length-1]);
    if(cierre>8){estado("El final está a "+cierre.toFixed(1)+" m del inicio; vuelve a menos de 8 m de la meta.");return;}
    var tipo=modoAprendizaje;
    var compuestoListo=(tipo==="interior" && puntosExterior.length>0) || (tipo==="exterior" && puntosInterior.length>0);
    if(tipo==="linea" || compuestoListo) {
      if(!confirm("Se publicarán las coordenadas exactas y se sustituirá el trazado compartido de este circuito, incluso si la privacidad de ubicación está activada. Con las reglas actuales cualquiera podrá modificarlo. ¿Guardar y publicar?"))return;
    }
    finalizarSalto();
    if(tipo==="interior" || tipo==="exterior") {
      if(tipo==="interior")puntosInterior=puntos.slice();
      else puntosExterior=puntos.slice();
      aprendiendo=false;modoAprendizaje="linea";revision++;armado=false;actualizarControles();dibujar();
      if(tipo==="interior" && !puntosExterior.length) {
        estado("Borde interior guardado. Ahora graba el borde exterior.");
        return;
      }
      if(tipo==="exterior" && !puntosInterior.length) {
        estado("Borde exterior guardado. Ahora graba el borde interior.");
        return;
      }
      if(puntosInterior.length && puntosExterior.length) {
        var compuesto=crearTrazadoDobleBorde();
        if(!compuesto){estado("No se pudieron unir los bordes. Repite ambos recorridos.");return;}
        guardarTrazado(compuesto);
        return;
      }
    }
    var anterior=guardado, anteriorPendiente=pendiente;
    guardado={version:1,metrosCuerda:metros+(cierre>=0.5?cierre:0),puntos:puntos.slice(),saltos:saltos.slice(),meta:{lat:puntos[0].lat,lon:puntos[0].lon,radio:8,enfriamiento:10000},actualizado:Date.now(),autor:String(uid||"").slice(0,128)};
    pendiente=true;
    try {almacenar();}
    catch(err){guardado=anterior;pendiente=anteriorPendiente;console.error("No se pudo guardar el trazado local:",err);estado("No se pudo guardar el trazado local: "+err.message);return;}
    aprendiendo=false;revision++;armado=false;actualizarControles();dibujar();publicar();
  }
  function guardarTrazado(trazado) {
    var anterior=guardado, anteriorPendiente=pendiente;
    guardado=trazado;pendiente=true;
    try {almacenar();}
    catch(err){guardado=anterior;pendiente=anteriorPendiente;console.error("No se pudo guardar el trazado local:",err);estado("No se pudo guardar el trazado local: "+err.message);return;}
    aprendiendo=false;modoAprendizaje="linea";revision++;armado=false;actualizarControles();dibujar();publicar();
  }
  function muestrearBorde(lista, cantidad) {
    if(!lista.length)return [];
    var acumuladas=[0], total=0, i;
    for(i=1;i<lista.length;i++){total+=distancia(lista[i-1],lista[i]);acumuladas.push(total);}
    var salida=[];
    for(i=0;i<cantidad;i++){
      var objetivo=total*i/(cantidad-1), bajo=0, alto=lista.length-1;
      while(bajo<alto){var medio=Math.floor((bajo+alto)/2);if(acumuladas[medio]<objetivo)bajo=medio+1;else alto=medio;}
      var indice=Math.max(0,bajo), anterior=Math.max(0,indice-1), tramo=acumuladas[indice]-acumuladas[anterior];
      var ratio=tramo?Math.max(0,Math.min(1,(objetivo-acumuladas[anterior])/tramo)):0;
      salida.push({lat:lista[anterior].lat+(lista[indice].lat-lista[anterior].lat)*ratio,
        lon:lista[anterior].lon+(lista[indice].lon-lista[anterior].lon)*ratio,
        pitch:lista[indice].pitch,roll:lista[indice].roll});
    }
    return salida;
  }
  function crearTrazadoDobleBorde() {
    var interior=muestrearBorde(puntosInterior,300), exterior=muestrearBorde(puntosExterior,300);
    if(interior.length<3 || exterior.length<3)return null;
    if(distancia(interior[0],exterior[exterior.length-1])<distancia(interior[0],exterior[0]))exterior.reverse();
    var centro=interior.map(function(p,i){
      var e=exterior[i];return {lat:(p.lat+e.lat)/2,lon:(p.lon+e.lon)/2,pitch:p.pitch,roll:p.roll};
    });
    var longitud=0;
    for(var i=1;i<centro.length;i++)longitud+=distancia(centro[i-1],centro[i]);
    if(longitud<5)return null;
    return {version:2,metrosCuerda:longitud,puntos:centro,puntosInterior:puntosInterior.slice(),puntosExterior:puntosExterior.slice(),
      saltos:saltos.slice(),meta:{lat:centro[0].lat,lon:centro[0].lon,radio:8,enfriamiento:10000},
      actualizado:Date.now(),autor:String(uid||"").slice(0,128)};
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
  function posicionAncho(m) {
    if(!guardado || guardado.version!==2 || !Array.isArray(guardado.puntos) ||
      !Array.isArray(guardado.puntosInterior) || !Array.isArray(guardado.puntosExterior))return null;
    var centro=guardado.puntos, interior=guardado.puntosInterior, exterior=guardado.puntosExterior;
    if(!centro.length || !interior.length || !exterior.length)return null;
    var mejorCentro=centro[0], mejorDistancia=Infinity;
    centro.forEach(function(p){var d=distancia(m,p);if(d<mejorDistancia){mejorDistancia=d;mejorCentro=p;}});
    var mejorInterior=interior[0], mejorExterior=exterior[0], dInterior=Infinity, dExterior=Infinity;
    interior.forEach(function(p){var d=distancia(m,p);if(d<dInterior){dInterior=d;mejorInterior=p;}});
    exterior.forEach(function(p){var d=distancia(m,p);if(d<dExterior){dExterior=d;mejorExterior=p;}});
    var total=dInterior+dExterior;
    if(!Number.isFinite(total) || total<=0)return null;
    var porcentaje=Math.max(0,Math.min(100,Math.round(dInterior*100/total)));
    return {lado:dInterior<=dExterior?"INTERIOR":"EXTERIOR",porcentaje:porcentaje,
      ancho:Math.max(0,dInterior+dExterior),centro:mejorCentro,interior:mejorInterior,exterior:mejorExterior};
  }
  function dibujar() {
    if(!contexto)return;
    var c=contexto,w=canvas.width,h=canvas.height,lista=aprendiendo?puntos:guardado?guardado.puntos:[],
      listaInterior=!aprendiendo&&guardado&&guardado.version===2?guardado.puntosInterior:[],
      listaExterior=!aprendiendo&&guardado&&guardado.version===2?guardado.puntosExterior:[];
    c.fillStyle="#0b1821";c.fillRect(0,0,w,h);
    if(!lista.length && !listaInterior.length && !listaExterior.length){c.fillStyle="#bfd0d0";c.font="16px sans-serif";c.fillText("Sin trazado aprendido",20,30);return;}
    var origen=lista[0]||listaInterior[0]||listaExterior[0],cos=Math.cos(origen.lat*Math.PI/180), relievePosible=true;
    function construir(origenLista) {
      var salida=[],z=0,relieve=true;
      origenLista.forEach(function(p,i){
        var x=(p.lon-origen.lon)*Math.PI/180*6371000*cos, y=(p.lat-origen.lat)*Math.PI/180*6371000;
        if(i){
          var dist=distancia(origenLista[i-1],p);
          if(relieve && Number.isFinite(origenLista[i-1].pitch) && Math.abs(origenLista[i-1].pitch)<80)z+=dist*Math.tan(origenLista[i-1].pitch*Math.PI/180);
          else relieve=false;
        }
        salida.push({x:x,y:y,z:relieve?z:null,p:p});
      });
      if(!relieve)relievePosible=false;
      return salida;
    }
    var coords=construir(lista), coordsInterior=construir(listaInterior), coordsExterior=construir(listaExterior);
    function proyectar(p,sombra) {
      if(vistaActual==="2d")return [p.x,-p.y];
      var x=p.x*Math.cos(giro)-p.y*Math.sin(giro), y=p.x*Math.sin(giro)+p.y*Math.cos(giro);
      return [x,y*Math.sin(inclinacion)-(sombra || p.z===null?0:p.z)*Math.cos(inclinacion)];
    }
    var conjuntos=[coords,coordsInterior,coordsExterior], proyecciones=[];
    conjuntos.forEach(function(conjunto){
      conjunto.forEach(function(p){proyecciones.push(proyectar(p,false));proyecciones.push(proyectar(p,true));});
    });
    var minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    proyecciones.forEach(function(p){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);});
    var escala=Math.min((w-70)/(maxX-minX||1),(h-70)/(maxY-minY||1));
    function pantalla(p,sombra){var v=proyectar(p,sombra);return [(w-(maxX-minX)*escala)/2+(v[0]-minX)*escala,(h-(maxY-minY)*escala)/2+(v[1]-minY)*escala];}
    function linea(conjunto,sombra,color,ancho,dash) {
      c.beginPath();c.strokeStyle=sombra?"#40515a":color;c.lineWidth=sombra?5:ancho;c.setLineDash(sombra?[5,5]:dash||[]);
      var iniciado=false;
      conjunto.forEach(function(p){
        if(!sombra && vistaActual==="3d" && p.z===null){iniciado=false;return;}
        var v=pantalla(p,sombra);if(iniciado)c.lineTo(v[0],v[1]);else{c.moveTo(v[0],v[1]);iniciado=true;}
      });c.stroke();c.setLineDash([]);
    }
    if(vistaActual==="3d")linea(coords,true,"#45e2a2",3);
    if(coordsInterior.length && coordsExterior.length) {
      c.beginPath();c.fillStyle="rgba(69,226,162,.16)";
      var interior=coordsInterior.map(function(p){return pantalla(p,false);});
      var exterior=coordsExterior.slice().reverse().map(function(p){return pantalla(p,false);});
      var superficie=interior.concat(exterior);
      superficie.forEach(function(v,i){if(i)c.lineTo(v[0],v[1]);else c.moveTo(v[0],v[1]);});
      c.closePath();c.fill();
      linea(coordsInterior,false,"#45c9ff",2,[4,3]);linea(coordsExterior,false,"#ff9f43",2,[4,3]);
    }
    linea(coords,false,"#45e2a2",3);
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
    if(posicionActual && coords.length) {
      var px=(posicionActual.lon-origen.lon)*Math.PI/180*6371000*cos, py=(posicionActual.lat-origen.lat)*Math.PI/180*6371000;
      var punto=pantalla({x:px,y:py,z:0},false);
      c.fillStyle="#fff";c.beginPath();c.arc(punto[0],punto[1],5,0,Math.PI*2);c.fill();
      var ancho=posicionAncho(posicionActual);
      if(ancho){c.fillStyle="#fff";c.font="13px sans-serif";c.fillText(ancho.lado+" "+ancho.porcentaje+"%",punto[0]+8,punto[1]-8);}
    }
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
    muestra:recibir,perdida:perdida,abrir:abrir,alternar:alternar,borde:grabarBorde,publicar:publicar,
    cancelar:function(){aprendiendo=false;modoAprendizaje="linea";puntos=[];saltos=[];vuelo=null;metros=0;estado("Aprendizaje cancelado; se conserva el trazado guardado.");actualizarControles();dibujar();},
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
