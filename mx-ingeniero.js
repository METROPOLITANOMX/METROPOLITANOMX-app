var mxIngeniero = (function() {
  var catalogo = {
    blanda:{titulo:"Tierra blanda / suelta", principal:"Dunlop Geomax MX33 con inserto de célula cerrada.", campos:{terreno:"Tierra Blanda / Suelta",neumaticoDel:"Pro-Line Dunlop Geomax MX33 CR4",neumaticoTras:"Pro-Line Dunlop Geomax MX33 CR4",insertoDel:"Célula cerrada",insertoTras:"Célula cerrada"}},
    media:{titulo:"Tierra media / compacta", principal:"Dunlop Geomax MX53 con inserto de serie o de célula cerrada.", campos:{terreno:"Tierra Media / Compacta",neumaticoDel:"Losi Dunlop Geomax MX53",neumaticoTras:"Losi Dunlop Geomax MX53"}},
    dura:{titulo:"Tierra dura / seca", principal:"Pro-Line Positron en compuesto blando M3 o M4; compatibilidad con Promoto y llanta sin confirmar.", campos:{terreno:"Tierra Dura / Seca",neumaticoDel:"Pro-Line Positron M3/M4",neumaticoTras:"Pro-Line Positron M3/M4"}},
    arena:{titulo:"Arena / barro", principal:"Dunlop Geomax MX14 trasero de palas. El neumático desmontado requiere llanta Pro-Line V2 Bead; comprueba la compatibilidad.", campos:{terreno:"Arena",neumaticoTras:"Pro-Line Dunlop Geomax MX14 CR4",insertoTras:"Célula cerrada"}},
    asfalto:{titulo:"Asfalto / Supermoto", principal:"Pro-Line Supermoto Street Fighter con inserto firme; comprueba su compatibilidad con tu moto y llantas.", campos:{terreno:"Asfalto Liso",neumaticoDel:"Pro-Line Supermoto Street Fighter",neumaticoTras:"Pro-Line Supermoto Street Fighter",insertoDel:"Firme",insertoTras:"Firme"}},
    asfaltoFrio:{titulo:"Asfalto muy frío", principal:"Pro-Line Hot Lap con inserto firme; comprueba su compatibilidad con tus llantas.", campos:{terreno:"Asfalto Liso",neumaticoDel:"Pro-Line Hot Lap",neumaticoTras:"Pro-Line Hot Lap",insertoDel:"Firme",insertoTras:"Firme"}}
  };
  var perfiles = {
    tecnica:{texto:"Técnica: barras +2 a +4 mm, Lean Bars altas y MS6X 30–40 %.",campos:{barras:"+2 mm",alturaLean:"Alta (Máxima inclinación)",ganancia:"35"}},
    saltos:{texto:"Saltos: horquilla 300–400 cSt, amortiguador 650–800 cSt, muelle duro y precarga 9–10 mm.",campos:{aceiteDel:"300 cSt",aceiteTras:"650 cSt",muelleTras:"Duro",precargaTras:"9 mm"}},
    rectas:{texto:"Rectas largas: piñón 21T o 22T y Punch 4 o 5; vigila temperaturas.",campos:{pinon:"21T",escPunch:"Nivel 4 (Serie)"}},
    deslizante:{texto:"Poco agarre: Punch 2–3, MS6X 60–75 %, horquilla 150–200 cSt y amortiguador 450–500 cSt; en tierra, modo Dirt.",campos:{escPunch:"Nivel 2",ganancia:"65",aceiteDel:"150 cSt",aceiteTras:"450 cSt"}},
    direccion:{texto:"Revisa holguras y varillaje; considera un salvaservos Treal de aluminio con muelle medio o duro, compatible con tu servo.",campos:{salvaservos:"Treal Aluminio",muelleSalva:"Treal Medio (Negro)"}}
  };
  var cfg = null, reconocimiento = null, liberandoReconocimiento = null, timerParcial = null, secuencia = 0, ultima = null, esperandoRadio = false, disciplinaVisual = "";
  var secuenciaCharla = 0;
  var preguntaCaida = null, bloqueoCaida = false, inicioRollAlto = 0, impactoHasta = 0, inicioQuietud = 0, inicioRecuperacion = 0;
  var sesionSensores = "", inclinacionIzqMax = 0, inclinacionDerMax = 0, avisosAutomaticosSilenciados = false;
  var _geminiApiKey = "", _geminiConfigPromise = Promise.resolve();
  var _geminiConfigCargada = false, _geminiConfigEnCurso = false, _geminiConfigError = "";
  var _geminiClaveModelos = "", _geminiModelos = null, _geminiModelo = "", _geminiCargaModelos = null;
  var _climaCache = null, _climaCacheTs = 0, _climaPeticion = null;
  var fuentes = [
    ["MX33","https://www.losi.com/product/pro-line-racing-1-4-dunlop-geomax-mx33-cr4-front-tire-mtd-black-promoto-mx/PRO1022910.html"],
    ["MX53","https://www.losi.com/product/losi-dunlop-mx53-front-tire-with-foam-60-shore-promoto-mx/LOS46008.html"],
    ["MX14","https://www.losi.com/product/pro-line-racing-1-4-dunlop-geomax-mx14-v2-bead-cr4-rear-tire-promoto-mx/PRO1024700.html"],
    ["Hole Shot","https://www.losi.com/product/pro-line-racing-1-4-hole-shot-2.0-v2-bead-m3-motocross-rear-tire-promoto-mx/PRO1025202.html"],
    ["Supermoto","https://www.losi.com/product/pro-line-racing-1-4-supermoto-2.0-s3-motorcycle-rear-tire-promoto-mx-sm/PRO10245203.html"],
    ["Hot Lap","https://www.losi.com/product/pro-line-racing-1-4-hot-lap-mx-m3-front-tire-promoto-mx-sm/PRO1024402.html"]
  ];
  function normalizar(s) { return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[,]/g," "); }
  function comandoVoz(s) { return normalizar(s).replace(/[¿?¡!.,;:]/g," ").replace(/\s+/g," ").trim(); }
  function tiempoVoz(ms) { return Number(ms)>0 && typeof fmtVoz==="function" ? fmtVoz(Number(ms)) : "sin dato"; }
  function telemetriaActual() {
    try { return cfg && typeof cfg.telemetria==="function" ? cfg.telemetria() || {} : {}; }
    catch(err) { console.error("No se pudo leer la telemetría del Ingeniero:",err);return {}; }
  }
  function responderLocal(texto, vozPermitida, desdeRadio) {
    responder(texto,vozPermitida,false,"nunca",null,"📊 Local",true);
    notificarEstadoRadio(desdeRadio,texto,"📊 Local");
  }
  function registrarCaidaConfirmada(vozPermitida,desdeRadio) {
    if(preguntaCaida)clearTimeout(preguntaCaida.timer);
    bloqueoCaida=true;preguntaCaida=null;
    if(typeof cfg.registrarCaida!=="function") {
      responderLocal("No está disponible el registro de caídas.",vozPermitida,desdeRadio);
      return;
    }
    Promise.resolve().then(function(){return cfg.registrarCaida();}).then(function(){
      responderLocal("Caída anotada",vozPermitida,desdeRadio);
    }).catch(function(err){
      console.error("No se pudo registrar la caída confirmada:",err);
      responderLocal("No se pudo anotar la caída: "+err.message,vozPermitida,desdeRadio);
    });
  }
  function resolverPreguntaCaida(texto,vozPermitida,desdeRadio) {
    if(!preguntaCaida)return false;
    var t=comandoVoz(texto), afirmativa=/^(?:si|afirmativo|caida)(?:\b|$)/.test(t),
      negativa=/^(?:no|falsa alarma|boxes)(?:\b|$)/.test(t);
    if(!afirmativa&&!negativa)return false;
    clearTimeout(preguntaCaida.timer);preguntaCaida=null;bloqueoCaida=true;
    if(afirmativa)registrarCaidaConfirmada(vozPermitida,desdeRadio);
    else responderLocal("Entendido, no anoto ninguna caída.",vozPermitida,desdeRadio);
    return true;
  }
  function preguntarCaida(vozPermitida,desdeRadio) {
    if(preguntaCaida||bloqueoCaida)return;
    if(avisosAutomaticosSilenciados) {
      bloqueoCaida=true;
      estado("Posible caída detectada; avisos automáticos silenciados.");
      return;
    }
    var pendiente={timer:null};
    preguntaCaida=pendiente;
    pendiente.timer=setTimeout(function(){
      if(preguntaCaida!==pendiente)return;
      preguntaCaida=null;bloqueoCaida=true;
      estado("Sin respuesta en 6 segundos; caída no anotada. Esperando a volver a rodar.");
    },6000);
    responder("¿Es una caída?",vozPermitida,false,"nunca",function(){return preguntaCaida===pendiente;},"🚨 IMU + GPS",true);
    notificarEstadoRadio(desdeRadio,"¿Es una caída?","🚨 IMU + GPS");
    if(cfg.abrirEscuchaCaida)Promise.resolve().then(function(){return cfg.abrirEscuchaCaida();}).catch(function(err){
      console.error("No se pudo abrir la escucha directa para confirmar la caída:",err);
      estado("No se pudo abrir el micrófono para confirmar la caída: "+err.message);
    });
  }
  function actualizarSensores(m,ts) {
    if(!m||typeof m!=="object")return;
    var ahora=Number.isFinite(ts)?ts:Date.now(), datos=telemetriaActual();
    var sesionBLE=typeof mxTelemetriaBLE!=="undefined"&&typeof mxTelemetriaBLE.sesionActual==="function"?mxTelemetriaBLE.sesionActual():"";
    var sesion=String(sesionBLE||datos.sesionId||datos.salaId||"");
    if(sesionSensores && sesion && sesionSensores!==sesion) {
      if(preguntaCaida)clearTimeout(preguntaCaida.timer);
      preguntaCaida=null;bloqueoCaida=false;inicioRollAlto=0;impactoHasta=0;inicioQuietud=0;inicioRecuperacion=0;
      inclinacionIzqMax=0;inclinacionDerMax=0;
    }
    if(sesion)sesionSensores=sesion;
    var roll=typeof m.roll==="number"?m.roll:NaN,velocidad=typeof m.spd==="number"?m.spd:NaN;
    if(Number.isFinite(roll)) {
      if(roll<0)inclinacionIzqMax=Math.max(inclinacionIzqMax,Math.abs(roll));
      else inclinacionDerMax=Math.max(inclinacionDerMax,roll);
    }
    if(bloqueoCaida||preguntaCaida) {
      if(Number.isFinite(roll)&&Math.abs(roll)<35&&Number.isFinite(velocidad)&&velocidad>5) {
        if(!inicioRecuperacion)inicioRecuperacion=ahora;
        if(ahora-inicioRecuperacion>=700) {
          if(preguntaCaida)clearTimeout(preguntaCaida.timer);
          preguntaCaida=null;bloqueoCaida=false;inicioRecuperacion=0;inicioRollAlto=0;impactoHasta=0;inicioQuietud=0;
          estado("Moto en marcha; detección de caídas reactivada.");
        }
      } else inicioRecuperacion=0;
      return;
    }
    if(!cfg||!cfg.enPista||!cfg.enPista()||!Number.isFinite(velocidad)) {
      inicioRollAlto=0;inicioQuietud=0;return;
    }
    if(Number.isFinite(roll)&&Math.abs(roll)>65) {
      if(!inicioRollAlto)inicioRollAlto=ahora;
    } else inicioRollAlto=0;
    if(Number.isFinite(m.gx)&&Number.isFinite(m.gy)&&Number.isFinite(m.gz)&&
      Math.sqrt(m.gx*m.gx+m.gy*m.gy+m.gz*m.gz)>=3.2)impactoHasta=ahora+4000;
    if(velocidad<3) {
      if(!inicioQuietud)inicioQuietud=ahora;
    } else inicioQuietud=0;
    if((inicioRollAlto&&ahora-inicioRollAlto>=1500&&velocidad<3)||
      (impactoHasta>=ahora&&inicioQuietud&&ahora-inicioQuietud>=1000))preguntarCaida(true,true);
  }
  function esConsultaEstadoHardware(texto) {
    return /\btodo\s+(?:esta\s+)?ok\b/.test(texto) ||
      /\bpuedo\s+salir\s+(?:a\s+)?pista\b/.test(texto) ||
      /\bestado\b.*\b(?:moto|gps|telemetria)\b/.test(texto) ||
      /\b(?:como|que tal)\b.*\b(?:gps|telemetria|moto)\b/.test(texto) ||
      /\b(?:gps|telemetria)\b.*\b(?:como|esta|estado)\b/.test(texto) ||
      /\besta\b.*\b(?:gps|telemetria)\b/.test(texto);
  }
  function responderEstadoHardware(vozPermitida,desdeRadio) {
    var hardware=null;
    try {
      hardware=cfg&&typeof cfg.telemetriaHardware==="function"?cfg.telemetriaHardware():null;
    } catch(err) {
      console.error("No se pudo leer el semaforo hardware para el Ingeniero:",err);
    }
    var estadoHardware=hardware&&hardware.origen==="en vivo"&&hardware.estadoHardware;
    if(!estadoHardware||typeof estadoHardware.hwOk!=="boolean") {
      responderLocal("No hay un semáforo hardware completo en vivo; no puedo confirmar la salida a pista.",vozPermitida,desdeRadio);
      return true;
    }
    if(estadoHardware.hwOk) {
      var sats=Number.isFinite(estadoHardware.sats)?String(estadoHardware.sats):"válidos",
        enlace=estadoHardware.wifi&&estadoHardware.firebase?"Wi-Fi":
          estadoHardware.ble?"BLE":"activo";
      responderLocal("Todo OK, luz verde: tienes "+sats+" satélites, meta GPS cargada y enlace "+enlace+". Puedes salir a pista.",
        vozPermitida,desdeRadio);
      return true;
    }
    var motivo="",satsActuales=estadoHardware.sats,hdopActual=estadoHardware.hdop;
    if(!Number.isFinite(satsActuales)||satsActuales<6)
      motivo=Number.isFinite(satsActuales)?"solo tienes "+satsActuales+" satélites, espera unos segundos.":
        "el GPS aún no tiene satélites suficientes, espera unos segundos.";
    else if(!Number.isFinite(hdopActual)||hdopActual>=2.5)
      motivo=Number.isFinite(hdopActual)?"HDOP "+hdopActual.toFixed(1)+" supera 2.5, espera una posición más precisa.":
        "el HDOP todavía no está disponible.";
    else if(estadoHardware.hasTrack!==true)
      motivo="falta marcar la línea de meta GPS.";
    else if(estadoHardware.linkActive!==true)
      motivo="telemetría desconectada.";
    else
      motivo=String(estadoHardware.hwStatus||"falta una condición de GPS o enlace").replace(/^ESPERA:\s*/i,"").toLowerCase()+".";
    responderLocal("Aún en rojo: "+motivo,vozPermitida,desdeRadio);
    return true;
  }
  function comandoRapido(texto,vozPermitida,desdeRadio) {
    var t=comandoVoz(texto), datos=telemetriaActual(), lectura=datos.lecturaActual||{}, contexto={};
    try { contexto=cfg&&typeof cfg.contextoPista==="function"?cfg.contextoPista()||{}:{}; }
    catch(err) { console.error("No se pudo leer el estado del vehículo:",err); }
    if(esConsultaEstadoHardware(t))return responderEstadoHardware(vozPermitida,desdeRadio);
    if(/^(?:silencio|callate|callar)(?:\b|$)/.test(t)) {
      avisosAutomaticosSilenciados=true;window.mxAvisosIngenieroSilenciadosP=true;
      responderLocal("Avisos automáticos silenciados hasta que vuelvas a llamarme.",vozPermitida,desdeRadio);return true;
    }
    avisosAutomaticosSilenciados=false;window.mxAvisosIngenieroSilenciadosP=false;
    if(/^(?:caida|anota caida|me he caido|me cai|he tenido una caida)(?:\b|$)/.test(t)) {
      if(bloqueoCaida||preguntaCaida){responderLocal("La detección de caída está bloqueada hasta que vuelvas a rodar.",vozPermitida,desdeRadio);return true;}
      registrarCaidaConfirmada(vozPermitida,desdeRadio);return true;
    }
    if(/^(?:tiempo|ultima vuelta|como voy)(?:\b|$)/.test(t)) {
      var ultima=Number(datos.ultimaVueltaMs),mejor=Number(datos.mejorVueltaMs),delta=ultima&&mejor?ultima-mejor:null;
      var texto=ultima?"Última vuelta "+tiempoVoz(ultima)+(delta===null?"":delta===0?", igual a tu mejor":", "+tiempoVoz(Math.abs(delta))+(delta<0?" por debajo":" sobre")+" tu mejor")+".":"No hay una última vuelta registrada.";
      responderLocal(texto,vozPermitida,desdeRadio);return true;
    }
    if(/^(?:mejor vuelta|record)(?:\b|$)/.test(t)) {
      var mejorSesion=Number(datos.mejorVueltaMs),recordCircuito=Number(datos.recordCircuitoMs);
      responderLocal((mejorSesion?"Mejor de la sesión: "+tiempoVoz(mejorSesion)+". ":"No hay mejor vuelta de sesión.")+
        (recordCircuito>0?"Récord local del circuito: "+tiempoVoz(recordCircuito)+".":"Récord del circuito no disponible en el historial local."),vozPermitida,desdeRadio);return true;
    }
    if(/^(?:bateria|voltaje|lipo|gasolina)(?:\b|$)/.test(t)) {
      var textoBateria;
      if(contexto.nitro) {
        var limiteDeposito=Number(contexto.depositoMin),usoDeposito=Number(contexto.depositoMs);
        textoBateria=Number.isFinite(limiteDeposito)&&limiteDeposito>0&&Number.isFinite(usoDeposito)?
          "Autonomía estimada: "+tiempoVoz(Math.max(0,limiteDeposito*60000-usoDeposito))+".":
          "Uso de depósito: "+tiempoVoz(usoDeposito)+"; configura una referencia de duración para estimar la autonomía.";
        if(typeof contexto.repostajes==="number"&&Number.isFinite(contexto.repostajes))textoBateria+=" Repostajes: "+contexto.repostajes+".";
      }
      else textoBateria=typeof lectura.v==="number"&&Number.isFinite(lectura.v)?"LiPo a "+lectura.v.toFixed(2)+" voltios.":"Voltaje LiPo en vivo no disponible.";
      responderLocal(textoBateria,vozPermitida,desdeRadio);return true;
    }
    if(/^(?:temperatura|motor)(?:\b|$)/.test(t)) {
      responderLocal(typeof lectura.t1==="number"&&Number.isFinite(lectura.t1)&&typeof lectura.t2==="number"&&Number.isFinite(lectura.t2)?
        "Motor "+lectura.t1.toFixed(1)+" grados; ESC "+lectura.t2.toFixed(1)+" grados.":
        "Temperaturas actuales de motor y ESC no disponibles.",vozPermitida,desdeRadio);return true;
    }
    if(/^(?:velocidad|punta)(?:\b|$)/.test(t)) {
      responderLocal(typeof datos.velocidadMaxima==="number"&&Number.isFinite(datos.velocidadMaxima)&&datos.velocidadMaxima>0?"V-MAX de la tanda: "+datos.velocidadMaxima.toFixed(1)+" kilómetros por hora.":
        "V-MAX de la tanda no disponible.",vozPermitida,desdeRadio);return true;
    }
    if(/^(?:inclinacion|angulo)(?:\b|$)/.test(t)) {
      responderLocal("Máxima izquierda "+inclinacionIzqMax.toFixed(1)+" grados; derecha "+inclinacionDerMax.toFixed(1)+" grados.",vozPermitida,desdeRadio);return true;
    }
    if(/^(?:vueltas|cuantas llevo)(?:\b|$)/.test(t)) {
      responderLocal((Number(datos.vueltasTotales)||0)+" vueltas completadas; tiempo transcurrido "+tiempoVoz(datos.tiempoTranscurridoMs)+".",vozPermitida,desdeRadio);return true;
    }
    if(/^(?:repostaje|box|boxes)(?:\b|$)/.test(t)) {
      if(!cfg||typeof cfg.repostaje!=="function"){responderLocal("No está disponible el registro de repostaje o boxes.",vozPermitida,desdeRadio);return true;}
      Promise.resolve().then(function(){return cfg.repostaje();}).then(function(texto){responderLocal(texto||"Repostaje o entrada en boxes anotados.",vozPermitida,desdeRadio);})
        .catch(function(err){console.error("No se pudo registrar el repostaje o entrada en boxes:",err);responderLocal("No se pudo registrar: "+err.message,vozPermitida,desdeRadio);});
      return true;
    }
    return false;
  }
  function estadoEnPista() {
    if(cfg && cfg.enPista && cfg.enPista())return true;
    var velocidad=cfg && cfg.velocidadActual && cfg.velocidadActual();
    return Number.isFinite(velocidad) && velocidad>0;
  }
  function terrenoTexto(t) {
    if(/\b(arena|barro|lodo)\b/.test(t))return "arena";
    if(/\b(asfalto|supermoto|karting|pavimento)\b/.test(t))return "asfalto";
    if(/\b(blanda|blando|suelta|suelto|humeda|humedo)\b/.test(t))return "blanda";
    if(/\b(dura|duro|seca|seco|pulida|polvo|polvorienta)\b/.test(t))return "dura";
    if(/\b(media|medio|compacta|compacto|mixta|mixto)\b/.test(t))return "media";
    return "";
  }
  function numero(s) {
    s=s.replace(/\bpor\s+ciento\b/g,"").replace(/\b(?:ms|m\s+s)\s*(?:6|seis)\s*(?:x|equis)\b/g,"");
    var match=s.match(/\b\d+(?=t\b|cst\b|\b)/);
    if(match)return Number(match[0]);
    var numeros={cero:0,uno:1,un:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,cien:100,ciento:100,doscientos:200,trescientos:300,cuatrocientos:400,quinientos:500,seiscientos:600,setecientos:700,ochocientos:800,novecientos:900,mil:1000};
    var palabras=s.match(/[a-z]+/g)||[];
    for(var i=0;i<palabras.length;i++) {
      if(!Object.prototype.hasOwnProperty.call(numeros,palabras[i]))continue;
      var n=numeros[palabras[i]], j=i+1;
      if(n>=100 && n<1000 && Object.prototype.hasOwnProperty.call(numeros,palabras[j]) && numeros[palabras[j]]<100)n+=numeros[palabras[j++]];
      if(n>=20 && n%10===0 && palabras[j]==="y" && Object.prototype.hasOwnProperty.call(numeros,palabras[j+1]) && numeros[palabras[j+1]]<10)n+=numeros[palabras[j+1]];
      return n;
    }
    return null;
  }
  function recomendacion(terreno, perfil) {
    var t=catalogo[terreno], p=perfiles[perfil];
    if(!t || (perfil && !p))throw new Error("Selecciona terreno y característica de pista.");
    var campos=Object.assign({},t.campos,p?p.campos:{});
    if(perfil==="deslizante" && terreno!=="asfalto")campos.modo="Off-Road / Dirt (Serie - 1 parpadeo)";
    return {terreno:terreno,perfil:perfil,campos:campos, texto:t.titulo+". Recomendación: "+t.principal+(p?" "+p.texto:"")};
  }
  function fichaActual(soloGuardada) {
    var moto=cfg.moto()||{}, ficha=(moto.setup&&moto.setup.ficha)||{}, valores={};
    MX_FICHA_GRUPOS.forEach(function(g){g.campos.forEach(function(c){
      var el=!soloGuardada&&cfg.enGaraje()&&document.getElementById(c.id||"setup_"+c.key);
      valores[c.key]=String((el ? el.value : c.key==="disc" ? moto.disc : ficha[c.key]) || "");
    });});
    return valores;
  }
  function cargarConfigGemini() {
    if(_geminiConfigEnCurso)return _geminiConfigPromise;
    if(typeof FB_ROOT!=="string" || typeof fetch!=="function"){
      _geminiConfigError="Firebase no disponible";return Promise.resolve();
    }
    _geminiConfigEnCurso=true;
    var cache="?t="+Date.now(), controlador=typeof AbortController==="function"?new AbortController():null, timer;
    var peticion=Promise.resolve().then(function(){
      return mxAuthAnonimo.fetch(FB_ROOT+"/configuracionGlobal/geminiApiKey.json"+cache,
        {cache:"no-store",signal:controlador?controlador.signal:undefined});
    }).then(function(respuesta){
      if(!respuesta.ok)throw new Error("Firebase clave: HTTP "+respuesta.status);
      return respuesta.json();
    });
    var timeout=new Promise(function(_,reject){timer=setTimeout(function(){
      reject(new Error("Tiempo agotado al cargar configuración IA."));
      if(controlador)controlador.abort();
    },3000);});
    _geminiConfigPromise=Promise.race([peticion,timeout]).then(function(clave){
        _geminiApiKey=typeof clave==="string" ? clave.trim().slice(0,256) : "";
        _geminiConfigCargada=true;
        _geminiConfigError="";
      })
      .catch(function(err){
        _geminiApiKey="";_geminiConfigCargada=false;
        _geminiConfigError=err&&(/^Firebase clave: HTTP \d{3}$/.test(err.message)||
          /Firebase Authentication no permite acceso anónimo/.test(err.message))?err.message:
          err&&err.message==="Tiempo agotado al cargar configuración IA."?"tiempo agotado al leer Firebase":"error de red o respuesta inválida de Firebase";
        console.warn("No se pudo cargar la configuración IA:",_geminiConfigError);
      })
      .then(function(){if(timer)clearTimeout(timer);_geminiConfigEnCurso=false;});
    return _geminiConfigPromise;
  }
  function asegurarConfigGemini() {
    return Promise.resolve(_geminiConfigPromise).then(function(){
      if((_geminiConfigCargada && _geminiApiKey) || typeof FB_ROOT!=="string" || typeof fetch!=="function")return;
      return cargarConfigGemini();
    });
  }
  function fechaLocalGemini() {
    var d=new Date();
    return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  }
  function fetchFirebaseGemini(url, opciones) {
    if(typeof mxAuthAnonimo==="undefined" || !mxAuthAnonimo || typeof mxAuthAnonimo.fetch!=="function")
      return Promise.reject(new Error("Firebase cuota: sesión no disponible"));
    return mxAuthAnonimo.fetch(url,opciones||{}).catch(function(err){
      throw new Error("Firebase cuota: "+(err&&err.message||"error de red"));
    });
  }
  function realCuentaGemini(uid, cuenta) {
    return !!(cuenta && typeof cuenta==="object" && String(cuenta.rol||"").toUpperCase()!=="DEMO" &&
      cuenta.demo!==true && cuenta.esDemo!==true && !/^demo(?:[_-]|$)/i.test(String(uid||"")) &&
      String(cuenta.nombre||"").trim());
  }
  function incrementarContadorGemini(url, limite, intentos) {
    intentos=intentos||0;
    if(intentos>=12)return Promise.reject(new Error("Firebase cuota: demasiadas actualizaciones simultáneas"));
    return fetchFirebaseGemini(url+"?t="+Date.now(),{headers:{"X-Firebase-ETag":"true"},cache:"no-store"}).then(function(res){
      if(!res.ok)throw new Error("Firebase cuota: HTTP "+res.status);
      var etag=res.headers&&res.headers.get("ETag");
      if(!etag)throw new Error("Firebase cuota: falta versión ETag");
      return res.json().then(function(actual){
        if(actual===null)actual=0;
        if(!Number.isSafeInteger(actual)||actual<0)throw new Error("Firebase cuota: contador inválido");
        if(actual>=limite)return false;
        return fetchFirebaseGemini(url,{method:"PUT",headers:{"if-match":etag,"Content-Type":"application/json"},
          body:JSON.stringify(actual+1)}).then(function(escritura){
          if(escritura.status===412)return incrementarContadorGemini(url,limite,intentos+1);
          if(!escritura.ok)throw new Error("Firebase cuota: HTTP "+escritura.status);
          return true;
        });
      });
    });
  }
  function categoriaActivaGemini() {
    var moto=cfg&&cfg.moto&&cfg.moto()||{}, ficha=moto.setup&&moto.setup.ficha||{};
    var valor=moto.disc||ficha.disc||"MX";
    var disc=typeof mxCategoriaDisc==="function"?mxCategoriaDisc(valor):String(valor).toUpperCase();
    var id=typeof mxCategoriaId==="function"?mxCategoriaId(disc):String(disc).toLowerCase();
    var categoria=typeof CATEGORIAS_RC!=="undefined"&&Array.isArray(CATEGORIAS_RC)?
      CATEGORIAS_RC.find(function(c){return c.id===id||c.disc===disc;}):null;
    return categoria||{id:"mx",nombre:"MX (Motocross)",disc:"MX",tipo:"moto"};
  }
  function comprobarCategoriaGemini(categoria) {
    var ruta=FB_ROOT+"/configuracionGlobal/estadoCategorias/"+encodeURIComponent(categoria.id)+".json";
    return fetchFirebaseGemini(ruta+"?t="+Date.now(),{cache:"no-store"}).then(function(res){
      if(!res.ok)throw new Error("Firebase categorías: HTTP "+res.status);
      return res.json();
    }).then(function(abierta){
      if(abierta===false)throw new Error("Categoría cerrada: "+categoria.nombre);
      if(abierta!==null&&abierta!==true&&abierta!=="")
        console.warn("Estado de categoría vacío o inválido; se considera ABIERTA:",categoria.id,abierta);
      return categoria;
    }).catch(function(err){
      if(err&&String(err.message).indexOf("Categoría cerrada: ")===0)throw err;
      console.warn("No se pudo leer el estado de categoría; se considera ABIERTA:",categoria.id,err);
      return categoria;
    });
  }
  function reservarCuotaGemini() {
    if(cfg.demo)return Promise.reject(new Error("Modo Demo: Gemini no disponible"));
    if(typeof navigator==="undefined"||navigator.onLine===false||(cfg.offline&&cfg.offline()))
      return Promise.reject(new Error("Modo Offline activo"));
    var categoria=categoriaActivaGemini(), uid=String(cfg.uid&&cfg.uid()||"").trim();
    if(!uid||/[.#$\[\]\/]/.test(uid))return Promise.reject(new Error("Firebase cuota: cuenta real no identificada"));
    var fecha=fechaLocalGemini();
    return comprobarCategoriaGemini(categoria).then(function(){
      return fetchFirebaseGemini(FB_ROOT+"/cuentas_idx.json?t="+Date.now(),{cache:"no-store"});
    }).then(function(res){
      if(!res.ok)throw new Error("Firebase cuentas: HTTP "+res.status);
      return res.json();
    }).then(function(cuentas){
      if(!cuentas||typeof cuentas!=="object"||Array.isArray(cuentas))
        throw new Error("Firebase cuentas: listado de cuentas inválido");
      var ids=Object.keys(cuentas).filter(function(id){return realCuentaGemini(id,cuentas[id]);});
      if(ids.indexOf(uid)<0)throw new Error("Firebase cuentas: esta cuenta no está registrada como cuenta real");
      var totalCuentasReales=ids.length;
      var limite=Math.max(1,Math.floor(1500/Math.max(1,totalCuentasReales)));
      var uidRuta=encodeURIComponent(uid);
      return incrementarContadorGemini(FB_ROOT+"/cuotasUsuario/"+fecha+"/"+uidRuta+".json",limite).then(function(reservado){
        if(!reservado)throw new Error("Se ha alcanzado la cuota diaria por piloto ("+limite+").");
        return incrementarContadorGemini(FB_ROOT+"/estadisticasIA/"+fecha+".json",Number.MAX_SAFE_INTEGER)
          .then(function(registrado){
            if(!registrado)throw new Error("Firebase estadísticas: contador diario agotado");
            return {limite:limite,totalCuentasReales:totalCuentasReales,categoria:categoria};
          });
      });
    });
  }
  function listarModelosGemini(clave, signal, vigente) {
    if(_geminiClaveModelos!==clave){_geminiClaveModelos=clave;_geminiModelos=null;_geminiModelo="";}
    if(_geminiModelos && _geminiModelos.length)return Promise.resolve(_geminiModelos.slice());
    var modelos=[],tokens=Object.create(null);
    function pagina(token) {
      var url="https://generativelanguage.googleapis.com/v1beta/models?key="+encodeURIComponent(clave)+"&pageSize=1000"+
        (token?"&pageToken="+encodeURIComponent(token):"");
      return fetch(url,{signal:signal}).then(function(res){
        if(!res.ok){console.warn("Gemini devolvió un error HTTP:",res.status);throw new Error("HTTP "+res.status);}
        return res.json();
      }).then(function(datos){
        if(!vigente())throw new Error("Timeout Gemini");
        if(!datos || (datos.models!=null && !Array.isArray(datos.models)))throw new Error("Respuesta inválida de modelos Gemini");
        (datos.models||[]).forEach(function(modelo){
          if(modelo && typeof modelo.name==="string" && /^models\/gemini-[a-z0-9._-]+$/i.test(modelo.name) &&
            Array.isArray(modelo.supportedGenerationMethods) && modelo.supportedGenerationMethods.indexOf("generateContent")>=0 &&
            modelos.indexOf(modelo.name)<0)modelos.push(modelo.name);
        });
        var siguiente=datos.nextPageToken;
        if(siguiente!=null && siguiente!=="") {
          if(typeof siguiente!=="string" || tokens[siguiente])throw new Error("Respuesta inválida de modelos Gemini");
          tokens[siguiente]=true;return pagina(siguiente);
        }
        function prioridad(nombre) {
          var orden=["models/gemini-flash-lite-latest","models/gemini-3.1-flash-lite","models/gemini-3.5-flash-lite",
            "models/gemini-flash-latest","models/gemini-2.5-flash-lite","models/gemini-2.5-flash","models/gemini-2.0-flash",
            "models/gemini-2.0-flash-lite"];
          var indice=orden.indexOf(nombre);
          if(indice>=0)return indice;
          return /flash/i.test(nombre)?orden.length:orden.length+1;
        }
        modelos.sort(function(a,b){return prioridad(a)-prioridad(b)||a.localeCompare(b);});
        if(_geminiClaveModelos===clave && _geminiModelos!==null)modelos=_geminiModelos.slice();
        if(!modelos.length)throw new Error("Gemini sin modelos compatibles");
        if(_geminiClaveModelos===clave)_geminiModelos=modelos.slice();
        return modelos;
      });
    }
    return pagina("");
  }
  function asegurarModelosGemini(clave) {
    if(_geminiClaveModelos===clave && _geminiModelos && _geminiModelos.length)return Promise.resolve(_geminiModelos.slice());
    if(_geminiCargaModelos && _geminiCargaModelos.clave===clave)return _geminiCargaModelos.promesa;
    var carga={clave:clave,promesa:null},controlador=typeof AbortController==="function"?new AbortController():null;
    var timer,agotado=false;
    _geminiCargaModelos=carga;
    var peticion=Promise.resolve().then(function(){
      return listarModelosGemini(clave,controlador?controlador.signal:undefined,function(){return !agotado;});
    });
    var timeout=new Promise(function(_,reject){timer=setTimeout(function(){
      agotado=true;reject(new Error("Timeout Gemini"));if(controlador)controlador.abort();
    },8000);});
    carga.promesa=Promise.race([peticion,timeout]).finally(function(){
      if(timer)clearTimeout(timer);
      if(_geminiCargaModelos===carga)_geminiCargaModelos=null;
    });
    return carga.promesa;
  }
  function colaModelosGemini(modelos) {
    var excluidos=/-(?:exp|preview|tts|image|live)|native-audio|thinking|omni|transcribe|robotics|computer-use|antigravity|deep-research|lyria|nano-banana|customtools|embedding|gemma/i;
    var estables=modelos.filter(function(modelo){return !excluidos.test(modelo);});
    return estables.length?estables:modelos.slice();
  }
  function coordenadasGemini() {
    return new Promise(function(resolve){
      var circuito=cfg.coordenadas ? cfg.coordenadas() : null;
      var lon=circuito && circuito.lon!=null?circuito.lon:circuito&&circuito.lng;
      var fallback=circuito && Number.isFinite(Number(circuito.lat)) && Number.isFinite(Number(lon))
        ? {latitude:Number(circuito.lat),longitude:Number(lon)} : {latitude:40.4168,longitude:-3.7038};
      if(typeof navigator==="undefined" || !navigator.geolocation || typeof navigator.geolocation.getCurrentPosition!=="function")return resolve(fallback);
      var resuelto=false, timer=setTimeout(function(){if(!resuelto){resuelto=true;resolve(fallback);}},1200);
      navigator.geolocation.getCurrentPosition(function(pos){
        if(resuelto)return;resuelto=true;clearTimeout(timer);
        resolve({latitude:pos.coords.latitude,longitude:pos.coords.longitude});
      },function(){if(!resuelto){resuelto=true;clearTimeout(timer);resolve(fallback);}},{maximumAge:900000,timeout:1100});
    });
  }
  function climaGemini() {
    if(_climaCache && Date.now()-_climaCacheTs<900000)return Promise.resolve(_climaCache);
    if(_climaPeticion)return _climaPeticion;
    _climaPeticion=coordenadasGemini().then(function(coords){
      var url="https://api.open-meteo.com/v1/forecast?latitude="+encodeURIComponent(coords.latitude)+
        "&longitude="+encodeURIComponent(coords.longitude)+"&current=temperature_2m,precipitation,wind_speed_10m,weather_code";
      var controlador=typeof AbortController==="function"?new AbortController():null;
      var timer, peticion=Promise.resolve().then(function(){return fetch(url,controlador?{signal:controlador.signal}:{});}).then(function(res){
        if(!res.ok)throw new Error("HTTP "+res.status);
        return res.json();
      });
      var timeout=new Promise(function(_,reject){timer=setTimeout(function(){reject(new Error("Timeout meteorológico"));if(controlador)controlador.abort();},2500);});
      return Promise.race([peticion,timeout]).then(function(datos){
        var actual=datos && datos.current;
        if(!actual)throw new Error("No hay datos meteorológicos actuales.");
        _climaCache={temperaturaC:actual.temperature_2m,precipitacionMm:actual.precipitation,
          vientoKmH:actual.wind_speed_10m,codigoTiempo:actual.weather_code};
        _climaCacheTs=Date.now();
        return _climaCache;
      }).finally(function(){if(timer)clearTimeout(timer);});
    }).catch(function(err){
      console.warn("No se pudo actualizar el clima:",err&&/^HTTP \d{3}$/.test(err.message)?err.message:"clima no disponible");
      return _climaCache;
    }).then(function(datos){_climaPeticion=null;return datos;});
    return _climaPeticion;
  }
  function recopilarContextoPista() {
    var moto=cfg.moto()||{}, telemetria=cfg.telemetria?cfg.telemetria():null, contexto=cfg.contextoPista?cfg.contextoPista():{};
    var base={ficha:fichaActual(),mantenimiento:moto.mantenimiento||null,
      bateriaLipoMinutos:contexto&&contexto.bateriaLipoMinutos!=null?contexto.bateriaLipoMinutos:null,
      telemetria:telemetria||null,carrera:contexto||null};
    if(typeof fetch==="function" && typeof navigator!=="undefined" && navigator.onLine!==false && !(cfg.offline && cfg.offline()))climaGemini();
    if(_climaCache)base.meteorologia=_climaCache;
    return Promise.resolve(base);
  }
  function extraerRespuestaGemini(texto) {
    var limpio=String(texto||"").replace(/^\s*```(?:json)?\s*/i,"").replace(/\s*```\s*$/,"").trim(), dato;
    var rangos={barras:{min:-5,max:5,sufijo:"mm"},precargaTras:{min:0,max:20,sufijo:"mm"},
      holguraCadena:{min:0,max:10,sufijo:"mm"},precargaSalva:{min:0,max:10,sufijo:"vueltas"}};
    try {dato=JSON.parse(limpio);} catch(err) {dato=null;}
    if(!dato || typeof dato!=="object")return {respuesta:limpio,campos:{}};
    var respuesta=String(dato.respuesta||dato.texto||"").trim(), sugeridos=dato.ajustes||dato.campos||{}, campos={};
    if(respuesta) {
      MX_FICHA_GRUPOS.forEach(function(g){g.campos.forEach(function(c){
        var valor=sugeridos[c.key], texto=String(valor==null?"":valor);
        if(c.key==="disc" || valor==null)return;
        if(c.opciones) {
          var validas=c.opciones.map(function(v){return String(Array.isArray(v)?v[0]:v);});
          if(validas.indexOf(texto)>=0)campos[c.key]=texto;
        } else if(c.tipo==="porcentaje" && /^\d+$/.test(texto) && Number(texto)<=100)campos[c.key]=texto;
        else if(rangos[c.key]) {
          var m=texto.match(/^([+-]?\d+(?:[.,]\d+)?)\s*([a-z]+)?$/i), rango=rangos[c.key];
          if(m && (!m[2] || m[2].toLowerCase()===rango.sufijo) &&
            Number(m[1].replace(",","."))>=rango.min && Number(m[1].replace(",","."))<=rango.max)
            campos[c.key]=m[1]+rango.sufijo;
        }
      });});
    }
    return {respuesta:respuesta||limpio,campos:campos};
  }
  function limitarFrases(texto,maximo) {
    var frases=String(texto||"").match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)||[];
    return frases.map(function(f){return f.trim();}).filter(Boolean).slice(0,maximo).join(" ");
  }
  function limitarPalabrasEnPista(texto,maximo) {
    var frase=limitarFrases(texto,1), palabras=frase.match(/\S+/g)||[];
    return palabras.length>maximo?palabras.slice(0,maximo).join(" ").replace(/[,:;]+$/,"")+".":frase;
  }
  function motivoBloqueoGemini() {
    if(cfg.demo)return "Modo Demo: Gemini no disponible";
    if(typeof fetch!=="function")return "fetch no disponible";
    if(typeof navigator==="undefined" || navigator.onLine===false)return "sin conexión";
    if(cfg.offline && cfg.offline())return "Modo Offline activo";
    return "";
  }
  function especialidadActiva() {
    var categoria=categoriaActivaGemini(), moto=cfg && cfg.moto && cfg.moto() || {};
    var ficha=moto.setup&&moto.setup.ficha||{}, propulsion=String(ficha.propulsion||"ELECTRICO").toUpperCase();
    var instrucciones={
      mx:"Trabajas exclusivamente con motos RC de motocross en tierra. Usa vocabulario de moto de cross, trazada en tierra, agarre del neumático de tacos, suspensión delantera y trasera, recepción de saltos, roderas y tracción. Mantén recomendaciones y terminología propias de esta categoría.",
      sm:"Trabajas exclusivamente con motos RC Supermoto en asfalto. Usa vocabulario de moto de asfalto, trazada, frenada, inclinación, agarre de neumático liso y estabilidad en curva. Mantén recomendaciones y terminología propias de esta categoría.",
      "1_5pista":"Trabajas exclusivamente con motos RC Superbike escala 1/5 de pista asfaltada. Usa vocabulario de Superbike, geometría de dirección, amortiguador de dirección, shimmy, freno delantero y compuestos de neumático de pista. Mantén recomendaciones y terminología propias de esta categoría.",
      rally:"Trabajas exclusivamente con coches RC Rally 4WD. Usa vocabulario de coche rally, reparto de tracción, diferenciales, geometría de ruedas, suspensión, carrocería y comportamiento en tramo.",
      "1_8tt":propulsion==="NITRO"?
        "Trabajas exclusivamente con buggy/truggy RC 1/8 TT de motor nitro. Usa solo vocabulario de motor glow, carburación, agujas de alta y baja, ralentí, bujía, embrague, temperatura, combustible y repostaje, además de diferenciales, suspensión y neumáticos TT. Limita los consejos a los componentes y procedimientos de esta configuración.":
        "Trabajas exclusivamente con buggy/truggy RC eléctrico 1/8 TT. Usa vocabulario de batería LiPo, motor eléctrico, variador ESC, transmisión, diferenciales, suspensión y neumáticos TT. Mantén recomendaciones propias de esta categoría.",
      "1_10tt":"Trabajas exclusivamente con buggy RC eléctrico 1/10 TT. Usa vocabulario de batería LiPo, motor eléctrico, variador ESC, transmisión, diferenciales, suspensión y neumáticos TT. Mantén recomendaciones propias de esta categoría.",
      "1_10touring":"Trabajas exclusivamente con coches RC Touring 1/10 de pista. Usa vocabulario de touring, geometría de ruedas, caída, convergencia, centro de balanceo, amortiguadores, diferencial, carrocería y neumáticos de asfalto. Mantén recomendaciones propias de esta categoría.",
      "1_10crawler":"Trabajas exclusivamente con crawlers RC 1/10 de escala. Usa vocabulario de escalada lenta, articulación, recorrido, reductora, bloqueo de diferenciales, centro de gravedad, adherencia y obstáculos. No recomiendes velocidad punta ni la uses como objetivo de rendimiento.",
      "1_8gt":propulsion==="NITRO"?
        "Trabajas exclusivamente con coches RC GT 1/8 de motor Nitro. Usa vocabulario de motor Glow, bujía, venturi, embrague, temperatura de culata, combustible y repostaje, además de geometría, diferencial, frenos y neumáticos GT. No menciones ni recomiendes LiPo como fuente de propulsión.":
        "Trabajas exclusivamente con coches RC GT 1/8 eléctricos de pista asfaltada. Usa vocabulario de motor eléctrico, batería LiPo, variador ESC, aerodinámica, altura, geometría, diferencial, frenos y neumáticos de asfalto.",
      "1_10drift":"Trabajas exclusivamente con coches RC Drift 1/10 de tracción trasera. Usa vocabulario de ángulo de dirección, contravolante, transferencia de peso, línea de derrape, chasis, electrónica de dirección y neumáticos de drift. Mantén recomendaciones propias de esta categoría."
    };
    return "Categoría activa: "+categoria.nombre+". "+(instrucciones[categoria.id]||instrucciones.mx)+
      " No uses vocabulario, componentes ni recomendaciones de otras categorías.";
  }
  function aislarInstruccionesGemini(texto, categoria) {
    var moto=cfg.moto()||{}, ficha=moto.setup&&moto.setup.ficha||{};
    var nitro=(categoria.id==="1_8tt"||categoria.id==="1_8gt")&&String(ficha.propulsion||"ELECTRICO").toUpperCase()==="NITRO";
    if(!nitro)return texto;
    return texto.replace(/\s*\[ACCION:LIPO\][^;]*(?:;|$)/gi,"").replace(/\bLiPo\b/gi,"batería");
  }
  function consultarIA(textoPregunta, opciones) {
    opciones=opciones||{};
    function fallback(motivo) {
      if(typeof opciones.onFallback==="function")opciones.onFallback(motivo);
      return null;
    }
    var bloqueo=motivoBloqueoGemini();
    if(bloqueo)return Promise.resolve(fallback(bloqueo));
    return asegurarConfigGemini().then(function(){
      if(!_geminiConfigCargada)return fallback(_geminiConfigError||"Firebase no disponible");
      if(!_geminiApiKey)return fallback("sin API key");
      var motivo=motivoBloqueoGemini();
      if(motivo)return fallback(motivo);
      return Promise.resolve().then(function(){
        return opciones.antesDeConsultar ? opciones.antesDeConsultar() : undefined;
      }).then(function(){
        return reservarCuotaGemini();
      }).then(function(){
      var enPista=Object.prototype.hasOwnProperty.call(opciones,"enPista")?!!opciones.enPista:estadoEnPista();
      var categoria=categoriaActivaGemini();
      var instruccionCategoria=especialidadActiva();
      var nombreIng=String((cfg.nombre&&cfg.nombre())||"Ingeniero");
      var datosContexto=Object.prototype.hasOwnProperty.call(opciones,"contexto") ? Promise.resolve(opciones.contexto) : recopilarContextoPista();
      return datosContexto.then(function(contexto){
      if(opciones.contextoExtendido) {
        contexto.ficha=fichaActual(true);
        contexto.equipo=cfg.contextoEquipo ? cfg.contextoEquipo() : null;
      }
      var sistema=aislarInstruccionesGemini((opciones.sistema||("Eres "+nombreIng+", Ingeniero de competición RC de Metropolitano MX, especializado en la categoría activa. Responde en español natural, directo y cercano. "+(enPista?"El piloto está rodando, tiene velocidad GPS positiva o la manga sigue activa: responde obligatoriamente en una o dos frases muy cortas, directas y telegráficas; sin saludos, introducciones ni rodeos.":"El piloto está parado en boxes, sin velocidad GPS positiva ni manga activa: puedes dar una explicación más completa, detallada y analítica usando los datos disponibles. Sin inventar mediciones.")+" Evita asteriscos y listas markdown, optimiza el texto para leerlo por voz. Usa los datos reales adjuntos pertinentes a la categoría activa. Devuelve únicamente un objeto JSON con la propiedad respuesta y, cuando proceda, ajustes permitidos."))+" "+instruccionCategoria,categoria);
      var hardware=cfg.telemetriaHardware?cfg.telemetriaHardware():null;
      if(hardware){
        hardware.fichaActual=fichaActual();
        sistema+=" Si hay [TELEMETRÍA HARDWARE REAL], interpreta únicamente los sensores y campos pertinentes a la categoría activa. Trata cualquier causa como hipótesis y no como diagnóstico seguro; indica incertidumbre, sensores ausentes, tara, montaje, latencia y precisión cuando afecten a la conclusión. No inventes medidas ni relaciones causales.";
        sistema+=" Para consultas sobre salir a pista, usa exclusivamente hardware.estadoHardware.hwOk y sus valores actuales: con true confirma luz verde; con false explica hwStatus o la primera condición que falte; sin estado en vivo, no autorices la salida.";
        if(hardware.origen!=="en vivo")
          sistema+=" La fuente indicada en TELEMETRÍA HARDWARE REAL no es en vivo: sus muestras son históricas. Nunca las describas como actuales ni las uses como lectura del estado presente; aclara su fecha y origen si resultan pertinentes.";
      }
      var clave=_geminiApiKey;
      return asegurarModelosGemini(clave).then(function(modelos){
      var cola=colaModelosGemini(modelos);
      if(_geminiClaveModelos===clave && cola.indexOf(_geminiModelo)>0)
        cola=[_geminiModelo].concat(cola.filter(function(modelo){return modelo!==_geminiModelo;}));
      var intentos=cola.slice(0,3);
      if(!intentos.length)throw new Error("Gemini sin modelos compatibles");
      function pedir(modelo) {
        var controlador=typeof AbortController==="function"?new AbortController():null, signal=controlador?controlador.signal:undefined;
        var timer, agotado=false;
        function vigente(){return !agotado;}
        var generacion={temperature:0.35,maxOutputTokens:enPista?100:500,responseMimeType:"application/json"};
        if(/^models\/gemini-2\.5-flash(?:-|$)/.test(modelo))generacion.thinkingConfig={thinkingBudget:0};
        var partes=[{text:"Contexto real (JSON): "+JSON.stringify(contexto)+(hardware?"\n[TELEMETRÍA HARDWARE REAL]\n"+JSON.stringify(hardware):"")+"\nPregunta del piloto: "+String(textoPregunta||"")}];
        if(opciones.imagen)partes.push({inlineData:{mimeType:opciones.imagen.mimeType,data:opciones.imagen.data}});
        var peticion=Promise.resolve().then(function(){
          return fetch("https://generativelanguage.googleapis.com/v1beta/"+modelo+":generateContent?key="+encodeURIComponent(clave),
            {method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({systemInstruction:{parts:[{text:sistema}]},
              contents:[{role:"user",parts:partes}],
              generationConfig:generacion}),signal:signal});
        }).then(function(res){
          if(!vigente())throw new Error("Timeout Gemini");
          if(!res.ok) {
            console.warn("Gemini devolvió un error HTTP:",res.status);
            if(res.status===404 && _geminiClaveModelos===clave) {
              if(_geminiModelo===modelo)_geminiModelo="";
              if(_geminiModelos)_geminiModelos=_geminiModelos.filter(function(nombre){return nombre!==modelo;});
            }
            throw new Error("HTTP "+res.status);
          }
          return res.json();
        }).then(function(datos){
          if(!vigente())throw new Error("Timeout Gemini");
          var texto=datos&&datos.candidates&&datos.candidates[0]&&datos.candidates[0].content&&
            datos.candidates[0].content.parts&&datos.candidates[0].content.parts.map(function(p){return p.text||"";}).join("");
          if(!texto) {
            var fin=datos&&datos.candidates&&datos.candidates[0]&&datos.candidates[0].finishReason;
            throw new Error("Gemini sin respuesta"+(typeof fin==="string"&&/^[A-Z_]{1,40}$/.test(fin)?" ("+fin+")":""));
          }
          var extraida=extraerRespuestaGemini(texto);
          if(!extraida.respuesta)throw new Error("Gemini sin respuesta");
          return extraida;
        });
        var timeout=new Promise(function(_,reject){timer=setTimeout(function(){agotado=true;reject(new Error("Timeout Gemini"));if(controlador)controlador.abort();},10000);});
        return Promise.race([peticion,timeout]).finally(function(){if(timer)clearTimeout(timer);});
      }
      function intentar(i) {
        var modelo=intentos[i];
        return pedir(modelo).then(function(respuesta){
          if(_geminiClaveModelos===clave)_geminiModelo=modelo;
          return respuesta;
        },function(err){
          if(i+1>=intentos.length)throw err;
          return new Promise(function(resolve){setTimeout(resolve,250);}).then(function(){return intentar(i+1);});
        });
      }
      return intentar(0);
        }).catch(function(err){
          var mensaje=err&&err.message||"";
          return fallback(/^HTTP \d{3}$/.test(mensaje)?"Gemini error "+mensaje:
            mensaje==="Timeout Gemini"?"tiempo agotado en Gemini":
            /^(?:Gemini sin modelos compatibles|Gemini sin respuesta(?: \([A-Z_]{1,40}\))?)$/.test(mensaje)?mensaje:"error de red o respuesta inválida de Gemini");
        });
      });
      });
    }).catch(function(err){
      console.warn("No se pudo preparar la consulta Gemini:",err&&err.name||"Error");
      return fallback(err && err.message || "error al preparar la consulta Gemini");
    });
  }
  function consultaMecanica(texto, terreno, perfil) {
    var f=fichaActual(), disc=f.disc, t=normalizar(texto);
    if(disc!=="MX" && disc!=="SM")throw new Error("Selecciona MX Tierra o Supermoto Asfalto en la ficha antes de pedir reglajes.");
    var sm=disc==="SM", nombre=sm?"Supermoto Asfalto":"MX Tierra";
    if(terreno && ((sm && terreno!=="asfalto") || (!sm && terreno==="asfalto")))
      throw new Error(nombre+": el terreno seleccionado no coincide con la disciplina de la moto.");
    var actual=function(k){return f[k] || "sin especificar";};
    var numeroActual=function(k){var m=String(f[k]||"").match(/-?\d+(?:[.,]\d+)?/);return m?Number(m[0].replace(",",".")):null;};
    var campos={modo:sm?"On-Road / Street (2 parpadeos)":"Off-Road / Dirt (Serie - 1 parpadeo)"};
    var detalle="", explicacion=[], breve="", recomendacionNeumatico="";
    var del=/\b(delante|delanter[ao]|giro|gira|girar|frenada|revirad[oa]|tecnic[oa])\b/.test(t);
    var tras=/\b(trasera|trasero|atras|salida de curva|salir de curva)\b/.test(t) ||
      (!del && /\b(traccion|patina|derrapa)\b/.test(t));
    if(!tras && /\bcurva\b/.test(t))del=true;
    var saltos=/\b(saltos?|tope|recepcion|rebota|rebote)\b/.test(t);
    if(perfil==="deslizante" && !del)tras=true;
    if(perfil==="tecnica" && !tras)del=true;
    if(perfil==="saltos")saltos=true;
    var terrenoActual=terreno || terrenoTexto(normalizar(f.terreno));
    if(sm) {
      var tipoAsfalto=/\b(asfalto|karting|pavimento)\b/.test(t) && /\b(muy frio|muy fria|helado|helada)\b/.test(t) ? "asfaltoFrio" : "asfalto";
      Object.assign(campos,catalogo[tipoAsfalto].campos);
      delete campos.terreno;
      recomendacionNeumatico=catalogo[tipoAsfalto].principal;
      detalle=catalogo[tipoAsfalto].principal+" Horquilla 350–600 cSt y amortiguador 650–1000 cSt.";
      if(tras) {
        Object.assign(campos,{escPunch:"Nivel 3",ganancia:"45",aceiteTras:"700 cSt",precargaTras:"8.5 mm"});
        detalle+=" Para tracción: modo Street, Punch 3–4, MS6X 35–50 %, amortiguador 650–750 cSt y precarga 8–9 mm.";
        explicacion.push("En asfalto, un Punch más suave reduce los golpes de potencia al salir de la curva. El aceite controla la velocidad con la que se comprime y recupera la suspensión; una densidad adecuada puede reducir los balanceos, pero demasiada puede hacer que la rueda pierda contacto en baches. Ajusta la precarga para mantener recorrido y prueba el MS6X poco a poco: el giroscopio ayuda a estabilizar, no crea agarre. Los neumáticos de asfalto con inserto firme buscan un apoyo uniforme.");
        breve="Para tracción, al parar prueba Punch 3–4 y revisa el amortiguador y el MS6X en boxes.";
      }
      if(del) {
        var barrasSm=numeroActual("barras");
        Object.assign(campos,{aceiteDel:"500 cSt",alturaLean:"Alta (Máxima inclinación)",freno:"70",escFreno:"50% (Serie)"});
        if(barrasSm!==null)campos.barras=(barrasSm+2>=0?"+":"")+(barrasSm+2)+" mm";
        detalle+=" Para frenada y giro: horquilla 450–600 cSt o muelle duro, barras +2/+3 mm, Lean Bars altas, freno delantero 65–80 % y Brake Force 50–62.5 %.";
        explicacion.push("Al frenar, el peso se desplaza hacia delante. Un aceite más denso frena la compresión de la horquilla y puede ayudar a evitar un hundimiento brusco, aunque demasiado aceite reduce su capacidad de seguir irregularidades. Subir las barras baja el frontal y cambia la geometría; las Lean Bars altas dejan inclinar más. Equilibra los frenos delantero y trasero con pruebas graduales para no bloquear una rueda.");
        breve="Para frenada y giro, al parar revisa horquilla, barras y equilibrio de frenos en boxes.";
      }
      if(saltos) detalle+=" Para saltos, revisa recorridos y muelles antes de cambiar suspensiones.";
    } else {
      detalle="Horquilla normalmente 150–350 cSt y amortiguador 450–750 cSt.";
      if(terrenoActual && terrenoActual!=="asfalto" && catalogo[terrenoActual]) {
        Object.assign(campos,catalogo[terrenoActual].campos);
        recomendacionNeumatico=catalogo[terrenoActual].principal;
        detalle+=" "+catalogo[terrenoActual].principal;
      } else detalle+=" Indica cómo está la tierra para recomendarte un neumático adecuado.";
      if(tras) {
        var aceite=numeroActual("aceiteTras"), precarga=numeroActual("precargaTras"), ganancia=numeroActual("ganancia");
        Object.assign(campos,{escPunch:"Nivel 2"});
        if(aceite!==null) {
          var opciones=[350,400,450,500,575,650,700,800,900,1000,1200].filter(function(n){return n<=aceite-50 && n>=aceite-100;});
          if(opciones.length) campos.aceiteTras=opciones[opciones.length-1]+" cSt"+(opciones[opciones.length-1]===575?" (Serie - 45wt TLR)":"");
        }
        if(precarga!==null && precarga>=1)campos.precargaTras=(precarga-1)+" mm";
        if(ganancia!==null && ganancia<=95)campos.ganancia=String(Math.min(100,ganancia+5));
        detalle+=" Para tracción: baja el aceite trasero 50–100 cSt, reduce precarga 1–2 mm, Punch 2–3, sube MS6X 5–10 puntos y afloja el Slipper 1/4 de vuelta. El Slipper y los valores sin opción exacta deben ajustarse manualmente en la ficha.";
        detalle+=" Como referencia, prueba 450–500 cSt si el valor actual permite bajar hasta ese rango; no lo subas para conseguir más tracción.";
        explicacion.push("Un aceite menos denso ofrece menos resistencia al movimiento del amortiguador y puede ayudar a la rueda a seguir los baches. Menos precarga cambia la altura y el recorrido disponible: comprueba que la suspensión no haga tope. Suavizar el Punch entrega la potencia de forma menos brusca; aflojar ligeramente el Slipper permite cierto deslizamiento en la transmisión. Un poco más de MS6X puede estabilizar la dirección, pero no aumenta por sí solo el agarre.");
        breve="Para tracción, al parar suaviza Punch a 2–3 y revisa suspensión y MS6X en boxes.";
      }
      if(del) {
        var barras=numeroActual("barras"), gain=numeroActual("ganancia");
        Object.assign(campos,{aceiteDel:"200 cSt (Serie - 20wt)",alturaLean:"Alta (Máxima inclinación)"});
        if(barras!==null)campos.barras=(barras+2>=0?"+":"")+(barras+2)+" mm";
        if(gain!==null && gain>=5)campos.ganancia=String(gain-5);
        detalle+=" Para giro: sube barras 2 mm respecto al valor actual, horquilla 150–200 cSt, Lean Bars altas y baja MS6X 5–10 puntos.";
        explicacion.push("Subir las barras baja el frontal y modifica la geometría, lo que puede hacer la entrada en curva más ágil. Un aceite delantero menos denso deja moverse la horquilla con menos resistencia y puede ayudarla a seguir el terreno. Las Lean Bars altas permiten más inclinación antes de apoyarse; reducir un poco el MS6X puede disminuir la intervención del giroscopio al girar. Comprueba que conserve estabilidad y recorrido.");
        breve="Para girar mejor, al parar revisa altura de barras, horquilla y MS6X en boxes.";
      }
      if(saltos) {
        var prec=numeroActual("precargaTras");
        Object.assign(campos,{aceiteTras:"700 cSt",muelleTras:"Duro",aceiteDel:"350 cSt"});
        if(prec!==null)campos.precargaTras=(prec+2)+" mm";
        detalle+=" Para saltos: amortiguador 650–800 cSt, muelle duro, aumenta la precarga 2 mm y horquilla 300–400 cSt.";
        explicacion.push("El aceite más denso frena la compresión y el rebote, ayudando a controlar una recepción brusca; el muelle sostiene la moto y la precarga modifica su altura. Si endureces demasiado, la suspensión puede dejar de seguir los baches o no recuperar a tiempo. Vigila el recorrido y ajusta en pequeños pasos.");
        breve="Para los saltos, al parar revisa amortiguador, muelle y horquilla en boxes.";
      }
    }
    if(tras && del && !sm) {
      delete campos.ganancia;
      detalle+=" La tracción y el giro proponen cambios opuestos de MS6X: decide cuál priorizar antes de ajustar la ganancia.";
    }
    if(perfil==="rectas" || (!del && /\b(recta|rectas|punta|velocidad)\b/.test(t))) { campos.pinon="21T"; detalle+=" En rectas, prueba piñón 21T o 22T y vigila la temperatura."; }
    if(perfil==="direccion" || /\b(salvaservos|servo)\b/.test(t)) detalle+=" Revisa holguras y varillaje antes de cambiar el salvaservos.";
    var resumen=[["modo","Drive Mode"],["terreno","terreno"],["ganancia","MS6X"]];
    if(tras || saltos)resumen.push(["aceiteTras","amortiguador"],["precargaTras","precarga trasera"],["escPunch","Punch"]);
    if(tras && !sm)resumen.push(["slipper","Slipper"]);
    if(del || saltos)resumen.push(["aceiteDel","horquilla"],["barras","barras"]);
    if(saltos)resumen.push(["muelleTras","muelle trasero"]);
    if(del)resumen.push(["alturaLean","Lean Bars"]);
    if(tras)resumen.push(["neumaticoTras","neumático trasero"],["insertoTras","inserto trasero"]);
    if(del && sm)resumen.push(["freno","freno delantero"],["escFreno","Brake Force"]);
    if(/\b(neumaticos?|ruedas?|gomas?)\b/.test(t))
      breve=recomendacionNeumatico || "Indica cómo está la tierra y te recomendaré un neumático.";
    var resumenTexto=resumen.map(function(par){return par[1]+": "+actual(par[0]);}).join("; ");
    var desgRel=[];
    if(tras)desgRel.push("cadena","aceites");
    if(del)desgRel.push("aceites","freno");
    if(saltos)desgRel.push("aceites");
    if(perfil==="rectas")desgRel.push("cadena","flywheel");
    return {campos:campos,disc:disc,actual:JSON.stringify(f),
      texto:nombre+". Ficha actual: "+resumenTexto+". "+detalle+(explicacion.length?" Por qué: "+explicacion.join(" "):"")+avisoTelemetria()+avisoDesgaste(desgRel)+" Son ajustes orientativos; verifica compatibilidad y temperaturas.",
      textoBreve:nombre+". "+(breve || "Cuando pares, revisamos juntos los reglajes en boxes.")};
  }
  var CST_DEL=[100,150,200,250,300,350,400,450,500,600,700,800,1000], CST_TRAS=[350,400,450,500,575,650,700,800,900,1000,1200];
  var PUNCH=["Nivel 1 (Suave)","Nivel 2","Nivel 3","Nivel 4 (Serie)","Nivel 5 (Máximo)"], FRENO_ESC=["25%","37.5%","50% (Serie)","62.5%","75%","87.5%","100%"];
  var nombresCortos={aceiteDel:"aceite de horquilla",aceiteTras:"aceite del amortiguador",barras:"barras",ganancia:"MS6X",freno:"freno delantero",escFreno:"Brake Force",escPunch:"Punch",pinon:"piñón",precargaTras:"precarga trasera",modo:"Drive Mode",alturaLean:"Lean Bars",neumaticoDel:"neumático delantero",neumaticoTras:"neumático trasero",insertoDel:"inserto delantero",insertoTras:"inserto trasero",terreno:"terreno",slipper:"Slipper",muelleTras:"muelle trasero",muelleDel:"muelle de horquilla",holguraCadena:"holgura de cadena",holguraFreno:"holgura del cable de freno"};
  var limitesMantenimiento={cadena:{nombre:"cadena y piñón o corona",limite:150},flywheel:{nombre:"volante y rodamientos Flywheel",limite:300},freno:{nombre:"cable y pinza de freno",limite:200},aceites:{nombre:"aceites de suspensión",limite:250}};
  function valorCst(n){return n===200?"200 cSt (Serie - 20wt)":n===575?"575 cSt (Serie - 45wt TLR)":n+" cSt";}
  function numeroFicha(f,k){var m=String(f[k]||"").match(/-?\d+(?:[.,]\d+)?/);return m?Number(m[0].replace(",",".")):null;}
  function rangoCst(sm,tras){return tras?(sm?[650,1000]:[450,750]):(sm?[350,600]:[150,350]);}
  function listaCst(sm,tras){var r=rangoCst(sm,tras);return (tras?CST_TRAS:CST_DEL).filter(function(n){return n>=r[0] && n<=r[1];});}
  function pasoCst(f,k,dir,sm) {
    var act=numeroFicha(f,k);if(act===null)return null;
    var c=listaCst(sm,k==="aceiteTras").filter(function(n){return dir>0?n>act:n<act;});
    return c.length?valorCst(dir>0?c[0]:c[c.length-1]):null;
  }
  function pasoLista(lista,f,k,dir) {
    var i=lista.indexOf(String(f[k]||"")), j=i+dir;
    return i>=0 && j>=0 && j<lista.length?lista[j]:null;
  }
  function pasoPct(f,k,delta,min,max) {
    var n=numeroFicha(f,k);
    return n===null?null:String(Math.max(min,Math.min(max,Math.round(n+delta))));
  }
  function pasoBarras(f,d) {
    var n=numeroFicha(f,"barras");if(n===null)return null;
    var v=Math.round((n+d)*10)/10;return (v>=0?"+":"")+v+" mm";
  }
  function pasoPinon(f,d) {
    var n=numeroFicha(f,"pinon");if(n===null)return null;
    var v=n+d;if(v<18 || v>22)return null;
    return v===20?"20T (Serie)":v+"T";
  }
  function poner(campos,k,v){if(v!==null && v!==undefined)campos[k]=v;}
  function textoNeumatico(f,sm) {
    if(sm)return "Neumático de referencia: "+catalogo.asfalto.principal+" También Slick en asfalto seco.";
    var tipo=terrenoTexto(normalizar(f.terreno));
    return tipo && catalogo[tipo] && tipo!=="asfalto" ? "Neumático de referencia: "+catalogo[tipo].principal : "Para elegir neumático en tierra indica el terreno: blanda, media, dura o arena.";
  }
  var sintomas=[
    {id:"reboteTras",re:/\brebota de atras\b/,
      build:function(f,sm){var c={};poner(c,"aceiteTras",pasoCst(f,"aceiteTras",1,sm));
        return {causa:"El rebote trasero puede indicar amortiguación insuficiente o un muelle inadecuado.",campos:c,claves:["aceiteTras","muelleTras","precargaTras","neumaticoTras","terreno"],desg:["aceites"],breve:"Revisa amortiguación y muelle traseros."};}},
    {id:"tope",re:/\b(toca el suelo|hace tope)\b/,
      build:function(f,sm){var c={};poner(c,"aceiteTras",pasoCst(f,"aceiteTras",1,sm));
        return {causa:"Puede estar agotando el recorrido de suspensión; comprueba el punto de contacto y el estado de los muelles.",campos:c,claves:["aceiteDel","muelleDel","aceiteTras","muelleTras","precargaDel","precargaTras","alturaLean","grosorLean","terreno"],desg:["aceites"],breve:"Revisa recorrido y precarga antes de rodar."};}},
    {id:"frenaRebota",re:/\b(rebot\w*|bota|botando|salta|saltando|cabecea\w*)\b.*\b(frenar|frenada|frenando|freno)\b|\b(frenar|frenada|frenando)\b.*\b(rebot\w*|bota|botando|salta|saltando|cabecea\w*)\b/,
      build:function(f,sm){var c={};poner(c,"aceiteDel",pasoCst(f,"aceiteDel",1,sm));poner(c,"freno",pasoPct(f,"freno",-10,0,100));poner(c,"escFreno",pasoLista(FRENO_ESC,f,"escFreno",-1));
        return {causa:"La horquilla se comprime y rebota demasiado rápido al frenar, o el freno delantero muerde de golpe y la rueda pierde contacto.",campos:c,claves:["aceiteDel","muelleDel","freno","escFreno","barras"],desg:["aceites","freno"],
          breve:"Para el rebote al frenar, al parar sube el aceite de horquilla y suaviza el freno delantero."};}},
    {id:"delCierra",re:/\b(se cierra|cierra|se mete|se me mete|tuck|se cae (?:hacia )?dentro|se cae en curvas?(?: cerradas?)?)\b/,
      build:function(f,sm){var c={};poner(c,"barras",pasoBarras(f,-2));poner(c,"ganancia",pasoPct(f,"ganancia",5,0,100));poner(c,"aceiteDel",pasoCst(f,"aceiteDel",1,sm));
        if(/^alta/i.test(f.alturaLean||""))c.alturaLean="Media (Serie)";
        return {causa:"La rueda delantera gira más de lo que pides y se cierra: suele ser exceso de inclinación, barras demasiado altas o una horquilla que se hunde.",campos:c,claves:["barras","alturaLean","ganancia","aceiteDel"],desg:["aceites"],
          breve:"Para que no se cierre, al parar baja las barras 2 milímetros y sube un poco el MS6X."};}},
    {id:"delLava",re:/\b(lava|se abre|empuja|pierde la delantera|sin agarre delante|no agarra delante|sub ?gira|subvira|subviraje|se va por fuera|se va de delante|no gira(?: en curva lenta)?)\b/,
      build:function(f,sm){var c={};poner(c,"barras",pasoBarras(f,2));poner(c,"aceiteDel",pasoCst(f,"aceiteDel",-1,sm));poner(c,"ganancia",pasoPct(f,"ganancia",-5,0,100));
        return {causa:"La delantera pierde apoyo y se abre en curva: falta carga o agarre en el neumático delantero, o la horquilla está demasiado dura para el terreno.",campos:c,claves:["barras","aceiteDel","ganancia","neumaticoDel","insertoDel","terreno"],desg:["aceites"],
          extra:textoNeumatico(f,sm),breve:"Para que la delantera no se abra, al parar sube barras 2 milímetros y revisa el neumático delantero."};}},
    {id:"inestable",re:/\b(inestable|nervios[ao](?: en recta)?|bambolea\w*|wobble|zigzaguea\w*|culebrea\w*|vibra\w*|vibracion\w*)\b/,
      build:function(f,sm){var c={};poner(c,"ganancia",pasoPct(f,"ganancia",5,0,100));poner(c,"aceiteDel",pasoCst(f,"aceiteDel",1,sm));
        return {causa:"La moto oscila en recta: suele ser poca estabilización del MS6X, horquilla demasiado blanda o holguras en dirección y rodamientos.",campos:c,claves:["ganancia","aceiteDel","salvaservos","varillaje"],desg:["aceites"],
          extra:"Revisa también holguras de la dirección, rodamientos y equilibrado de las ruedas.",breve:"Para la inestabilidad, al parar sube un poco el MS6X y revisa holguras de dirección."};}},
    {id:"calienta",re:/\b(se calienta|calienta\w*|se quema|sobrecalent\w+|muy caliente|motor caliente|variador caliente|esc caliente)\b/,
      build:function(f){var c={};poner(c,"pinon",pasoPinon(f,-1));poner(c,"escPunch",pasoLista(PUNCH,f,"escPunch",-1));
        return {causa:"Sobrecalentamiento: un piñón grande o un Punch alto obligan al motor y al variador a trabajar al límite, y una cadena tensa o sucia añade carga.",campos:c,claves:["pinon","escPunch","holguraCadena","slipper"],desg:["cadena","flywheel"],
          extra:"Deja enfriar entre tandas y comprueba la holgura de cadena y la ventilación del variador.",breve:"Para el calentamiento, al parar baja piñón o Punch y deja enfriar entre tandas."};}},
    {id:"potencia",re:/\b(pierde potencia|sin potencia|poca potencia|falta potencia|le falta fuerza|no tira|tira poco|no acelera|acelera poco|va lent[ao]|flojea)\b/,
      build:function(f){var c={};poner(c,"escPunch",pasoLista(PUNCH,f,"escPunch",1));if((numeroFicha(f,"pinon")||0)>=21)poner(c,"pinon",pasoPinon(f,-1));
        return {causa:"Falta de empuje: puede ser una LiPo descargada o cansada, un Punch bajo, un piñón demasiado grande para la salida de curva, un Slipper flojo o una cadena con holgura.",campos:c,claves:["escPunch","pinon","slipper","bateria"],desg:["cadena","flywheel"],
          extra:"Comprueba primero el estado y la carga de la LiPo.",breve:"Para recuperar potencia, al parar revisa la LiPo, sube el Punch un nivel y comprueba el Slipper."};}},
    {id:"frenoBrusco",re:/\b(frena (?:brusc\w+|demasiado|mucho|fuerte)|se bloquea|bloquea\w*|freno (?:agresivo|brusco|fuerte)|muy brusco al frenar)\b/,
      build:function(f){var c={};poner(c,"freno",pasoPct(f,"freno",-10,0,100));poner(c,"escFreno",pasoLista(FRENO_ESC,f,"escFreno",-1));
        return {causa:"El freno entra de golpe y bloquea la rueda: el recorrido del freno delantero o la fuerza de frenado del variador son demasiado altos.",campos:c,claves:["freno","escFreno","holguraFreno","disco"],desg:["freno"],
          breve:"Para frenar menos brusco, al parar baja el freno delantero 10 puntos y un escalón el Brake Force."};}},
    {id:"frenoFlojo",re:/\b(no frena|frena poco|frena mal|freno flojo|le falta freno|poco freno)\b/,
      build:function(f){var c={};poner(c,"freno",pasoPct(f,"freno",10,0,100));poner(c,"escFreno",pasoLista(FRENO_ESC,f,"escFreno",1));
        return {causa:"Frenada insuficiente: poco recorrido de freno delantero, cable con holgura o Brake Force bajo.",campos:c,claves:["freno","escFreno","holguraFreno","disco"],desg:["freno"],
          extra:"Revisa la holgura del cable y el estado de la pinza.",breve:"Para frenar más, al parar sube el freno delantero 10 puntos y revisa el cable."};}},
    {id:"wheelie",re:/\b(wheelie|se empina|empina\w*|caballito|se levanta|levanta la delantera|se va de atras)\b/,
      build:function(f){var c={};poner(c,"escPunch",pasoLista(PUNCH,f,"escPunch",-1));poner(c,"pinon",pasoPinon(f,-1));
        return {causa:"La delantera se levanta por exceso de par en la salida: Punch alto, piñón grande o un Slipper demasiado apretado.",campos:c,claves:["escPunch","pinon","slipper","modo"],desg:["cadena","flywheel"],
          breve:"Para evitar el wheelie, al parar baja el Punch un nivel y afloja el Slipper."};}}
  ];
  var generalRe=/\b(como ves mi moto|como (?:esta|ves) mi setup|analiza (?:mi |el )?(?:setup|moto)|que me recomiendas|consejo general|revisa mi (?:moto|setup)|diagnostico (?:general|de mi moto))\b/;
  function contextoFicha(soloGuardada) {
    var f=fichaActual(soloGuardada), disc=f.disc;
    if(disc!=="MX" && disc!=="SM")throw new Error("Selecciona MX Tierra o Supermoto Asfalto en la ficha antes de pedir reglajes.");
    return {f:f,disc:disc,sm:disc==="SM",nombre:disc==="SM"?"Supermoto Asfalto":"MX Tierra"};
  }
  function describirCambios(f,campos) {
    return Object.keys(campos).map(function(k){return (nombresCortos[k]||k)+": de "+(f[k]||"sin especificar")+" a "+campos[k];}).join("; ");
  }
  function resumenFicha(f,claves) {
    return claves.map(function(k){return (nombresCortos[k]||k)+": "+(f[k]||"sin especificar");}).join("; ");
  }
  function avisoDesgaste(ids) {
    var m=cfg&&cfg.moto&&cfg.moto(), d=m&&m.mantenimiento;
    if(!d)return "";
    var total=Number(d.total)||0, comp=d.componentes||{}, vistos={}, bajos=[];
    ids.forEach(function(id){
      var c=limitesMantenimiento[id];if(!c || vistos[id])return;vistos[id]=true;
      var vida=Math.max(0,100-Math.round(Math.max(0,total-(Number((comp[id]||{}).desde)||0))/c.limite*100));
      if(vida<=25)bajos.push(c.nombre+" al "+vida+" %");
    });
    return bajos.length?" Desgaste: "+bajos.join(", ")+"; revísalo antes de tocar reglajes.":"";
  }
  function avisoTelemetria() {
    var t=null,v;
    try{t=cfg&&cfg.telemetria?cfg.telemetria():null;}catch(e){return "";}
    v=t&&Array.isArray(t.vueltas)?t.vueltas.filter(function(n){return Number.isFinite(n)&&n>0;}):[];
    if(v.length<3)return "";
    var media=function(a){return a.reduce(function(x,y){return x+y;},0)/a.length;}, mitad=Math.floor(v.length/2), m1=media(v.slice(0,mitad)), m2=media(v.slice(mitad));
    var seg=function(ms){return (ms/1000).toFixed(1)+" segundos";}, mejor=Math.min.apply(null,v), peor=Math.max.apply(null,v);
    var s=" Telemetría de esta tanda: "+v.length+" vueltas, mejor "+seg(mejor)+", última "+seg(v[v.length-1])+".";
    if(m2>m1*1.03)s+=" El ritmo cae en la segunda mitad de la tanda: puede ser fatiga, batería o suspensión.";
    else if((peor-mejor)/media(v)>0.08)s+=" Tus vueltas varían más de un 8 %: busca constancia antes de cambiar reglajes.";
    return s;
  }
  function diagnostico(ids,pz,soloGuardada) {
    var c=contextoFicha(soloGuardada), campos=pz?Object.assign({},pz.campos):{}, causas=[], extras=[], claves=pz?pz.claves.slice():[], desg=pz?pz.desg.slice():[], breves=pz&&pz.breve?[pz.breve]:[];
    sintomas.filter(function(s){return ids.indexOf(s.id)>=0;}).forEach(function(s){
      var r=s.build(c.f,c.sm);
      causas.push(r.causa);breves.push(r.breve);
      Object.keys(r.campos).forEach(function(k){if(!(k in campos))campos[k]=r.campos[k];});
      r.claves.forEach(function(k){if(claves.indexOf(k)<0)claves.push(k);});
      r.desg.forEach(function(k){if(desg.indexOf(k)<0)desg.push(k);});
      if(r.extra)extras.push(r.extra);
    });
    var cambios=describirCambios(c.f,campos);
    return {campos:campos,disc:c.disc,actual:JSON.stringify(c.f),
      texto:c.nombre+". "+(pz?pz.texto+" ":"")+(causas.length?"Diagnóstico: "+causas.join(" "):"")+(cambios?" Ajustes propuestos: "+cambios+".":" No puedo calcular cifras porque faltan esos valores en la ficha; rellénalos y vuelve a preguntar.")+
        (extras.length?" "+extras.join(" "):"")+" Ficha relevante: "+resumenFicha(c.f,claves)+"."+avisoTelemetria()+avisoDesgaste(desg)+" Son ajustes orientativos; verifica compatibilidad y temperaturas.",
      textoBreve:c.nombre+". "+breves[0]};
  }
  function revisionGeneral() {
    var c=contextoFicha(), f=c.f, sm=c.sm, avisos=[], campos={}, tipo=terrenoTexto(normalizar(f.terreno));
    var neum=normalizar((f.neumaticoDel||"")+" "+(f.neumaticoTras||"")), modo=normalizar(f.modo);
    var copiarNeumaticos=function(cat){["neumaticoDel","neumaticoTras","insertoDel","insertoTras"].forEach(function(k){if(cat.campos[k])campos[k]=cat.campos[k];});};
    if(sm) {
      if(tipo && tipo!=="asfalto")avisos.push("El terreno de la ficha no es asfalto y la moto es Supermoto.");
      if(/dunlop|geomax|mx ?\d+|positron|hole shot|taco/.test(neum)){avisos.push("Llevas neumáticos de tacos MX en una Supermoto; en asfalto no aplican.");copiarNeumaticos(catalogo.asfalto);}
      if(/off-road|dirt/.test(modo)){avisos.push("El Drive Mode es de tierra en una moto de asfalto.");campos.modo="On-Road / Street (2 parpadeos)";}
    } else {
      if(tipo==="asfalto")avisos.push("El terreno de la ficha es asfalto y la moto es MX Tierra.");
      if(/street fighter|slick|supermoto|hot lap|asfalto/.test(neum)){
        avisos.push("Llevas neumáticos de asfalto en una moto MX Tierra.");
        if(tipo && tipo!=="asfalto" && catalogo[tipo])copiarNeumaticos(catalogo[tipo]);
      }
      if(/on-road|street/.test(modo)){avisos.push("El Drive Mode es de asfalto en una moto de tierra.");campos.modo="Off-Road / Dirt (Serie - 1 parpadeo)";}
    }
    [["aceiteDel",false,"horquilla"],["aceiteTras",true,"amortiguador"]].forEach(function(p){
      var n=numeroFicha(f,p[0]), r=rangoCst(sm,p[1]);
      if(n===null || (n>=r[0] && n<=r[1]))return;
      var lista=listaCst(sm,p[1]), cerca=lista.reduce(function(a,b){return Math.abs(b-n)<Math.abs(a-n)?b:a;});
      avisos.push("El aceite de "+p[2]+" ("+n+" cSt) queda fuera del rango habitual de "+r[0]+" a "+r[1]+" cSt para "+c.nombre+".");campos[p[0]]=valorCst(cerca);
    });
    var gan=numeroFicha(f,"ganancia");
    if(gan!==null && (gan<20 || gan>80)){avisos.push("El MS6X al "+gan+" % es extremo; lo habitual está entre 20 y 80 %.");campos.ganancia=String(gan<20?20:80);}
    var fr=numeroFicha(f,"freno");
    if(fr!==null && (fr<30 || fr>85)){avisos.push("El recorrido de freno delantero al "+fr+" % es extremo.");campos.freno=String(fr<30?40:80);}
    if(/nivel 5/.test(normalizar(f.escPunch)) && (numeroFicha(f,"pinon")||0)>=21){avisos.push("Punch 5 con piñón grande castiga mucho motor y variador.");campos.escPunch="Nivel 4 (Serie)";}
    var faltan=["terreno","neumaticoDel","neumaticoTras","aceiteDel","aceiteTras"].filter(function(k){return !f[k] || normalizar(f[k])==="sin especificar";}).map(function(k){return nombresCortos[k]||k;});
    var cambios=describirCambios(f,campos);
    return {campos:campos,disc:c.disc,actual:JSON.stringify(f),
      texto:c.nombre+". Revisión general. "+(avisos.length?"Incoherencias: "+avisos.join(" ")+(cambios?" Ajustes propuestos: "+cambios+".":""):"No veo incoherencias evidentes en los reglajes actuales.")+
        (faltan.length?" Faltan datos en la ficha: "+faltan.join(", ")+".":"")+" "+textoNeumatico(f,sm)+avisoTelemetria()+avisoDesgaste(Object.keys(limitesMantenimiento))+" Son ajustes orientativos; verifica compatibilidad y temperaturas.",
      textoBreve:c.nombre+". "+(avisos.length?"Revisión general: hay puntos a corregir; al parar te los detallo en boxes.":"Revisión general: todo coherente por ahora; en boxes te doy más detalle."),
      valoracion:(avisos.length?avisos[0]:"No veo incoherencias evidentes en los datos indicados.")+(faltan.length?" Faltan datos: "+faltan.join(", ")+".":"")+" Valoración orientativa."};
  }
  function resumenSetup() {
    if(typeof modoRally!=="undefined" && modoRally)return "Setup de Rally orientativo. Comprueba el comportamiento y ajusta una variable cada vez.";
    var disc=fichaActual().disc;
    if(disc==="PISTA_1_5")return "Setup de pista orientativo. Comprueba el comportamiento y ajusta una variable cada vez.";
    if(disc==="TT_1_8" || disc==="TT_1_10")return "Setup off-road orientativo. Comprueba el comportamiento y ajusta una variable cada vez.";
    if(disc!=="MX" && disc!=="SM")return "Selecciona MX Tierra o Supermoto para valorar el setup.";
    return revisionGeneral().valoracion;
  }
  function formulario() {
    var disc=String((cfg && cfg.moto && cfg.moto() || {}).disc||"MX").toUpperCase();
    if(disc==="RALLY" && typeof modoDemo!=="undefined" && modoDemo)
      return '<div class="ingeniero-setup"><b>Setups Rally de ejemplo</b><div class="ingeniero-herramientas">'+
        '<button type="button" onclick="mxDemo.aplicarSetup(\'tierra\')">Tramo Tierra</button>'+
        '<button type="button" onclick="mxDemo.aplicarSetup(\'asfalto\')">Tramo Asfalto</button></div>'+
        '<p>Son valores de ejemplo, no ajustes medidos. Selecciona un tramo y guarda el coche para conservar la hoja durante la demo.</p></div>';
    if(disc==="RALLY" || disc==="PISTA_1_5" || disc==="TT_1_8" || disc==="TT_1_10")
      return '<p>Introduce los ajustes de tu vehículo y guarda los cambios. La hoja no programa el vehículo.</p>';
    return '<details class="ingeniero-setup" id="asistenteSetup"><summary>💡 Asistente Visual Setup (Losi &amp; Pro-Line)</summary>'+
      '<button type="button" class="ingeniero-hablar ingeniero-nombre" onclick="mxIngeniero.abrir(true)">🎙️ Hablar con Ingeniero MX</button>'+
      '<label for="ingenieroTerreno">Terreno</label><select id="ingenieroTerreno" onchange="mxIngeniero.previsualizar(true)">'+
      '<option value="blanda">Tierra Blanda</option><option value="media">Tierra Media</option><option value="dura">Tierra Dura</option><option value="arena">Arena / Barro</option><option value="asfalto">Asfalto Supermoto</option></select>'+
      '<label for="ingenieroPerfil">Característica de pista</label><select id="ingenieroPerfil" onchange="mxIngeniero.previsualizar(true)">'+
      '<option value="tecnica">Técnica / Revirada</option><option value="saltos">Saltos Grandes</option><option value="rectas">Rectas Largas</option><option value="deslizante">Deslizante</option></select>'+
      '<div id="ingenieroVista" class="ingeniero-vista" role="status"></div><button type="button" onclick="mxIngeniero.aplicarVisual()">✅ Aplicar recomendación a esta moto</button>'+
      '<p>Son sugerencias orientativas, no mediciones ni ajustes de fábrica. Comprueba compatibilidad, temperatura y recorrido. Se modifica la hoja, no la moto: revisa y pulsa GUARDAR MOTO.</p>'+
      '<details><summary>Fuentes de catálogo y compatibilidad</summary>'+fuentes.map(function(f){return '<a href="'+f[1]+'" target="_blank" rel="noopener noreferrer">'+f[0]+'</a> ';}).join("")+'</details></details>';
  }
  function previsualizar(recordar) {
    var t=document.getElementById("ingenieroTerreno"), p=document.getElementById("ingenieroPerfil"), vista=document.getElementById("ingenieroVista");
    if(!t || !p || !vista)return null;
    var disc=fichaActual().disc;
    if(disc!==disciplinaVisual) {
      disciplinaVisual=disc;
      if(disc==="SM")t.value="asfalto";
      else if(disc==="MX" && t.value==="asfalto")t.value="blanda";
    }
    var r;
    try { r=consultaMecanica("",t.value,p.value); }
    catch(e){vista.textContent=e.message;ultima=null;return null;}
    if(cfg && cfg.enGaraje() && (recordar || !ultima || ultima.moto!==cfg.moto()))ultima={moto:cfg.moto(),recomendacion:r};
    var resumen=[["Horquilla","aceiteDel"],["Amortiguador","aceiteTras"],["Piñón","pinon"],["Punch","escPunch"],["MS6X","ganancia"],["Barras","barras"]].map(function(par){
      var c=null;MX_FICHA_GRUPOS.forEach(function(g){g.campos.forEach(function(campo){if(campo.key===par[1])c=campo;});});
      var el=c&&document.getElementById(c.id||"setup_"+c.key), propuesto=Object.prototype.hasOwnProperty.call(r.campos,par[1]);
      var valor=propuesto?r.campos[par[1]]:el&&el.value||"sin especificar";
      return par[0]+": "+valor+(par[1]==="ganancia"&&valor!=="sin especificar"?" %":"")+(propuesto?" (propuesto)":" (actual)");
    });
    vista.textContent=r.texto+" "+resumen.join(" · ")+". Los demás ajustes conservan su valor actual.";
    return r;
  }
  function aplicarCampos(campos) {
    if(!cfg.enGaraje())throw new Error("Abre el Garaje para modificar la hoja de setup.");
    var cambios=[];
    Object.keys(campos).forEach(function(k){
      var campo=null;MX_FICHA_GRUPOS.forEach(function(g){g.campos.forEach(function(c){if(c.key===k)campo=c;});});
      if(!campo || k==="disc")throw new Error("Campo de setup no disponible: "+k);
      var el=document.getElementById(campo.id||"setup_"+k), valor=String(campos[k]);
      if(!el)throw new Error("No se encuentra el campo "+campo.label+".");
      if(campo.opciones && !Array.prototype.some.call(el.options,function(o){return o.value===valor;}))throw new Error("Valor no disponible para "+campo.label+".");
      if(campo.tipo==="porcentaje" && (!/^\d+$/.test(valor)||Number(valor)>100))throw new Error("El porcentaje debe estar entre 0 y 100.");
      cambios.push({campo:campo,el:el,valor:valor});
    });
    cambios.forEach(function(c){
      c.el.value=c.valor;
      var slider=document.getElementById((c.campo.id||"setup_"+c.campo.key)+"_slider");
      if(slider)slider.value=c.valor;
    });
    if(cfg.alCambiarFicha)cfg.alCambiarFicha();
    var estado=document.getElementById("gEstadoSetup");
    if(estado)estado.textContent="Hoja actualizada sin guardar. Revisa los cambios y pulsa GUARDAR MOTO.";
  }
  function aplicarVisual() {
    try {
      var r=previsualizar();if(!r)return;
      aplicarCampos(r.campos);ultima={moto:cfg.moto(),recomendacion:r};
      previsualizar();
      document.getElementById("ingenieroVista").textContent+=" Hoja actualizada sin guardar; pulsa GUARDAR MOTO.";
    } catch(e){document.getElementById("ingenieroVista").textContent=e.message;}
  }
  var MUELLE=["Blando","Medio (Serie)","Duro"], LEAN=["Baja (Tope rápido)","Media (Serie)","Alta (Máxima inclinación)"];
  var piezas=[
    {id:"mx33",re:/\bmx ?33\b/,tipo:"neum",nombre:"MX33"},
    {id:"mx53",re:/\bmx ?53\b/,tipo:"neum",nombre:"MX53"},
    {id:"mx14",re:/\bmx ?14\b/,tipo:"neum",nombre:"MX14"},
    {id:"sm",re:/\b(street ?fighter|slicks?|hot ?lap)\b/,tipo:"neum",nombre:"neumático de asfalto"},
    {id:"precarga",re:/\bprecarga\b/,g:"tras",nombre:"la precarga trasera",k:["precargaTras"],d:["aceites"]},
    {id:"aceite",re:/\b(aceites?|cst|centistokes?)\b/,g:"aceite",nombre:"el aceite",k:["aceiteDel","aceiteTras"],d:["aceites"]},
    {id:"horquilla",re:/\bhorquilla\b/,g:"del",nombre:"la horquilla",k:["aceiteDel","muelleDel"],d:["aceites"]},
    {id:"amortiguador",re:/\bamortiguador\b/,g:"tras",nombre:"el amortiguador",k:["aceiteTras","muelleTras","precargaTras"],d:["aceites"]},
    {id:"muelle",re:/\bmuelles?\b/,g:"muelle",nombre:"el muelle",k:["muelleDel","muelleTras"],d:["aceites"]},
    {id:"barras",re:/\b(barras|altura)\b/,g:"geo",nombre:"las barras",k:["barras","alturaLean"],d:[]},
    {id:"lean",re:/\blean ?bars?\b/,g:"geo",nombre:"las Lean Bars",k:["alturaLean","barras"],d:[]},
    {id:"salvaservos",re:/\bsalvaservos\b/,g:"salva",nombre:"el salvaservos",k:["salvaservos","muelleSalva"],d:[]},
    {id:"ms6x",re:/\b(m ?s ?(?:6|seis) ?(?:x|equis)|ganancia|giroscopio)\b/,g:"ganancia",nombre:"el MS6X",k:["ganancia"],d:[]},
    {id:"flywheel",re:/\b(flywheel|volante)\b/,g:"fly",nombre:"el Flywheel",k:[],d:["flywheel"]},
    {id:"punch",re:/\b(punch|esc|variador)\b/,g:"punch",nombre:"el Punch",k:["escPunch"],d:["cadena","flywheel"]},
    {id:"freno",re:/\bfreno\b/,g:"freno",nombre:"el freno",k:["freno","escFreno"],d:["freno"]},
    {id:"pinon",re:/\b(pinon|corona)\b/,g:"pinon",nombre:"el piñón",k:["pinon"],d:["cadena"]},
    {id:"slipper",re:/\bslipper\b/,g:"slipper",nombre:"el Slipper",k:["slipper"],d:["cadena","flywheel"]},
    {id:"cadena",re:/\bcadena\b/,g:"cadena",nombre:"la cadena",k:["holguraCadena"],d:["cadena"]},
    {id:"bateria",re:/\b(bateria|lipo)\b/,g:"bat",nombre:"la batería",k:[],d:[]}
  ];
  var VEC={tras:{traccion:-1,saltos:1,estable:1},del:{giro:-1,frenada:1,estable:1,saltos:1},geo:{giro:1,estable:-1},
    punch:{potencia:1,traccion:-1,wheelie:-1,frio:-1},ganancia:{estable:1,giro:-1},pinon:{estable:1,potencia:-1,frio:-1},
    slipper:{traccion:-1,wheelie:-1,potencia:1},freno:{poder:1,frenada:-1}};
  var FIS={
    tras:["Endurecer la trasera (más precarga, muelle duro o aceite más denso) mantiene la moto alta, recepciona mejor los saltos y estabiliza la recta, pero la rueda copia peor el suelo y pierde tracción.","Ablandar la trasera (menos precarga, muelle blando o aceite menos denso) mejora la tracción y la copia del terreno, pero hunde más al abrir gas y puede dar topes en los saltos.","Si endureces la trasera, baja un nivel el Punch para que no patine; si la ablandas, sube un escalón la horquilla para equilibrar la moto."],
    del:["Endurecer la horquilla (aceite más denso o muelle duro) frena el hundimiento al frenar y estabiliza la delantera, pero carga menos el neumático y la moto gira menos.","Ablandar la horquilla (aceite menos denso o muelle blando) da más agarre delante y mejor giro, pero se hunde más al frenar y rebota menos controlada.","Si endureces la horquilla, sube un poco las barras para que siga entrando en curva; si la ablandas, vigila el rebote al frenar."],
    geo:["Subir barras o Lean Bars hace que la Promoto entre antes en curva y ruede más inclinada, pero queda menos estable en recta y puede cerrarse.","Bajar barras o Lean Bars da una moto más estable y predecible, pero con menos inclinación y giro.","Si las subes, añade un poco de MS6X; si las bajas, quítale algo para que no quede perezosa."],
    punch:["Subir el Punch da más pegada en la salida de curva, pero patina más y favorece el wheelie y el calor del variador.","Bajar el Punch suaviza la entrega: más tracción y menos calor, a costa de menos empuje.","Con poco agarre o temperatura alta baja el Punch; con buen agarre y pilotaje agresivo puedes subirlo."],
    ganancia:["Subir el MS6X estabiliza la moto en recta y frena las oscilaciones, pero deja la dirección menos viva.","Bajar el MS6X da una dirección más ágil, pero la moto queda más nerviosa en recta.","Con poco agarre o tierra suelta conviene más MS6X; con mucho agarre, menos."],
    pinon:["Un piñón mayor da más velocidad punta pero menos aceleración y más calor.","Un piñón menor acelera mejor y calienta menos, pero pierde punta.","Ajusta el piñón según la longitud de las rectas y la temperatura del motor."],
    slipper:["Apretar el Slipper transmite más par al suelo: más empuje, pero más patinaje y wheelie.","Aflojar el Slipper protege la transmisión y la tracción, pero pierde algo de empuje.","Con poco agarre afloja el Slipper; revisa también el estado de la cadena."],
    freno:["Subir el freno delantero muerde antes y frena más fuerte, pero puede bloquear la rueda y hacer rebotar la horquilla.","Bajar el freno delantero da una frenada más progresiva, pero frena menos.","Ajusta el freno junto con el Brake Force y la densidad de la horquilla."],
    salva:["Un salvaservos más duro da una dirección más directa y precisa, pero transmite más los golpes al servo.","Un salvaservos más blando absorbe mejor los impactos y los baches, pero la dirección se siente menos directa.","Revisa holguras de la dirección antes de cambiar el salvaservos."],
    fly:["Un Flywheel más pesado suaviza la entrega y ayuda a la tracción; uno más ligero responde antes pero patina más.","Con un Flywheel más ligero la respuesta es más viva; en suelo suelto puede patinar.","Revisa también los rodamientos del Flywheel según su desgaste."],
    cadena:["Una cadena tensa o sucia añade carga y calor al motor y roba potencia.","Una cadena con demasiada holgura salta y desgasta piñón y corona.","Lubrica la cadena y comprueba su holgura y desgaste."],
    bat:["Una LiPo cansada o fría pierde punch y hace que la moto parezca floja.","Una LiPo caliente indica exceso de carga: revisa piñón, Punch y cadena.","Controla la carga y la temperatura de la LiPo antes de tocar reglajes."]
  };
  function segmentos(t){return t.split(/\s+(?:y|pero|aunque|ademas|tambien)\s+|[.;?!]/);}
  function dirPieza(p,t) {
    var seg=segmentos(t).filter(function(s){return p.re.test(s);})[0]||t;
    var up=/\b(sub\w*|aument\w*|apriet\w*|endurec\w*|mas (?:duro|dura|alto|alta)|mayor)\b/.test(seg), dn=/\b(baj\w*|quit\w*|reduc\w*|afloj\w*|ablan\w*|menos|menor|mas (?:blando|blanda|bajo|baja))\b/.test(seg);
    return {d:up!==dn?(up?1:-1):0,seg:seg,h:/\b(subi|baje|quite|puse|monte|cambie|aumente|apriete|afloje|endureci|ablande|reduje|he (?:subido|bajado|quitado|puesto|montado|cambiado|aumentado))\b/.test(seg)};
  }
  function ladoPieza(seg,t,w) {
    var s=[seg,t];
    for(var i=0;i<2;i++) {
      var del=/\b(delant\w*|horquilla)\b/.test(s[i]), tras=/\b(tras\w*|atras|amortiguador)\b/.test(s[i]);
      if(del!==tras)return del?"del":"tras";
    }
    return (w.giro||w.frenada)?"del":"tras";
  }
  function deseos(t,ids) {
    var mapa={frenaRebota:{frenada:1},delCierra:{giro:-1},delLava:{giro:1},inestable:{estable:1},calienta:{frio:1},potencia:{potencia:1},frenoBrusco:{frenada:1},frenoFlojo:{poder:1},wheelie:{wheelie:1}}, w={};
    (ids||[]).forEach(function(id){Object.keys(mapa[id]||{}).forEach(function(k){w[k]=mapa[id][k];});});
    if(/\b(patina\w*|derrap\w*|desliza\w*|pierde agarre|sin agarre|poco agarre|traccion)\b/.test(t))w.traccion=1;
    if(/\b(no gira|gira mal|no entra en curva|no gira bien)\b/.test(t))w.giro=1;
    if(/\b(rebot\w*|tope|topa|saltos?|recepcion)\b/.test(t))w.saltos=1;
    return w;
  }
  function pasoMm(f,d){var n=numeroFicha(f,"precargaTras");return n===null||n+d<0?null:(n+d)+"mm";}
  function camposPieza(p,g,f,sm,d) {
    var c={}, k;
    switch(p.id) {
      case "precarga":poner(c,"precargaTras",pasoMm(f,d));break;
      case "aceite":case "horquilla":case "amortiguador":k=g==="del"?"aceiteDel":"aceiteTras";poner(c,k,pasoCst(f,k,d,sm));break;
      case "muelle":k=g==="del"?"muelleDel":"muelleTras";poner(c,k,pasoLista(MUELLE,f,k,d));break;
      case "barras":poner(c,"barras",pasoBarras(f,2*d));break;
      case "lean":poner(c,"alturaLean",pasoLista(LEAN,f,"alturaLean",d));break;
      case "ms6x":poner(c,"ganancia",pasoPct(f,"ganancia",5*d,0,100));break;
      case "punch":poner(c,"escPunch",pasoLista(PUNCH,f,"escPunch",d));break;
      case "freno":poner(c,"freno",pasoPct(f,"freno",10*d,0,100));break;
      case "pinon":poner(c,"pinon",pasoPinon(f,d));break;
    }
    return c;
  }
  function evaluarPieza(p,f,sm,t,w) {
    var inf=dirPieza(p,t), g=p.g, d=inf.d, hayW=Object.keys(w).length>0, campos={}, texto, v;
    if(g==="aceite" || g==="muelle")g=ladoPieza(inf.seg,t,w);
    v=VEC[g];
    var fis=FIS[g], sc=function(x){var s=0;if(v)Object.keys(v).forEach(function(k){s+=v[k]*x*(w[k]||0);});return s;};
    if(d) {
      var s=sc(d), base=fis[d>0?0:1];
      if(s<0) {
        campos=camposPieza(p,g,f,sm,-d);
        texto=base+(inf.h?" Para lo que describes, ese cambio va en contra: lo mejor es revertirlo.":" Para lo que describes, ese cambio lo empeora: mejor haz justo lo contrario.");
      } else if(s>0) {
        if(!inf.h)campos=camposPieza(p,g,f,sm,d);
        texto=base+(inf.h?" Va en la buena dirección para lo que describes; dale unas vueltas antes de tocar más.":" Va en la buena dirección para lo que describes.");
      } else texto=base;
    } else {
      var s1=sc(1);
      if(hayW && s1!==0) {
        var dd=s1>0?1:-1;campos=camposPieza(p,g,f,sm,dd);
        texto=fis[dd>0?0:1]+" Para lo que describes conviene "+(dd>0?"subir":"bajar")+" "+p.nombre+".";
      } else texto=fis[0]+" "+fis[1];
    }
    return {texto:texto+" "+fis[2],campos:campos,breve:"Sobre "+p.nombre+", al parar lo revisamos en boxes con la ficha delante."};
  }
  function reglaNeumatico(id,x) {
    var f=x.f, sm=x.sm, mx=id!=="sm", campos=x.campos, texto, breve;
    if(sm===mx) {
      return {texto:mx?"Estás en Supermoto Asfalto: los Dunlop MX de tacos no se montan en asfalto. Usa Pro-Line Street Fighter, o Slick en asfalto seco y limpio.":"Street Fighter, Slick y Hot Lap son neumáticos de asfalto: en MX Tierra usa Dunlop MX33, MX53 o MX14 según el terreno.",
        breve:"Ese neumático no corresponde a la disciplina de la moto; revísalo en boxes."};
    }
    if(id==="mx33") {
      texto="El MX33 es un neumático de taco blando con mucha mordiente en tierra suelta o intermedia: al abrir gas engancha y la trasera se hunde más.";
      if(x.roto) {
        texto+=" Como el circuito está muy roto o bacheado, sí puedes quitar 1 mm de precarga para que la trasera copie mejor los baches.";
        poner(campos,"precargaTras",pasoMm(f,-1));
      } else {
        texto+=" Por eso NO quites precarga: mantenla, o súbela de 1 a 2 mm, o sube 50 cSt el aceite del amortiguador trasero."+(x.dPrec<0?" Quitarla con este neumático hundiría aún más la trasera y perderías tracción.":"");
        poner(campos,"precargaTras",pasoMm(f,1));
        if(x.hayAceite)poner(campos,"aceiteTras",pasoCst(f,"aceiteTras",1,sm));
      }
      if(x.w.traccion) {
        if(x.tt==="dura")texto+=" Si derrapa en terreno duro, el MX33 es demasiado blando para esa tierra: prueba el MX53.";
        else {texto+=" Si derrapa, falta controlar el par: baja un nivel el Punch y suaviza un poco la trasera.";poner(campos,"escPunch",pasoLista(PUNCH,f,"escPunch",-1));}
      }
      breve="Con el MX33 no quites precarga; al parar mantenla o súbela uno o dos milímetros.";
    } else if(id==="mx53") {
      texto="El MX53 es un taco medio-duro pensado para terreno duro o compacto.";
      if(x.tt==="dura") {
        texto+=" En suelo duro conviene suavizar la trasera y bajar la precarga para ganar tracción.";
        poner(campos,"precargaTras",pasoMm(f,-1));poner(campos,"aceiteTras",pasoCst(f,"aceiteTras",-1,sm));
      } else texto+=" Si el suelo es blando se queda corto de mordiente; si es duro, suaviza la trasera y baja la precarga para ganar tracción.";
      if(x.w.traccion && x.tt==="dura")texto+=" Si aun así patina, baja un nivel el Punch.";
      breve="Con el MX53 en suelo duro, al parar suaviza la trasera y baja un poco la precarga.";
    } else if(id==="mx14") {
      texto="El MX14 es el neumático de arena y barro: taco alto y espaciado. La trasera debe ir más firme para que no se hunda y el Punch más alto para que empuje. Monta la llanta V2 Bead.";
      poner(campos,"aceiteTras",pasoCst(f,"aceiteTras",1,sm));poner(campos,"muelleTras",pasoLista(MUELLE,f,"muelleTras",1));poner(campos,"escPunch",pasoLista(PUNCH,f,"escPunch",1));
      breve="Con el MX14, al parar endurece la trasera y sube un nivel el Punch.";
    } else {
      texto="Con Street Fighter, Slick o Hot Lap el agarre es muy alto: la moto apoya más y rueda más inclinada. Endurece los aceites un escalón, baja el centro de gravedad con menos precarga y ajusta las Lean Bars a la inclinación máxima.";
      poner(campos,"aceiteDel",pasoCst(f,"aceiteDel",1,sm));poner(campos,"aceiteTras",pasoCst(f,"aceiteTras",1,sm));poner(campos,"precargaTras",pasoMm(f,-1));
      campos.alturaLean="Alta (Máxima inclinación)";
      breve="Con ese neumático de asfalto, al parar endurece aceites y sube las Lean Bars.";
    }
    return {texto:texto,breve:breve};
  }
  function consultaPiezas(texto,ids) {
    var c=contextoFicha(), f=c.f, sm=c.sm, t=normalizar(texto), w=deseos(t,ids), campos={}, textos=[], claves=[], desg=[], breves=[], cubierto={};
    var pres=piezas.filter(function(p){return p.re.test(t);}), prec=pres.filter(function(p){return p.id==="precarga";})[0];
    var tt=terrenoTexto(t)||terrenoTexto(normalizar(f.terreno)), roto=/\b(roto|rota|bache\w*|surcos?|rodera\w*)\b/.test(t+" "+normalizar(f.terreno));
    var x={f:f,sm:sm,w:w,tt:tt,roto:roto,campos:campos,hayAceite:pres.some(function(p){return p.id==="aceite";}),dPrec:prec?dirPieza(prec,t).d:0};
    var neums=pres.filter(function(p){return p.tipo==="neum";});
    neums.forEach(function(p){
      var r=reglaNeumatico(p.id,x);textos.push(r.texto);breves.push(r.breve);
      cubierto.precarga=cubierto.aceite=true;
      ["neumaticoTras","neumaticoDel","terreno","precargaTras","aceiteTras"].forEach(function(k){if(claves.indexOf(k)<0)claves.push(k);});
    });
    pres.filter(function(p){return p.tipo!=="neum" && !cubierto[p.id];}).forEach(function(p){
      var r=evaluarPieza(p,f,sm,t,w);textos.push(r.texto);breves.push(r.breve);
      Object.keys(r.campos).forEach(function(k){if(!(k in campos))campos[k]=r.campos[k];});
      p.k.concat(Object.keys(r.campos)).forEach(function(k){if(claves.indexOf(k)<0)claves.push(k);});
      p.d.forEach(function(k){if(desg.indexOf(k)<0)desg.push(k);});
    });
    var pz={campos:campos,claves:claves,desg:desg,texto:textos.join(" "),breve:breves[0]};
    if(ids && ids.length)return diagnostico(ids,pz);
    var cambios=describirCambios(f,campos);
    return {campos:campos,disc:c.disc,actual:JSON.stringify(f),
      texto:c.nombre+". "+pz.texto+(cambios?" Ajustes propuestos: "+cambios+".":"")+(claves.length?" Ficha relevante: "+resumenFicha(f,claves)+".":"")+avisoTelemetria()+avisoDesgaste(desg)+" Son ajustes orientativos; verifica compatibilidad y temperaturas.",
      textoBreve:c.nombre+". "+pz.breve};
  }
  function analizar(texto) {
    var t=normalizar(texto), orden=/\b(pon|poner|aplica|aplicar|sube|baja|ajusta|cambia|configura|establece|horquilla a)\b/.test(t);
    if (/\b(cambio de bateria|bateria nueva|nueva bateria|reset bateria|reiniciar bateria|bateria cargada)\b/.test(t)) return {tipo:"reiniciar_bateria"};
    if (/^(?:salida|dar salida|iniciar (?:la )?tanda|empezar (?:la )?carrera)$/.test(t)) return {tipo:"salida_solo"};
    if (/^(?:si|no)$/.test(t)) return {tipo:"confirmacion_lipo",reiniciar:t==="si"};
    if(typeof modoRally!=="undefined" && modoRally) {
      if(/\b(subviraje|subvira|se va de delante|no gira)\b/.test(t))
        return {tipo:"rally",texto:"Entra más suave y comprueba el agarre delantero. En boxes revisa geometría y diferencial delantero, cambiando un ajuste cada vez."};
      if(/\b(sobreviraje|sobrevira|se va de atras|derrapa de atras)\b/.test(t))
        return {tipo:"rally",texto:"Dosifica el gas y comprueba el agarre trasero. En boxes revisa convergencia y diferencial trasero antes de cambiar nada."};
      if(/\b(salto|saltos|rebota|bota|botando|aterrizaje|recepcion)\b/.test(t))
        return {tipo:"rally",texto:"En los saltos reduce el gas y observa la recepción. Revisa altura y amortiguadores en boxes, sin hacer varios cambios a la vez."};
      if(/\b(traccion|patina|no agarra|agarre)\b/.test(t))
        return {tipo:"rally",texto:"Acelera progresivamente y comprueba neumáticos y superficie. En boxes revisa los diferenciales y cambia un ajuste cada vez."};
      if(/\b(setup|reglajes?|neumaticos|diferencial)\b/.test(t))
        return {tipo:"rally",texto:"Revisa que los neumáticos correspondan al tramo y comprueba altura, geometría y diferenciales. Describe el comportamiento del coche para concretar."};
      return {tipo:"rally",texto:"Describe si el coche subvira, sobrevira, rebota en los saltos o pierde tracción para revisar el setup."};
    }
    if (/\b(mantenimiento|revision)\s+(completo|completa|general)\b/.test(t)) return {tipo:"mantenimiento",componente:"todos"};
    if (/\b(cadena|pinon|corona)\b/.test(t) && /\b(nueva|nuevo|cambiada|cambiado|revisada|revisado)\b/.test(t)) return {tipo:"mantenimiento",componente:"cadena"};
    if (/\b(flywheel|volante|rodamientos)\b/.test(t) && /\b(nueva|nuevo|cambiada|cambiado|revisada|revisado|revisados)\b/.test(t)) return {tipo:"mantenimiento",componente:"flywheel"};
    if (/\b(freno|pinza|cable)\b/.test(t) && /\b(nueva|nuevo|cambiada|cambiado|revisada|revisado)\b/.test(t)) return {tipo:"mantenimiento",componente:"freno"};
    if (/\b(aceite|aceites)\b/.test(t) && /\b(nuevo|nuevos|cambiado|cambiados|revisado|revisados)\b/.test(t)) return {tipo:"mantenimiento",componente:"aceites"};
    if(orden && /\b(aplica|aplicar)\b.*\b(recomendacion|ajustes?|(?:estos|esos|los) cambios)\b/.test(t))return {tipo:"aplicar"};
    if(orden && /\b(mx\s*33|mx\s*53|mx\s*14)\b/.test(t)) {
      var clave=/mx\s*14/.test(t)?"arena":/mx\s*53/.test(t)?"media":"blanda", neum=catalogo[clave].campos;
      var camposNeumaticos={neumaticoTras:neum.neumaticoTras};
      if(neum.neumaticoDel)camposNeumaticos.neumaticoDel=neum.neumaticoDel;
      return {tipo:"campos",campos:camposNeumaticos, aviso:clave==="arena"?" El MX14 trasero desmontado necesita llanta V2 Bead.":""};
    }
    if(orden && /\b(ms\s*(?:6|seis)\s*(?:x|equis)|m\s+s\s*(?:6|seis)\s*(?:x|equis)|ganancia|giroscopio)\b/.test(t)) {
      var gain=numero(t);return gain===null||gain>100?{tipo:"error",texto:"Indica un MS6X entre 0 y 100 por ciento."}:{tipo:"campos",campos:{ganancia:String(gain)}};
    }
    if(orden && /\bpinon\b/.test(t)) {
      var pinon=numero(t);return [18,19,20,21,22].indexOf(pinon)<0?{tipo:"error",texto:"Indica un piñón disponible entre 18 y 22 dientes."}:{tipo:"campos",campos:{pinon:pinon===20?"20T (Serie)":pinon+"T"}};
    }
    if(orden && /\bhorquilla\b/.test(t)) {
      var aceite=numero(t), opcion=aceite===200?"200 cSt (Serie - 20wt)":aceite+" cSt";
      return [100,150,200,250,300,350,400,450,500,600,700,800,1000].indexOf(aceite)<0?{tipo:"error",texto:"Indica una densidad de horquilla disponible en la ficha."}:{tipo:"campos",campos:{aceiteDel:opcion}};
    }
    var terreno=terrenoTexto(t), perfil="";
    var encontrados=sintomas.filter(function(s){return s.re.test(t) && !(s.id==="tope" && /\b(saltos?|recepcion)\b/.test(t));}).slice(0,2), idsSint=encontrados.map(function(s){return s.id;});
    var enc=piezas.filter(function(p){return p.re.test(t);});
    if(enc.length && (!encontrados.length || enc.some(function(p){return p.tipo==="neum" || dirPieza(p,t).d;})))
      return {tipo:"pieza",piezas:enc.map(function(p){return p.id;}),sintomas:idsSint};
    if(encontrados.length)return {tipo:"diagnostico",sintomas:idsSint};
    if(/\b(direccion|salvaservos|servo)\b/.test(t) && /\b(rebota|rebote|imprecision|salvaservos|servo)\b/.test(t))return {tipo:"perfil",perfil:"direccion"};
    if(/\b(rebota|rebote|bota|botando|tope|saltos|salto|recepcion)\b/.test(t))perfil="saltos";
    else if(/\b(no gira|gira mal|se va recta al girar|revirado|revirada|tecnico|tecnica|agilidad|curva)\b/.test(t))perfil="tecnica";
    else if(/\b(patina|deslizante|agarre|traccion)\b/.test(t))perfil="deslizante";
    else if(/\b(velocidad|punta|recta|rectas)\b/.test(t))perfil="rectas";
    else if(/\b(direccion|salvaservos|servo)\b/.test(t))return {tipo:"perfil",perfil:"direccion"};
    if(!perfil && !terreno && (generalRe.test(t) || /\b(setup|reglajes?)\b/.test(t)))return {tipo:"diagnostico",general:true};
    if(terreno)return {tipo:"recomendacion",terreno:terreno,perfil:perfil};
    if(perfil && perfil!=="deslizante")return {tipo:"perfil",perfil:perfil};
    if(perfil)return {tipo:"aclarar",texto:"Indica el terreno para elegir un neumático. "+perfiles.deslizante.texto};
    if(/\b(neumaticos?|ruedas?|gomas?|terreno|tierra|arena|barro|asfalto|supermoto|karting|pista)\b/.test(t))
      return {tipo:"aclarar",texto:"Indica terreno o problema: neumáticos, saltos, dirección, agarre o rectas. En Garaje también puedes dictar cambios concretos."};
    return {tipo:"aclarar",desconocida:true,texto:"no he reconocido el síntoma. Cuéntame dónde y cuándo ocurre: ¿delante o detrás, al entrar, a mitad o al salir de curva, en frenada, en saltos o en recta? También puedes pedirme que analice tu setup o preguntarme por una pieza, por ejemplo: «¿qué precarga uso con MX33?», «subí aceite y ahora no gira» o «con el MX53 patina»."};
  }
  function estado(texto, etiqueta) {
    var el=document.getElementById("ingenieroRespuesta");if(!el)return;
    if(!etiqueta){el.textContent=texto;return;}
    if(typeof document.createElement==="function" && typeof document.createTextNode==="function" && el.appendChild) {
      var badge=document.createElement("span");
      badge.className="ingeniero-motor";
      badge.style.cssText="display:inline-block;margin-right:6px;padding:1px 5px;border-radius:8px;font-size:9px;opacity:.72;background:rgba(255,255,255,.08)";
      badge.textContent=etiqueta;
      el.textContent="";
      el.appendChild(badge);
      el.appendChild(document.createTextNode(" "+texto));
    } else el.textContent=etiqueta+" · "+texto;
  }
  function numeroVoz(n) {
    var unidades=["cero","uno","dos","tres","cuatro","cinco","seis","siete","ocho","nueve",
      "diez","once","doce","trece","catorce","quince","dieciséis","diecisiete","dieciocho","diecinueve",
      "veinte","veintiuno","veintidós","veintitrés","veinticuatro","veinticinco","veintiséis","veintisiete","veintiocho","veintinueve"];
    var decenas=["","","veinte","treinta","cuarenta","cincuenta","sesenta","setenta","ochenta","noventa"];
    var centenas=["","","doscientos","trescientos","cuatrocientos","quinientos","seiscientos","setecientos","ochocientos","novecientos"];
    if(n<30)return unidades[n];
    if(n<100)return decenas[Math.floor(n/10)]+(n%10?" y "+unidades[n%10]:"");
    if(n===100)return "cien";
    if(n<1000)return (n<200?"ciento":centenas[Math.floor(n/100)])+(n%100?" "+numeroVoz(n%100):"");
    if(n<1000000)return (Math.floor(n/1000)===1?"mil":numeroVoz(Math.floor(n/1000))+" mil")+(n%1000?" "+numeroVoz(n%1000):"");
    return String(n);
  }
  function humanizarTextoParaVoz(texto) {
    return String(texto||"")
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu,"")
      .replace(/\bMS6X(?:\s+Gain)?\b/gi,"M S 6 equis").replace(/\bESC\b/gi,"variador")
      .replace(/\bLiPo\b/gi,"batería lipo").replace(/\bcSt\b/gi,"centistokes").replace(/\bmm\b/gi,"milímetros")
      .replace(/(\d)\s*[–—-]\s*(?=\d)/g,"$1 a ").replace(/\+/g,"más ")
      .replace(/→/g,", ").replace(/[•|*#]/g,". ")
      .replace(/([.,;:])(?:\s*[.,;:])+/g,"$1").replace(/\s+/g," ").trim();
  }
  function elegirVoz(voces) {
    var es=(voces||[]).filter(function(v){return /^es(?:[-_]|$)/i.test(v.lang||"");});
    var orden=[/natural|neural/i,/google.*espa[nñ]ol/i,/alvaro|álvaro/i,/elvira/i,/m[oó]nica/i,/jorge/i,/paulina/i];
    for(var i=0;i<orden.length;i++) {
      var v=es.find(function(x){return orden[i].test(x.name||"");});
      if(v)return v;
    }
    return null;
  }
  function textoVozMecanica(texto) {
    return humanizarTextoParaVoz(texto.replace(/\bMS6X(?:\s+Gain)?\b/gi,"eme ese seis equis").replace(/\b1\s*\/\s*4\b/g,"un cuarto"))
      .replace(/%/g," por ciento").replace(/\s*\/\s*/g," o ")
      .replace(/\b\d+(?:[.,]\d+)?\b/g,function(valor){
        var partes=valor.split(/[.,]/), entero=numeroVoz(Number(partes[0]));
        return partes.length===1 ? entero : entero+" coma "+partes[1].split("").map(function(d){return numeroVoz(Number(d));}).join(" ");
      })
      .replace(/Por qué:/,"Mira, te explico por qué.")
      .replace(/Si endureces demasiado/,"Ten en cuenta que si endureces demasiado")
      .replace(/\s+/g," ").trim();
  }
  function responder(texto, vozPermitida, requiereParado, trato, valido, etiqueta, esperarMicro) {
    estado(texto,etiqueta);
    if(cfg.alResponder)cfg.alResponder(texto,etiqueta);
    if(vozPermitida===false || (cfg.vozHabilitada && !cfg.vozHabilitada())){if(esperarMicro)reanudarRadioConsulta();return;}
    if(!("speechSynthesis" in window)){estado(texto+" La voz no está disponible en este navegador.",etiqueta);if(esperarMicro)reanudarRadioConsulta();return;}
    if(etiqueta!=="✨ IA" && !cfg.vozSegura()){estado(texto+" Voz omitida por seguridad cerca de meta; la respuesta permanece en pantalla.",etiqueta);if(esperarMicro)reanudarRadioConsulta();return;}
    var opciones={natural:!!requiereParado,trato:trato,inmediato:true,esperarMicro:!!esperarMicro,valido:function(){
      if(valido && !valido())return false;
      var seguro=(!cfg.vozHabilitada || cfg.vozHabilitada()) && (etiqueta==="✨ IA" || cfg.vozSegura()) && !(requiereParado && estadoEnPista());
      if(!seguro)estado(texto+" Voz omitida por seguridad en pista; la respuesta permanece en pantalla.",etiqueta);
      return seguro;
    }};
    if(!cfg.estiloVozPersonalizado || !cfg.estiloVozPersonalizado()) {
      opciones.pitch=1;opciones.rate=1.22;
    }
    if(esperarMicro)opciones.onfinish=reanudarRadioConsulta;
    var breve=etiqueta==="✨ IA" ? texto : (limitarFrases(texto,2) || texto);
    if(!hablarEnCola(humanizarTextoParaVoz(requiereParado?textoVozMecanica(breve):breve),3,opciones) && esperarMicro)reanudarRadioConsulta();
  }
  function reanudarRadioConsulta() {
    var modal=document.getElementById("ingenieroModal");
    if(modal && modal.style.display!=="none" && !(typeof mxJefa!=="undefined" && mxJefa.ocupandoMicro()) &&
      typeof window.mxRadioTallerCambio==="function")
      Promise.resolve(window.mxRadioTallerCambio(false)).catch(function(err){console.error("No se pudo reanudar la radio:",err);estado("No se pudo reanudar el micrófono: "+err.message);});
  }
  function resolverConsultaLocal(texto, a, nombre) {
    var d, respuesta, terrenoPedido="", parado=!estadoEnPista();
    if(a.tipo==="diagnostico" || a.tipo==="pieza") {
      d=a.piezas?consultaPiezas(texto,a.sintomas):a.general?revisionGeneral():diagnostico(a.sintomas);
      ultima={moto:cfg.moto(),recomendacion:d};
      respuesta=nombre+", "+(parado?d.texto:d.textoBreve);
    } else if(a.tipo==="aclarar" && a.desconocida) {
      ultima=null;respuesta=nombre+", "+a.texto;
    } else if(a.tipo==="recomendacion" || a.tipo==="perfil" || a.tipo==="aclarar") {
      terrenoPedido=/\b(neumaticos?|ruedas?|terreno|tierra|arena|barro|asfalto|supermoto|karting|pista)\b/.test(normalizar(texto))?a.terreno:"";
      d=consultaMecanica(texto,terrenoPedido,a.perfil);
      ultima={moto:cfg.moto(),recomendacion:d};
      respuesta=nombre+", "+(parado?d.texto:d.textoBreve);
    } else {
      ultima=null;
      respuesta=nombre+", "+a.texto;
    }
    return {texto:respuesta,parado:parado};
  }
  function notificarEstadoRadio(desdeRadio, texto, etiqueta) {
    if(!desdeRadio || !cfg.estadoRadio)return;
    cfg.estadoRadio(etiqueta?etiqueta+" · "+texto:texto);
  }
  function briefingPostManga(datos, respaldo, vozPermitida, alCompletar) {
    var texto=String(respaldo||"Tanda finalizada.");
    responder(texto,vozPermitida,false,null,null,"📊 Local");
    if(typeof alCompletar==="function") {
      try {alCompletar(texto,false);}
      catch(err){console.error("No se pudo actualizar el resultado del briefing:",err);}
    }
    return Promise.resolve({texto:texto,gemini:false});
  }
  function esComandoOperativoDirecto(texto) {
    var t=normalizar(texto);
    if(/^(?:si|no)$/.test(t))return true;
    if(/^(?:caida|me he caido|cambio(?: de)? bateria|bateria nueva|nueva bateria|reset bateria|reiniciar bateria|bateria cargada|salida|dar salida|iniciar(?: la)? tanda|empezar(?: la)? carrera|stop|parar(?: manga)?|finalizar manga|detener(?: manga)?|prueba de radio|prueba radio|me recibes|comprobar microfono|mantenimiento)\b/.test(t))return true;
    if(/^(?:cadena|pinon|corona|flywheel|volante|rodamientos|freno|pinza|cable|aceite|aceites)\b/.test(t) &&
      /\b(nueva|nuevo|nuevas|nuevos|cambiada|cambiado|cambiadas|cambiados|revisada|revisado|revisadas|revisados)\b/.test(t))return true;
    if(/^(?:aplica|aplicar)\b.*\b(?:ajuste|ajustes|recomendacion|cambios)\b/.test(t))return true;
    if(/^(?:pon|poner|sube|baja|ajusta|cambia|configura|establece|horquilla a)\b/.test(t)) {
      var a=analizar(texto);
      return ["campos","aplicar","mantenimiento","reiniciar_bateria","error"].indexOf(a.tipo)>=0;
    }
    return false;
  }
  function esConsultaMecanica(texto) {
    var t=normalizar(texto);
    if(/\b(setup|reglajes?|horquillas?|amortiguadores?|giroscopio|lean\s*bars?|ms\s*(?:6|seis)\s*(?:x|equis)|precarga|muelle|salvaservos|suspension|neumaticos?|pinon|corona|slipper|flywheel|variador|esc|punch|diferenciales?|camber|convergencia|traccion)\b/.test(t))return true;
    if(/\b(?:tierra|terreno|pista)\b/.test(t) && /\b(?:blanda|blando|suelta|suelto|humeda|humedo|dura|duro|seca|seco|media|medio|compacta|compacto)\b/.test(t))return true;
    if(/\b(rebot\w*|bota|botando|se va de delante|se va de atras|se va recta al girar|subvira|subviraje|sobrevira|sobreviraje|bambolea\w*|wobble|zigzaguea\w*|culebrea\w*|toca el suelo|(?:hace|hacer|hizo) tope|no gira|se cae en curvas?|pierde la delantera|sin agarre|no agarra|patina|derrapa|pierde potencia|sin potencia|no acelera|no frena|frena poco|se empina|caballito|wheelie)\b/.test(t) || /^tope[.!?]*$/.test(t.trim()))return true;
    if(/\b(?:agarre|frenada)\b/.test(t) && /\b(?:delante|detras|atras|fuerte|asfalto|curva)\b/.test(t))return true;
    if(/\b(nervios[ao]|inestable)\b/.test(t) && (!/\b(estoy|siento|sientes)\b/.test(t) || /\b(moto|coche)\b/.test(t)))return true;
    if(/\b(mx\s*(?:14|33|53)|street\s*fighter|slicks?|hot\s*lap)\b/.test(t))return true;
    if(/\b(moto|coche|motor|freno|cadena|bateria|lipo|ruedas?|aceite|muelle|servo|barras)\b/.test(t) &&
       /\b(revisa|revisar|analiza|analizar|como|que|ajusta|ajustar|regula|regular|cambia|cambiar|tiene|hace|funciona|caliente|calienta|temperatura|falla|problema|ruido|vibra|pierde|demasiado|poco|dura|blanda|desgaste|salto|saltos)\b/.test(t))return true;
    return false;
  }
  var mensajeInterferencias="Perdona, hay interferencias en la radio y no te he escuchado bien, ¿me lo repites?";
  function responderInterferencias(vozPermitida, desdeRadio, turno, motivo) {
    if(typeof navigator!=="undefined" && navigator.onLine===false) {
      responder(mensajeInterferencias,vozPermitida,false,"nunca",function(){return turno===secuenciaCharla;},"⚠️ Radio",true);
      notificarEstadoRadio(desdeRadio,mensajeInterferencias,"⚠️ Radio");
      return;
    }
    var detalle=/^(?:Modo Demo: Gemini no disponible|Modo Offline activo|sin API key|límite diario (?:alcanzado|configurado en 0)|Se ha alcanzado la cuota diaria por piloto \(\d+\)\.|Categoría cerrada: .{1,80}|Firebase (?:clave|límite|cuota|cuentas|categorías|estadísticas): .{1,160}|Gemini error HTTP \d{3}|Gemini sin modelos compatibles|Gemini sin respuesta(?: \([A-Z_]{1,40}\))?|tiempo agotado en Gemini|tiempo agotado al leer Firebase|La cuota compartida no está disponible|Firebase límite diario: HTTP \d{3})$/.test(motivo) ? motivo : "servicio de IA no disponible";
    var texto=motivo==="Se ha alcanzado el límite diario de consultas." ? motivo : "No puedo responder ahora: "+detalle+".";
    responder(texto,vozPermitida,false,"nunca",function(){return turno===secuenciaCharla;},motivo==="Se ha alcanzado el límite diario de consultas."?"✨ IA":"⚠️ IA",true);
    notificarEstadoRadio(desdeRadio,texto,"⚠️ IA");
  }
  function responderConsultaLocalVisible(texto, vozPermitida, nombre, desdeRadio) {
    var etiqueta="📊 Local";
    try {
      var local=resolverConsultaLocal(texto,analizar(texto),nombre);
      responder(local.texto,vozPermitida,local.parado,null,null,etiqueta);
      notificarEstadoRadio(desdeRadio,local.texto,etiqueta);
    } catch(err) {
      responder(err.message,vozPermitida,false,null,null,etiqueta);
      notificarEstadoRadio(desdeRadio,err.message,etiqueta);
    }
  }
  function responderCharla(texto, vozPermitida, desdeRadio, turno) {
    if(cfg.demo) {
      var demoRespuesta=mxDemo.responderLocal(texto,(cfg.moto()||{}).disc);
      responder(demoRespuesta,vozPermitida,false,"nunca",function(){return turno===secuenciaCharla;},"📊 Ejemplo local",true);
      notificarEstadoRadio(desdeRadio,demoRespuesta,"📊 Ejemplo local");
      return Promise.resolve();
    }
    var enPista=estadoEnPista(), motivo="no disponible", contextoAccion=window.mxContextoAccionGeminiP();
    estado("Consultando al Ingeniero...");
    notificarEstadoRadio(desdeRadio,"Consultando al Ingeniero.");
    return consultarIA(texto,{
      cuotaCompartida:true,
      contextoExtendido:true,
      antesDeConsultar:function(){
        if(turno!==secuenciaCharla)throw new Error("Consulta cancelada.");
        if(typeof mxJefa==="undefined")throw new Error("La cuota compartida no está disponible");
        return mxJefa.reservar();
      },
      enPista:enPista,
      sistema:"Eres "+JSON.stringify(window.mxNombreIngenieroGeminiP())+", especialista de competición RC. Habla en español con tono directo, cercano y natural, sin sermones ni paternalismo. "+(enPista?"El piloto está rodando: responde en una sola frase de máximo 15 palabras, sin saludos ni relleno, usando únicamente datos actuales reales de telemetría y tiempos incluidos en el contexto. Si faltan datos, dilo; no des consejos genéricos ni inventes mediciones.":"El piloto está parado en boxes: puedes dar una explicación más completa usando los datos disponibles y señalando incertidumbres.")+" No afirmes haber realizado acciones. Devuelve únicamente JSON con la propiedad respuesta."+(window.mxInstruccionesAccionesGeminiP||""),
      onFallback:function(razon){motivo=razon;}
    }).then(function(ia){
      if(turno!==secuenciaCharla)return;
      if(!ia || !ia.respuesta) {
        console.warn("Charla del Ingeniero no disponible:",motivo);
        responderInterferencias(vozPermitida,desdeRadio,turno,motivo);
        return;
      }
      return Promise.resolve(window.mxEjecutarAccionesGeminiP(String(ia.respuesta).trim(),texto,contextoAccion,function(){return turno===secuenciaCharla;})).then(function(respuesta){
        if(turno!==secuenciaCharla)return;
        if(enPista)respuesta=limitarPalabrasEnPista(respuesta,15);
        responder(respuesta,vozPermitida,false,"nunca",function(){return turno===secuenciaCharla;},"✨ IA",true);
        notificarEstadoRadio(desdeRadio,respuesta,"✨ IA");
      });
    }).catch(function(err){
      console.error("No se pudo responder a la charla del Ingeniero:",err);
      if(turno!==secuenciaCharla)return;
      responderInterferencias(vozPermitida,desdeRadio,turno,"servicio de IA no disponible");
    });
  }
  function procesar(texto, motoInicial, tabInicial, vozPermitida, desdeRadio) {
    var turnoCharla=++secuenciaCharla;
    if(resolverPreguntaCaida(texto,vozPermitida,!!desdeRadio))return Promise.resolve();
    if(comandoRapido(texto,vozPermitida,!!desdeRadio))return Promise.resolve();
    return responderCharla(texto,vozPermitida,!!desdeRadio,turnoCharla);
  }
  function procesarAccionLocal(texto, motoInicial, tabInicial, vozPermitida, desdeRadio) {
    var turnoCharla=++secuenciaCharla;
    if(cfg.guiaComandos && cfg.guiaComandos(texto))return;
    if(cfg.procesarNotaVoz) {
      try {
        var nota=cfg.procesarNotaVoz(texto,!!desdeRadio);
        if(nota) { responder(nota.texto,vozPermitida,false,nota.lectura?"siempre":"auto",nota.valido); return; }
      } catch(err) { responder(err.message,vozPermitida,false); return; }
    }
    var nombre=(cfg.trato&&cfg.trato())||cfg.nombre()||"piloto";
    if(/^(?:me recibes|prueba de radio|prueba radio|comprobar microfono|comprobar micro)\b/.test(normalizar(texto))) {
      responder("Te recibo alto y claro. Micrófono y audio operativos.",vozPermitida,false);
      return;
    }
    if(typeof modoRally!=="undefined" && modoRally &&
      /^(?:salida de pista|me he salido|me sali|vuelco|he volcado|volque)(?:\s|$)/.test(normalizar(texto))) {
      if(typeof radioComandoP!=="function"){responder("No está disponible el registro de incidentes.",vozPermitida,false);return;}
      return radioComandoP({tipo:"incidente",incidente:"caida"});
    }
    if(!esComandoOperativoDirecto(texto)) {
      var transcripcion=normalizar(texto).trim();
      if(transcripcion.length<3 || !/[a-z]{2,}/.test(transcripcion)) {
        responder("No he entendido la consulta. Repítela, por favor.",vozPermitida,false);
        notificarEstadoRadio(!!desdeRadio,"No he entendido la consulta. Repítela, por favor.");
        return;
      }
      if(!esConsultaMecanica(texto))
        return responderCharla(texto,vozPermitida,!!desdeRadio,turnoCharla);
      var analisis=analizar(texto);
      if(analisis.tipo==="rally") {
        responder(nombre+", "+analisis.texto,vozPermitida,false,null,null,"📊 Local");
        notificarEstadoRadio(!!desdeRadio,analisis.texto,"📊 Local");
        return;
      }
      responderConsultaLocalVisible(texto,vozPermitida,nombre,!!desdeRadio);
      return;
    }
    var a=analizar(texto), respuesta="", requiereParado=false;
    try {
      if(a.tipo==="reiniciar_bateria") {
        if(!reiniciarLipoP(true))throw new Error("No se pudo reiniciar la batería.");
        respuesta="Batería reiniciada a cero, "+nombre+", listo para salir con pack nuevo.";
      } else if(a.tipo==="salida_solo") {
        if(typeof window.mxSolicitarSalidaVozLiPoP!=="function")throw new Error("No está disponible la confirmación de batería para la salida.");
        window.mxSolicitarSalidaVozLiPoP();return;
      } else if(a.tipo==="confirmacion_lipo") {
        if(typeof window.mxConfirmarSalidaVozLiPoP!=="function")throw new Error("No está disponible la confirmación de batería para la salida.");
        window.mxConfirmarSalidaVozLiPoP(a.reiniciar);return;
      } else if(a.tipo==="mantenimiento") {
        if(!cfg.enGaraje() || !tabInicial || cfg.moto()!==motoInicial || (cfg.enPista && cfg.enPista()))throw new Error("Detén la tanda y abre el Garaje para registrar mantenimiento.");
        mxGar.revisarMantenimiento(a.componente,"");
        respuesta="Anotado "+nombre+", contador de mantenimiento reiniciado al cien por cien.";
      } else if(a.tipo==="campos" || a.tipo==="aplicar") {
        if(!cfg.enGaraje() || !tabInicial || cfg.moto()!==motoInicial)throw new Error("Abre el Garaje y selecciona la moto antes de dictar cambios.");
        if(a.tipo==="aplicar") {
          if(!ultima || ultima.moto!==cfg.moto())throw new Error("Primero consulta o previsualiza una recomendación para esta moto.");
          if(ultima.recomendacion.disc && ultima.recomendacion.disc!==fichaActual().disc)throw new Error("La disciplina ha cambiado; vuelve a consultar antes de aplicar.");
          if(ultima.recomendacion.actual && ultima.recomendacion.actual!==JSON.stringify(fichaActual()))throw new Error("La ficha ha cambiado; vuelve a consultar antes de aplicar.");
          if(!Object.keys(ultima.recomendacion.campos||{}).length)throw new Error("La última consulta no propone cambios numéricos que aplicar.");
          aplicarCampos(ultima.recomendacion.campos);
        } else {
          var disc=fichaActual().disc;
          if(disc!=="MX" && disc!=="SM")throw new Error("Selecciona MX Tierra o Supermoto Asfalto antes de aplicar cambios.");
          if(disc==="SM" && (a.campos.neumaticoDel || a.campos.neumaticoTras))throw new Error("Supermoto Asfalto: no se pueden aplicar neumáticos de tacos MX.");
          aplicarCampos(a.campos);
        }
        respuesta="Hecho "+nombre+", actualizado en tu hoja de setup. Revisa y guarda la moto."+(a.aviso||"");
      } else if(a.tipo==="rally") {
        respuesta=nombre+", "+a.texto;
      } else if(["diagnostico","pieza","recomendacion","perfil","aclarar"].indexOf(a.tipo)>=0) {
        var local=resolverConsultaLocal(texto,a,nombre);
        respuesta=local.texto;requiereParado=local.parado;
      }
      else {ultima=null;respuesta=nombre+", "+a.texto;}
    } catch(e){respuesta=e.message;}
    responder(respuesta,vozPermitida,requiereParado);
  }
  function cerrar() {
    secuenciaCharla++;
    secuencia++;
    esperandoRadio=false;
    var cierre=interrumpirEscucha();
    document.getElementById("ingenieroModal").style.display="none";
    var turno=secuencia;
    function reanudarRadio(){
      if(turno===secuencia && typeof window.mxRadioTallerCambio==="function")window.mxRadioTallerCambio(false);
    }
    if(cierre)cierre.then(reanudarRadio,function(e){console.warn("No se pudo detener el micrófono:",e);notificarEstadoRadio(true,"No se pudo liberar el micrófono de consulta; vuelve a abrir la aplicación.");});
    else reanudarRadio();
  }
  function interrumpirEscucha() {
    if(!reconocimiento)return liberandoReconocimiento;
    secuencia++;
    if(timerParcial){clearTimeout(timerParcial);timerParcial=null;}
    var rec=reconocimiento;
    reconocimiento=null;
    estado("Escucha interrumpida por un aviso de pista. Vuelve a tocar el micrófono cuando termine.");
    var resolver, rechazar, fin=false;
    liberandoReconocimiento=new Promise(function(resolve,reject){resolver=resolve;rechazar=reject;});
    var espera=liberandoReconocimiento, timer=setTimeout(function(){
      if(fin)return;fin=true;
      rechazar(new Error("El micrófono de consulta no se ha liberado."));
    },3000);
    rec.onend=function(){liberandoReconocimiento=null;if(fin)return;fin=true;clearTimeout(timer);resolver();};
    try {rec.abort();}catch(e){if(!fin){fin=true;clearTimeout(timer);rechazar(e);}}
    return espera;
  }
  function escuchar() {
    if(esperandoRadio){estado("Esperando a que se libere el micrófono de radio. También puedes escribir la consulta.");return;}
    var turno=secuencia;
    esperandoRadio=true;
    Promise.resolve().then(function(){
      return typeof window.mxRadioTallerCambio==="function" ? window.mxRadioTallerCambio(true) : null;
    }).then(function(){
      if(turno!==secuencia)return;
      esperandoRadio=false;
      iniciarEscucha();
    }).catch(function(err){
      if(turno!==secuencia)return;
      esperandoRadio=false;estado("No se pudo liberar el micrófono: "+err.message);
    });
  }
  function iniciarEscucha() {
    if(esperandoRadio){estado("Esperando a que se libere el micrófono de radio. También puedes escribir la consulta.");return;}
    if(liberandoReconocimiento){estado("Espera a que se libere el micrófono anterior.");reanudarRadioConsulta();return;}
    var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){estado("El navegador no admite reconocimiento de voz. Escribe tu consulta abajo.");reanudarRadioConsulta();return;}
    if(reconocimiento){estado("Ya estoy escuchando.");return;}
    if(_mxSpeechActive || Date.now()-_mxUltimaVozFin<900){estado("Espera a que termine el audio y vuelve a tocar el micrófono.");reanudarRadioConsulta();return;}
    mxCancelarIngeniero();
    var rec;
    try {rec=new SR();}catch(e){estado("No se pudo abrir el micrófono: "+e.message+". Escribe tu consulta.");reanudarRadioConsulta();return;}
    var turno=++secuencia, moto=cfg.moto(), enGaraje=cfg.enGaraje(), resultado="", parcial="", fallo="";
    reconocimiento=rec;rec.lang="es-ES";rec.interimResults=true;rec.continuous=false;rec.maxAlternatives=1;
    function terminarResultado() {
      if(turno!==secuencia || reconocimiento!==rec || !resultado)return;
      var texto=resultado, cierre=interrumpirEscucha();
      if(cierre)cierre.catch(function(err){console.warn("No se pudo liberar el micrófono de consulta:",err);});
      procesar(texto,moto,enGaraje);
    }
    rec.onresult=function(ev){
      if(turno!==secuencia || !ev.results || !ev.results[0] || !ev.results[0][0])return;
      var nuevo=String(ev.results[0][0].transcript||"").trim();
      if(ev.results[0].isFinal) {
        resultado=nuevo;
        if(timerParcial){clearTimeout(timerParcial);timerParcial=null;}
        if(resultado)terminarResultado();
      } else if(nuevo!==parcial) {
        parcial=nuevo;
        if(timerParcial){clearTimeout(timerParcial);timerParcial=null;}
        if(parcial)timerParcial=setTimeout(function(){
          timerParcial=null;
          if(turno!==secuencia || reconocimiento!==rec)return;
          try{rec.stop();}catch(e){estado("No se pudo cerrar la frase del micrófono: "+e.message);}
        },2200);
      }
    };
    rec.onerror=function(e){if(turno===secuencia)fallo="Micrófono: "+(e.error||"error")+". Comprueba permisos o escribe la consulta.";};
    rec.onend=function(){
      if(turno!==secuencia)return;
      reconocimiento=null;
      if(timerParcial){clearTimeout(timerParcial);timerParcial=null;}
      if(fallo){estado(fallo);reanudarRadioConsulta();}else if(resultado) procesar(resultado,moto,enGaraje);
      else {estado("No se entendió la consulta. Inténtalo de nuevo o escríbela.");reanudarRadioConsulta();}
    };
    try {
      rec.start();
      estado("Escuchando. El reconocimiento puede enviar voz al servicio de tu navegador.");
    } catch(e) {reconocimiento=null;estado("No se pudo iniciar el micrófono: "+e.message+". Escribe tu consulta.");reanudarRadioConsulta();}
  }
  function abrir(conMicro) {
    if(typeof mxJefa!=="undefined" && mxJefa.ocupandoMicro()) {
      document.getElementById("jefaEstadoP").textContent="Espera a que termine la consulta de la Jefa.";
      return;
    }
    var libre=typeof window.mxRadioTallerCambio==="function"?window.mxRadioTallerCambio(true):null, turno=++secuencia;
    esperandoRadio=!!libre;
    document.getElementById("ingenieroModal").style.display="flex";
    var titulo=document.getElementById("ingenieroTitulo");
    if(titulo)titulo.textContent="🎙️ Ingeniero MX";
    estado("Consulta neumáticos o reglajes. El reconocimiento de voz depende del navegador y puede usar un servicio externo.");
    desbloquearAudioCore();
    if(libre)Promise.resolve(libre).then(function(){
      if(turno!==secuencia)return;
      esperandoRadio=false;if(conMicro)escuchar();
    }).catch(function(e){if(turno===secuencia)estado(e.message+" También puedes escribir la consulta.");});
    else if(conMicro)escuchar();
  }
  function consultarTexto() {
    var el=document.getElementById("ingenieroTexto"), texto=el.value.trim();
    if(!texto){estado("Escribe una consulta o usa el micrófono.");return;}
    if(reconocimiento){estado("Espera a que termine el micrófono antes de enviar texto.");return;}
    procesar(texto,cfg.moto(),cfg.enGaraje());
  }
  return {init:function(opciones){
      cfg=opciones;
      document.addEventListener("visibilitychange",function(){if(document.visibilityState!=="visible" && reconocimiento)cerrar();});
      window.addEventListener("pagehide",function(){if(reconocimiento)cerrar();});
    },formulario:formulario,previsualizar:previsualizar,aplicarVisual:aplicarVisual,fichaActual:fichaActual,resumenSetup:resumenSetup,
    abrir:abrir,cerrar:cerrar,escuchar:escuchar,interrumpirEscucha:interrumpirEscucha,
    actualizarSensores:actualizarSensores,responderCaidaPendiente:function(texto,vozPermitida){return resolverPreguntaCaida(texto,vozPermitida,true);},
    preguntaCaidaPendiente:function(){return !!preguntaCaida;},
    escuchando:function(){return !!(reconocimiento || liberandoReconocimiento);},consultarTexto:consultarTexto,
    procesarAccion:function(texto,vozPermitida){return procesarAccionLocal(texto,cfg.moto(),cfg.enGaraje(),vozPermitida,true);},
    mostrarRespuesta:function(texto,etiqueta,hablar){responder(texto,hablar!==false,false,null,null,etiqueta);},
    resumenMantenimiento:function(){
      var moto=cfg.moto()||{}, datos=moto.mantenimiento, contexto=cfg.contextoPista?cfg.contextoPista():null;
      var texto=datos?"Uso registrado: "+(Number(datos.total)||0)+" vueltas.": "No hay datos de mantenimiento registrados.";
      if(datos)texto+=avisoDesgaste(Object.keys(limitesMantenimiento))||" Ningún componente tiene un 25 % o menos de vida orientativa.";
      texto+=contexto && contexto.bateriaLipoMinutos!=null?" LiPo: "+contexto.bateriaLipoMinutos+" minutos de uso estimado; no mide la carga.":" Sin datos de uso de LiPo.";
      return texto+" Inspecciona la moto y la batería antes de rodar.";
    },
    procesarRadio:function(texto,vozPermitida){return procesar(texto,cfg.moto(),cfg.enGaraje(),vozPermitida,true);},
    cancelarCharla:function(){secuenciaCharla++;},
    diagnosticarSetupPorSintoma:function(texto){
      if(!esConsultaMecanica(texto))throw new Error("No hay un síntoma mecánico para diagnosticar.");
      var t=normalizar(texto), ids=sintomas.filter(function(s){return s.re.test(t);}).slice(0,2).map(function(s){return s.id;});
      if(!ids.length)throw new Error("No he reconocido el síntoma; describe cuándo y dónde ocurre.");
      var resultado=diagnostico(ids,null,true), clima=_climaCache;
      return "Según el setup guardado. "+resultado.texto+(clima?" Clima disponible: "+clima.temperaturaC+" grados y "+clima.precipitacionMm+" milímetros de precipitación.":" Clima actual no disponible.");
    },
    analizar:analizar,esConsultaMecanica:esConsultaMecanica,recomendacion:recomendacion,catalogo:catalogo,humanizarTextoParaVoz:humanizarTextoParaVoz,especialidadActiva:especialidadActiva,
    elegirVoz:elegirVoz,consultarIA:consultarIA,briefingPostManga:briefingPostManga,recopilarContextoPista:recopilarContextoPista};
})();
