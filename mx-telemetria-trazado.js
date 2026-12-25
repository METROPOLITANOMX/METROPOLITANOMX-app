var mxTrazadoGps = (function() {
  var clave="mxp_trazado_gps_"+encodeURIComponent(circId), ruta=FB+"/trazadoGps.json";
  var guardado=null, puntos=[], puntosInterior=[], puntosExterior=[], saltos=[], vuelo=null, metros=0, aprendiendo=false, interrumpido=false, pendiente=false, publicando=false;
  var modoAprendizaje="linea", posicionActual=null, idealActivo=false, idealCoords=[], idealMarcadores=[];
  var gpsDisponible=false, ultimaDirecta=0, ultimoDibujo=0, vistaActual="2d", giro=-0.65, inclinacion=0.8;
  var armado=false, ultimoPaso=0, sesionMeta=null, revision=0, arrastre=null;
  var claveMetaManual="mxp_meta_gps_"+encodeURIComponent(uid)+"_"+encodeURIComponent(circId), metaManual=null;
  var pasoLibre={id:"",clave:"",anterior:null,ultimaMuestra:0,ultimoCruce:0};
  var fusion={elevacion:0,pitch:0,roll:0,yaw:0,ts:0}, editorActivo=false, editorBordes=null, editorNodo=null, editorArrastre=null, editorMapa=null, editorTransform=null;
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
  function rumboEntre(a,b) {
    var rad=Math.PI/180, lat1=a.lat*rad, lat2=b.lat*rad, dlon=(b.lon-a.lon)*rad;
    return (Math.atan2(Math.sin(dlon)*Math.cos(lat2),
      Math.cos(lat1)*Math.sin(lat2)-Math.sin(lat1)*Math.cos(lat2))*180/Math.PI+360)%360;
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
    var editar=document.getElementById("bleEditarTrazado"), eliminar=document.getElementById("bleEliminarNodoTrazado"), guardar=document.getElementById("bleGuardarTrazadoManual");
    if(editar){
      editar.disabled=publicando || aprendiendo || !guardado || guardado.version!==2;
      editar.textContent=editorActivo?"CANCELAR EDICIÓN":"✏️ EDITAR TRAZADO MANUALMENTE";
      eliminar.hidden=!editorActivo || !editorNodo;
      guardar.hidden=!editorActivo;
    }
    var ideal=document.getElementById("bleIdealTrazado");
    if(ideal){
      var categoria=categoriaActivaIdeal();
      ideal.textContent=idealActivo?"OCULTAR TRAZADA IDEAL":"🏁 MOSTRAR TRAZADA IDEAL ("+categoria.nombre+")";
      ideal.disabled=publicando || aprendiendo || !guardado || guardado.version!==2;
    }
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
  function reiniciarFusion() {
    fusion={elevacion:0,pitch:0,roll:0,yaw:0,ts:0};
  }
  function fusionarSensor(m, ts, distanciaGps) {
    var numero=function(v){return typeof v==="number"&&Number.isFinite(v)?v:null;};
    var pitch=numero(m.pitch), roll=numero(m.roll), yaw=numero(m.yaw), gx=numero(m.gx), gy=numero(m.gy), gz=numero(m.gz);
    var rx=numero(m.rx), ry=numero(m.ry), dt=0;
    if(Number.isFinite(ts) && fusion.ts>0)dt=Math.max(0,Math.min(1,(ts-fusion.ts)/1000));
    var pitchSensor=Number.isFinite(gx)&&Number.isFinite(gy)&&Number.isFinite(gz)&&Math.abs(gz)>0.1?
      Math.atan2(-gx,Math.sqrt(gy*gy+gz*gz))*180/Math.PI:null;
    var rollSensor=Number.isFinite(gy)&&Number.isFinite(gz)&&Math.abs(gz)>0.1?
      Math.atan2(gy,gz)*180/Math.PI:null;
    var pitchActual=Number.isFinite(pitch)?pitch:pitchSensor;
    var rollActual=Number.isFinite(roll)?roll:rollSensor;
    if(pitchSensor!==null && Number.isFinite(pitch))pitchActual=pitch*0.70+pitchSensor*0.30;
    if(rollSensor!==null && Number.isFinite(roll))rollActual=roll*0.70+rollSensor*0.30;
    var pitchGyro=dt>0&&Number.isFinite(rx)?fusion.pitch+rx*dt:null;
    var rollGyro=dt>0&&Number.isFinite(ry)?fusion.roll+ry*dt:null;
    var yawGyro=dt>0&&Number.isFinite(yaw)?fusion.yaw+yaw*dt:null;
    if(!Number.isFinite(pitchActual))pitchActual=fusion.pitch;
    if(!Number.isFinite(rollActual))rollActual=fusion.roll;
    if(pitchGyro!==null)pitchActual=pitchActual*0.82+pitchGyro*0.18;
    if(rollGyro!==null)rollActual=rollActual*0.82+rollGyro*0.18;
    pitchActual=Math.max(-80,Math.min(80,pitchActual));
    rollActual=Math.max(-80,Math.min(80,rollActual));
    var yawActual=Number.isFinite(yaw)?yaw:(yawGyro!==null?yawGyro:fusion.yaw);
    if(yawGyro!==null)yawActual=yawActual*0.82+yawGyro*0.18;
    fusion.pitch=pitchActual;fusion.roll=rollActual;fusion.yaw=yawActual;
    fusion.elevacion+=distanciaGps*Math.tan(pitchActual*Math.PI/180);
    fusion.ts=Number.isFinite(ts)?ts:fusion.ts;
    return {pitch:pitchActual,roll:rollActual,yaw:yawActual,elevacion:fusion.elevacion,
      pendiente:Math.tan(pitchActual*Math.PI/180)*100,peralte:rollActual,gx:gx,gy:gy,gz:gz,rx:rx,ry:ry};
  }
  function recibir(m,ts) {
    if(document.visibilityState!=="visible"){perdida();return;}
    ultimaDirecta=Date.now();gpsDisponible=coordenadas(m);actualizarControles();
    if(!gpsDisponible){armado=false;if(aprendiendo){interrumpido=true;aprendiendo=false;estado("Se perdió la posición GPS. Vuelve a empezar el aprendizaje.");}actualizarControles();return;}
    if(aprendiendo) {
      detectarSalto(m,ts);
      var punto={lat:m.lat,lon:m.lon,pitch:m.pitch,roll:m.roll,gx:m.gx,gy:m.gy,gz:m.gz,rx:m.rx,ry:m.ry,yaw:m.yaw,gzCalibrado:m.gzCalibrado};
      var anterior=puntos[puntos.length-1], d=anterior?distancia(anterior,punto):0;
      var sensor=fusionarSensor(m,ts,d);
      punto.pitch=sensor.pitch;punto.roll=sensor.roll;punto.yaw=sensor.yaw;punto.elevacion=sensor.elevacion;
      punto.pendiente=sensor.pendiente;punto.peralte=sensor.peralte;punto.gx=sensor.gx;punto.gy=sensor.gy;punto.gz=sensor.gz;punto.rx=sensor.rx;punto.ry=sensor.ry;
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
  function marcarMetaGps(m) {
    if(!coordenadas(m) || !Number.isFinite(m.hdg) || !Number.isFinite(m.spd) || m.spd<3)
      throw new Error("Para fijar la meta GPS, espera una muestra con posición y rumbo en movimiento (>3 km/h).");
    var nueva={lat:m.lat,lon:m.lon,rumbo:(m.hdg+360)%360,radio:8,enfriamiento:10000,actualizado:Date.now(),manual:true};
    localStorage.setItem(claveMetaManual,JSON.stringify(nueva));
    metaManual=nueva;pasoLibre={id:"",clave:"",anterior:null,ultimaMuestra:0,ultimoCruce:0};
    estado("Meta GPS manual guardada con coordenada y rumbo de avance.");
    return Object.assign({},nueva);
  }
  function pasoLibreGps(m,id,ts,finalizar) {
    if(finalizar) {
      pasoLibre={id:"",clave:"",anterior:null,ultimaMuestra:0,ultimoCruce:0};
      return null;
    }
    var meta=usarMeta();
    if(!meta || !coordenadas(m) || !Number.isFinite(m.spd) || m.spd<3 || !Number.isFinite(ts)) {
      if(!coordenadas(m))pasoLibre.anterior=null;
      return null;
    }
    var rumbo=Number(meta.rumbo);
    if(!Number.isFinite(rumbo) || rumbo<0 || rumbo>=360)return null;
    var clave=[meta.lat,meta.lon,rumbo].join("|");
    if(pasoLibre.id!==id || pasoLibre.clave!==clave)
      pasoLibre={id:id,clave:clave,anterior:null,ultimaMuestra:0,ultimoCruce:0};
    if(pasoLibre.ultimaMuestra && (ts<=pasoLibre.ultimaMuestra || ts-pasoLibre.ultimaMuestra>1500))pasoLibre.anterior=null;
    var rad=Math.PI/180, latMedia=(m.lat+meta.lat)*0.5*rad;
    var este=(m.lon-meta.lon)*rad*6371000*Math.cos(latMedia), norte=(m.lat-meta.lat)*rad*6371000;
    var heading=rumbo*rad, lado=este*Math.sin(heading)+norte*Math.cos(heading);
    var anterior=pasoLibre.anterior, vuelta=null;
    if(anterior!==null && anterior< -2 && lado>=2 &&
       (!pasoLibre.ultimoCruce || ts-pasoLibre.ultimoCruce>=10000)) {
      if(pasoLibre.ultimoCruce) {
        vuelta=ts-pasoLibre.ultimoCruce;
        if(vuelta<10000 || vuelta>3600000)vuelta=null;
      }
      pasoLibre.ultimoCruce=ts;
    }
    pasoLibre.anterior=lado;pasoLibre.ultimaMuestra=ts;
    return vuelta;
  }
  function perdida() {
    gpsDisponible=false;armado=false;sesionMeta=null;vuelo=null;posicionActual=null;
    pasoLibre={id:"",clave:"",anterior:null,ultimaMuestra:0,ultimoCruce:0};
    if(aprendiendo){aprendiendo=false;interrumpido=true;estado("Se perdió el enlace BLE. Vuelve a empezar el aprendizaje.");}
    actualizarControles();dibujar();
  }
  function alternar() {
    if(publicando)return;
    if(!aprendiendo) {
      if(!gpsDisponible || Date.now()-ultimaDirecta>5000){estado("Espera una posición GPS reciente antes de aprender el trazado.");actualizarControles();return;}
      if(_soloIndividual){estado("Finaliza la sesión individual antes de aprender otro trazado.");return;}
      puntos=[];saltos=[];vuelo=null;metros=0;interrumpido=false;aprendiendo=true;modoAprendizaje="linea";armado=false;
      reiniciarFusion();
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
      reiniciarFusion();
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
    guardado={version:1,metrosCuerda:metros+(cierre>=0.5?cierre:0),puntos:puntos.slice(),saltos:saltos.slice(),
      meta:{lat:puntos[0].lat,lon:puntos[0].lon,rumbo:rumboEntre(puntos[0],puntos[1]),radio:8,enfriamiento:10000},
      actualizado:Date.now(),autor:String(uid||"").slice(0,128)};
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
        pitch:lista[indice].pitch,roll:lista[indice].roll,elevacion:lista[indice].elevacion,
        pendiente:lista[indice].pendiente,peralte:lista[indice].peralte,
        gx:lista[indice].gx,gy:lista[indice].gy,gz:lista[indice].gz,
        rx:lista[indice].rx,ry:lista[indice].ry,yaw:lista[indice].yaw});
    }
    return salida;
  }
  function crearTrazadoDobleBorde() {
    return crearTrazadoDesdeBordes(puntosInterior,puntosExterior);
  }
  function crearTrazadoDesdeBordes(interiorOriginal, exteriorOriginal) {
    var interior=muestrearBorde(interiorOriginal,300), exterior=muestrearBorde(exteriorOriginal,300);
    if(interior.length<3 || exterior.length<3)return null;
    if(distancia(interior[0],exterior[exterior.length-1])<distancia(interior[0],exterior[0]))exterior.reverse();
    var centro=interior.map(function(p,i){
      var e=exterior[i];
      return {lat:(p.lat+e.lat)/2,lon:(p.lon+e.lon)/2,pitch:p.pitch,roll:p.roll,
        elevacion:Number.isFinite(p.elevacion)&&Number.isFinite(e.elevacion)?(p.elevacion+e.elevacion)/2:p.elevacion,
        pendiente:Number.isFinite(p.pendiente)&&Number.isFinite(e.pendiente)?(p.pendiente+e.pendiente)/2:p.pendiente,
        peralte:Number.isFinite(p.peralte)&&Number.isFinite(e.peralte)?(p.peralte+e.peralte)/2:p.peralte,
        yaw:p.yaw,gx:p.gx,gy:p.gy,gz:p.gz,rx:p.rx,ry:p.ry};
    });
    var longitud=0;
    for(var i=1;i<centro.length;i++)longitud+=distancia(centro[i-1],centro[i]);
    if(longitud<5)return null;
    return {version:2,metrosCuerda:longitud,puntos:centro,puntosInterior:interiorOriginal.slice(),puntosExterior:exteriorOriginal.slice(),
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
  function categoriaActivaIdeal() {
    var moto=typeof mxGar==="undefined"||!mxGar._s?{}:(mxGar._s.motos[mxGar._s.idx]||mxGar._s.motos[0]||{});
    var id=typeof mxCategoriaId==="function"?mxCategoriaId(moto.disc||"MX"):"mx";
    var meta=typeof mxCategoriaMeta==="function"?mxCategoriaMeta(id):null;
    return {id:id,nombre:meta&&meta.nombre||id.toUpperCase()};
  }
  function crearTrazadaIdeal() {
    if(!guardado || guardado.version!==2 || !Array.isArray(guardado.puntosInterior) ||
      !Array.isArray(guardado.puntosExterior) || !guardado.puntosInterior.length || !guardado.puntosExterior.length)return null;
    var interior=muestrearBorde(guardado.puntosInterior,300), exterior=muestrearBorde(guardado.puntosExterior,300);
    if(interior.length<3 || exterior.length<3)return null;
    if(distancia(interior[0],exterior[exterior.length-1])<distancia(interior[0],exterior[0]))exterior.reverse();
    var categoria=categoriaActivaIdeal().id, curva=[], puntos=[];
    for(var i=0;i<interior.length;i++){
      var anterior=interior[(i-1+interior.length)%interior.length], actual=interior[i], siguiente=interior[(i+1)%interior.length];
      var a=Math.atan2(actual.lat-anterior.lat,actual.lon-anterior.lon), b=Math.atan2(siguiente.lat-actual.lat,siguiente.lon-actual.lon);
      curva[i]=Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)));
    }
    for(i=0;i<interior.length;i++){
      var p=interior[i], e=exterior[i], curvaActual=curva[i], factor=0.5, tipo="";
      if(["sm","1_5pista","1_10touring","1_8gt"].indexOf(categoria)>=0){
        factor=curvaActual>0.055?0.12:0.88;
        tipo=curvaActual>0.055?"FRENADA":(curvaActual<0.018?"ACELERACIÓN":"");
      } else if(["mx","1_8tt","1_10tt","rally"].indexOf(categoria)>=0){
        var peralte=Number.isFinite(p.peralte)?Math.abs(p.peralte):0;
        factor=peralte>15?0.82:(Number.isFinite(p.pitch)&&p.pitch>8?0.68:0.55);
        tipo=peralte>15?"APOYO EXTERIOR":(Number.isFinite(p.pitch)&&p.pitch>8?"SALTO":"");
      } else if(categoria==="1_10drift"){
        factor=0.88;tipo=curvaActual>0.055?"CLIPPING EXTERIOR":"";
      } else if(categoria==="1_10crawler"){
        factor=0.5;tipo=Math.abs(Number(p.roll)||0)>20?"EVITAR INCLINACIÓN":"";
      }
      var lat=p.lat+(e.lat-p.lat)*factor,lon=p.lon+(e.lon-p.lon)*factor;
      puntos.push({lat:lat,lon:lon,pitch:p.pitch,roll:p.roll,elevacion:p.elevacion,pendiente:p.pendiente,peralte:p.peralte,tipo:tipo});
    }
    return {puntos:puntos,marcadores:puntos.filter(function(p){return p.tipo;}).map(function(p){return {lat:p.lat,lon:p.lon,tipo:p.tipo};})};
  }
  function mostrarIdeal() {
    if(idealActivo){idealActivo=false;idealCoords=[];idealMarcadores=[];estado("Trazada ideal ocultada.");actualizarControles();dibujar();return;}
    var ideal=crearTrazadaIdeal();
    if(!ideal){estado("La trazada ideal requiere un trazado de doble borde.");return;}
    idealActivo=true;idealCoords=ideal.puntos;idealMarcadores=ideal.marcadores;
    estado("Trazada ideal "+categoriaActivaIdeal().nombre+" mostrada.");actualizarControles();dibujar();
  }
  function editarTrazado() {
    if(editorActivo){
      editorActivo=false;editorBordes=null;editorNodo=null;editorArrastre=null;
      estado("Edición cancelada.");actualizarControles();dibujar();return;
    }
    if(!guardado || guardado.version!==2 || !Array.isArray(guardado.puntosInterior) || !Array.isArray(guardado.puntosExterior)){
      estado("La edición manual requiere un trazado de doble borde.");return;
    }
    editorActivo=true;editorBordes={interior:guardado.puntosInterior.map(function(p){return Object.assign({},p);}),
      exterior:guardado.puntosExterior.map(function(p){return Object.assign({},p);})};
    editorNodo=null;vistaActual="2d";
    document.getElementById("bleVista2D").setAttribute("aria-pressed","true");
    document.getElementById("bleVista3D").setAttribute("aria-pressed","false");
    estado("Edición manual: arrastra un nodo; toca una línea para añadir; usa Eliminar nodo seleccionado.");
    actualizarControles();dibujar();
  }
  function guardarCambiosEditor() {
    if(!editorActivo || !editorBordes)return;
    var compuesto=crearTrazadoDesdeBordes(editorBordes.interior,editorBordes.exterior);
    if(!compuesto){estado("No se pudieron recalcular los bordes. Revisa los puntos.");return;}
    compuesto.saltos=Array.isArray(guardado.saltos)?guardado.saltos.slice():[];
    var anterior=guardado;
    guardado=Object.assign({},anterior,compuesto,{actualizado:Date.now(),autor:String(uid||"").slice(0,128)});
    pendiente=true;
    try {almacenar();}
    catch(err){guardado=anterior;pendiente=false;console.error("No se pudo guardar el trazado editado:",err);estado("No se pudo guardar el trazado editado: "+err.message);return;}
    editorActivo=false;editorBordes=null;editorNodo=null;editorArrastre=null;
    estado("Cambios de trazado guardados localmente.");actualizarControles();dibujar();
  }
  function eliminarNodoEditor() {
    if(!editorActivo || !editorNodo || !editorBordes)return;
    var lista=editorBordes[editorNodo.borde];
    if(!lista || lista.length<=3)return;
    lista.splice(editorNodo.indice,1);editorNodo=null;
    estado("Nodo eliminado. El ancho y la línea central se recalculan al instante.");
    actualizarControles();dibujar();
  }
  function eventoCanvas(e) {
    var rect=canvas.getBoundingClientRect();
    return {x:(e.clientX-rect.left)*canvas.width/rect.width,y:(e.clientY-rect.top)*canvas.height/rect.height};
  }
  function pantallaAGeo(x,y) {
    var t=editorTransform;
    if(!t)return null;
    var localX=(x-t.cx)/t.escala+t.minX, localY=(y-t.cy)/t.escala+t.minY;
    var lon=t.origen.lon+localX/(6371000*t.cos)*180/Math.PI;
    var lat=t.origen.lat+(-localY)/6371000*180/Math.PI;
    return {lat:lat,lon:lon};
  }
  function nodoCercano(x,y) {
    if(!editorMapa)return null;
    var mejor=null, distanciaMin=22;
    ["interior","exterior"].forEach(function(borde){
      editorMapa[borde].forEach(function(nodo,indice){
        var d=Math.hypot(nodo.x-x,nodo.y-y);
        if(d<distanciaMin){distanciaMin=d;mejor={borde:borde,indice:indice};}
      });
    });
    return mejor;
  }
  function segmentoCercano(x,y) {
    if(!editorMapa)return null;
    var mejor=null, distanciaMin=24;
    ["interior","exterior"].forEach(function(borde){
      var puntos=editorMapa[borde];
      for(var i=0;i<puntos.length-1;i++){
        var a=puntos[i],b=puntos[i+1],dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
        var ratio=den?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/den)):0;
        var px=a.x+dx*ratio,py=a.y+dy*ratio,d=Math.hypot(px-x,py-y);
        if(d<distanciaMin){distanciaMin=d;mejor={borde:borde,indice:i};}
      }
    });
    return mejor;
  }
  function iniciarEdicion(e) {
    if(!editorActivo || vistaActual!=="2d")return;
    var p=eventoCanvas(e), nodo=nodoCercano(p.x,p.y);
    try {canvas.setPointerCapture(e.pointerId);} catch(err){}
    if(nodo){
      editorNodo=nodo;editorArrastre=nodo;
      actualizarControles();dibujar();return;
    }
    var segmento=segmentoCercano(p.x,p.y), geo=pantallaAGeo(p.x,p.y);
    if(!segmento || !geo)return;
    var lista=editorBordes[segmento.borde], anterior=lista[segmento.indice], siguiente=lista[segmento.indice+1];
    var pitchAnterior=Number.isFinite(Number(anterior.pitch))?Number(anterior.pitch):0, pitchSiguiente=Number.isFinite(Number(siguiente.pitch))?Number(siguiente.pitch):0;
    var rollAnterior=Number.isFinite(Number(anterior.roll))?Number(anterior.roll):0, rollSiguiente=Number.isFinite(Number(siguiente.roll))?Number(siguiente.roll):0;
    var elevAnterior=Number.isFinite(Number(anterior.elevacion))?Number(anterior.elevacion):0, elevSiguiente=Number.isFinite(Number(siguiente.elevacion))?Number(siguiente.elevacion):0;
    var nuevo={lat:geo.lat,lon:geo.lon,pitch:(pitchAnterior+pitchSiguiente)/2,
      roll:(rollAnterior+rollSiguiente)/2,elevacion:(elevAnterior+elevSiguiente)/2};
    lista.splice(segmento.indice+1,0,nuevo);editorNodo={borde:segmento.borde,indice:segmento.indice+1};
    estado("Punto añadido. Arrástralo para ajustar el borde.");
    actualizarControles();dibujar();
  }
  function moverEdicion(e) {
    if(!editorActivo || !editorArrastre || vistaActual!=="2d")return;
    var p=eventoCanvas(e), geo=pantallaAGeo(p.x,p.y);
    if(!geo)return;
    var lista=editorBordes[editorArrastre.borde], nodo=lista[editorArrastre.indice];
    if(!nodo)return;
    nodo.lat=geo.lat;nodo.lon=geo.lon;
    dibujar();
  }
  function terminarEdicion(){editorArrastre=null;}
  function dibujar() {
    if(!contexto)return;
    var compuestoEditor=editorActivo&&editorBordes?crearTrazadoDesdeBordes(editorBordes.interior,editorBordes.exterior):null;
    var c=contexto,w=canvas.width,h=canvas.height,lista=aprendiendo?puntos:compuestoEditor?compuestoEditor.puntos:guardado?guardado.puntos:[],
      listaInterior=editorActivo&&editorBordes?editorBordes.interior:
        !aprendiendo&&guardado&&guardado.version===2?guardado.puntosInterior:[],
      listaExterior=editorActivo&&editorBordes?editorBordes.exterior:
        !aprendiendo&&guardado&&guardado.version===2?guardado.puntosExterior:[];
    c.fillStyle="#0b1821";c.fillRect(0,0,w,h);
    if(!lista.length && !listaInterior.length && !listaExterior.length){c.fillStyle="#bfd0d0";c.font="16px sans-serif";c.fillText("Sin trazado aprendido",20,30);return;}
    var origen=lista[0]||listaInterior[0]||listaExterior[0],cos=Math.cos(origen.lat*Math.PI/180), relievePosible=true;
    function construir(origenLista) {
      var salida=[],z=0,relieve=true;
      origenLista.forEach(function(p,i){
        var x=(p.lon-origen.lon)*Math.PI/180*6371000*cos, y=(p.lat-origen.lat)*Math.PI/180*6371000;
        if(i){
          var dist=distancia(origenLista[i-1],p);
          if(Number.isFinite(p.elevacion))z=p.elevacion;
          else if(relieve && Number.isFinite(origenLista[i-1].pitch) && Math.abs(origenLista[i-1].pitch)<80)z+=dist*Math.tan(origenLista[i-1].pitch*Math.PI/180);
          else relieve=false;
        }
        if(i===0 && Number.isFinite(p.elevacion))z=p.elevacion;
        salida.push({x:x,y:y,z:relieve?z:null,p:p});
      });
      if(!relieve)relievePosible=false;
      return salida;
    }
    var coords=construir(lista), coordsInterior=construir(listaInterior), coordsExterior=construir(listaExterior);
    var coordsIdeal=[];
    if(idealActivo && idealCoords.length){
      coordsIdeal=idealCoords.map(function(p){
        var x=(p.lon-origen.lon)*Math.PI/180*6371000*cos,y=(p.lat-origen.lat)*Math.PI/180*6371000;
        return {x:x,y:y,z:Number.isFinite(p.elevacion)?p.elevacion:null,p:p};
      });
    }
    function proyectar(p,sombra) {
      if(vistaActual==="2d")return [p.x,-p.y];
      var x=p.x*Math.cos(giro)-p.y*Math.sin(giro), y=p.x*Math.sin(giro)+p.y*Math.cos(giro);
      var peralte=Number.isFinite(Number(p.p.peralte))?Number(p.p.peralte):0;
      return [x+peralte*0.08,y*Math.sin(inclinacion)-(sombra || p.z===null?0:p.z)*Math.cos(inclinacion)+peralte*0.04];
    }
    var conjuntos=[coords,coordsInterior,coordsExterior], proyecciones=[];
    conjuntos.forEach(function(conjunto){
      conjunto.forEach(function(p){proyecciones.push(proyectar(p,false));proyecciones.push(proyectar(p,true));});
    });
    var minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    proyecciones.forEach(function(p){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);});
    var escala=Math.min((w-70)/(maxX-minX||1),(h-70)/(maxY-minY||1));
    var cx=(w-(maxX-minX)*escala)/2,cy=(h-(maxY-minY)*escala)/2;
    function pantalla(p,sombra){var v=proyectar(p,sombra);return [cx+(v[0]-minX)*escala,cy+(v[1]-minY)*escala];}
    editorTransform={origen:origen,cos:cos,escala:escala,minX:minX,minY:minY,cx:cx,cy:cy};
    if(editorActivo){
      editorMapa={interior:coordsInterior.map(function(p){var v=pantalla(p,false);return {x:v[0],y:v[1]};}),
        exterior:coordsExterior.map(function(p){var v=pantalla(p,false);return {x:v[0],y:v[1]};})};
    } else editorMapa=null;
    function linea(conjunto,sombra,color,ancho,dash) {
      c.beginPath();c.strokeStyle=sombra?"#40515a":color;c.lineWidth=sombra?5:ancho;c.setLineDash(sombra?[5,5]:dash||[]);
      var iniciado=false;
      conjunto.forEach(function(p){
        if(!sombra && vistaActual==="3d" && p.z===null){iniciado=false;return;}
        var v=pantalla(p,sombra);if(iniciado)c.lineTo(v[0],v[1]);else{c.moveTo(v[0],v[1]);iniciado=true;}
      });c.stroke();c.setLineDash([]);
    }
    function colorElevacion(p) {
      var pendiente=Number.isFinite(Number(p.p.pendiente))?Number(p.p.pendiente):0;
      var elevacion=Number.isFinite(Number(p.p.elevacion))?Number(p.p.elevacion):p.z;
      var valor=Math.max(-18,Math.min(18,pendiente+(Number.isFinite(elevacion)?elevacion*0.35:0)));
      var hue=Math.max(0,Math.min(210,210-valor*8));
      return "hsl("+hue.toFixed(0)+",86%,58%)";
    }
    function lineaConColor(conjunto,color,ancho,dash) {
      if(vistaActual!=="2d"){linea(conjunto,false,color,ancho,dash);return;}
      c.lineWidth=ancho;c.setLineDash(dash||[]);
      for(var i=1;i<conjunto.length;i++){
        var a=pantalla(conjunto[i-1],false),b=pantalla(conjunto[i],false);
        c.strokeStyle=colorElevacion(conjunto[i]);c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();
      }
      c.setLineDash([]);
    }
    if(vistaActual==="3d")linea(coords,true,"#45e2a2",3);
    if(coordsInterior.length && coordsExterior.length) {
      c.beginPath();c.fillStyle="rgba(69,226,162,.16)";
      var interior=coordsInterior.map(function(p){return pantalla(p,false);});
      var exterior=coordsExterior.slice().reverse().map(function(p){return pantalla(p,false);});
      var superficie=interior.concat(exterior);
      superficie.forEach(function(v,i){if(i)c.lineTo(v[0],v[1]);else c.moveTo(v[0],v[1]);});
      c.closePath();c.fill();
      lineaConColor(coordsInterior,"#45c9ff",2,[4,3]);lineaConColor(coordsExterior,"#ff9f43",2,[4,3]);
    }
    lineaConColor(coords,"#45e2a2",3);
    if(coordsIdeal.length){
      linea(coordsIdeal,false,"#00fff0",4);
      idealMarcadores.forEach(function(m){
        var x=(m.lon-origen.lon)*Math.PI/180*6371000*cos,y=(m.lat-origen.lat)*Math.PI/180*6371000;
        var v=pantalla({x:x,y:y,z:0},false);
        c.fillStyle=m.tipo==="ACELERACIÓN"?"#20c997":"#ff4d5e";
        c.beginPath();c.arc(v[0],v[1],5,0,Math.PI*2);c.fill();
        c.fillStyle="#fff";c.font="11px sans-serif";c.fillText(m.tipo,v[0]+7,v[1]-7);
      });
    }
    if(editorActivo){
      ["interior","exterior"].forEach(function(borde){
        editorMapa[borde].forEach(function(p,i){
          c.fillStyle=editorNodo&&editorNodo.borde===borde&&editorNodo.indice===i?"#fff":"#ffce53";
          c.beginPath();c.arc(p.x,p.y,6,0,Math.PI*2);c.fill();
        });
      });
    }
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
  canvas.addEventListener("pointerdown",function(e){
    if(editorActivo){iniciarEdicion(e);return;}
    if(vistaActual!=="3d")return;arrastre={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",function(e){
    if(editorActivo){moverEdicion(e);return;}
    if(!arrastre)return;giro+=(e.clientX-arrastre.x)*0.01;inclinacion=Math.max(0.15,Math.min(1.45,inclinacion+(e.clientY-arrastre.y)*0.01));
    arrastre={x:e.clientX,y:e.clientY};dibujar();
  });
  canvas.addEventListener("pointerup",function(){terminarEdicion();arrastre=null;});
  canvas.addEventListener("pointercancel",function(){terminarEdicion();arrastre=null;});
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
  recargarLocal();
  try {
    var metaGuardada=JSON.parse(localStorage.getItem(claveMetaManual)||"null");
    if(metaGuardada && coordenadas(metaGuardada) && Number.isFinite(metaGuardada.rumbo) &&
       metaGuardada.rumbo>=0 && metaGuardada.rumbo<360)metaManual=metaGuardada;
  } catch(err){console.error("No se pudo leer la meta GPS manual:",err);estado("No se pudo leer la meta GPS manual: "+err.message);}
  actualizarControles();dibujar();
  return {
    muestra:recibir,perdida:perdida,abrir:abrir,alternar:alternar,borde:grabarBorde,
    editar:editarTrazado,guardarEdicion:guardarCambiosEditor,eliminarNodo:eliminarNodoEditor,
    mostrarIdeal:mostrarIdeal,categoriaIdeal:categoriaActivaIdeal,publicar:publicar,
    cancelar:function(){aprendiendo=false;modoAprendizaje="linea";puntos=[];saltos=[];vuelo=null;metros=0;estado("Aprendizaje cancelado; se conserva el trazado guardado.");actualizarControles();dibujar();},
    resumen:function(){
      if(!guardado)return null;
      var lista=Array.isArray(guardado.saltos)?guardado.saltos:null;
      return {metrosCuerda:guardado.metrosCuerda,saltos:lista?lista.length:null,
        impactoMaxG:lista && lista.length?Math.max.apply(null,lista.map(function(s){return s.impactoG;})):null,
        vueloMaxMs:lista && lista.length?Math.max.apply(null,lista.map(function(s){return s.tiempoAireMs;})):null};
    },
    usarMeta:function(){
      if(!document.getElementById("bleMetaGps").checked || aprendiendo)return null;
      if(metaManual && coordenadas(metaManual))return Object.assign({},metaManual);
      if(!guardado || !coordenadas(guardado.meta))return null;
      var meta=Object.assign({},guardado.meta);
      if(!Number.isFinite(meta.rumbo) && guardado.puntos && guardado.puntos.length>1)
        meta.rumbo=rumboEntre(guardado.puntos[0],guardado.puntos[1]);
      return meta;
    },
    marcarMetaGps:marcarMetaGps,pasoLibre:pasoLibreGps,
    vista:function(v){
      vistaActual=v==="3d"?"3d":"2d";
      document.getElementById("bleVista2D").setAttribute("aria-pressed",String(vistaActual==="2d"));
      document.getElementById("bleVista3D").setAttribute("aria-pressed",String(vistaActual==="3d"));dibujar();
    }
  };
})();
