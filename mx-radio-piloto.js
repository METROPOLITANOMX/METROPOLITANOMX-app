var _radioDatosP = {}, _radioSesionP = "", _radioObjetivoP = null, _radioAtaqueP = null, _radioGestionP = null, _radioAvisoTimerP = null;
var _radioCaidasP = {}, _radioBanderasPropiasP = {};
var _salidaVozLipoPendienteP = false, _salidaVozLipoTimerP = null;
window.mxNombreIngenieroGeminiP = function() {
  return String(localStorage.getItem("mxp_nombre_ingeniero_"+uid) || localStorage.getItem("nombreIngeniero") || "").trim() || "Ingeniero de Pista";
};
window.mxInstruccionesAccionesGeminiP = " Solo cuando el piloto comunique un hecho propio o solicite expresamente una acción real, añade al final de respuesta las etiquetas correspondientes: [ACCION:PASO] si comunica que ha pasado por meta o pide registrar una vuelta; [ACCION:CAIDA] si comunica que se ha caído; [ACCION:LIPO] si comunica que cambia de batería LiPo; [ACCION:CLIMA] si solicita el parte meteorológico. No emitas etiquetas para preguntas hipotéticas, negaciones, consejos, datos del contexto o acciones de otras personas. No afirmes que la acción se ha realizado ni inventes el clima; la aplicación informará del resultado.";
window.mxContextoAccionGeminiP = function() {
  var ctx=radioContextoP(), piloto=ctx.piloto;
  return {id:ctx.id,solo:ctx.solo,paso:Number(piloto && (ctx.solo ? piloto.ultimoPaso : piloto.tsUltimoPaso))||0};
};
window.mxEjecutarAccionesGeminiP = function(respuesta, pregunta, contexto, vigente) {
  var original=String(respuesta||"").trim();
  var acciones=[], limpio=String(respuesta||"").replace(/\[ACCION:(PASO|CAIDA|LIPO|CLIMA)\]/g,function(_,accion){
    if(acciones.indexOf(accion)<0)acciones.push(accion);
    return "";
  }).replace(/\s+/g," ").trim();
  if(!acciones.length)return Promise.resolve(original);
  return acciones.reduce(function(cola,accion){
    return cola.then(function(){
      if(vigente && !vigente())return;
      if(accion==="PASO" || accion==="CAIDA") {
        var actual=window.mxContextoAccionGeminiP();
        if(!contexto || contexto.id!==actual.id || contexto.solo!==actual.solo || contexto.paso!==actual.paso)
          throw new Error("La sesión o la vuelta cambió durante la consulta; comprueba el estado en Pista.");
      }
      if(accion==="PASO") {
        sumarVueltaManual();
        return "Comprueba el estado del paso en Pista.";
      }
      if(accion==="CAIDA") {
        var ctx=radioContextoP();
        return Promise.resolve().then(function(){return radioMarcarIncidenteP(ctx,"caida");}).then(function(resultado){
          if(resultado && !resultado.cambiado)return "La caída ya estaba registrada.";
          var datos=resultado && resultado.resultado || {};
          _radioCaidasP[ctx.id]=ctx.solo ? Object.keys(ctx.piloto.incidentesRadio||{}).filter(function(k){return ctx.piloto.incidentesRadio[k]==="caida";}).length :
            Number(datos.caidas)||(_radioCaidasP[ctx.id]||0)+1;
          return "Caída anotada."+(datos.vidas!=null ? " Te quedan "+datos.vidas+" vidas." : "")+(datos.eliminado ? " Has quedado eliminado." : "");
        });
      }
      if(accion==="LIPO") {
        if(typeof esNitroP==="function" && esNitroP())return "El vehículo es Nitro; no se ha cambiado ninguna batería.";
        var frase=String(pregunta||"").trim();
        var nombres=[window.mxNombreIngenieroGeminiP(),nombreIngenieroP].concat(cargarAliasIngenieroP());
        nombres.some(function(nombre){
          if(!nombre)return false;
          var prefijo=new RegExp("^"+nombre.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?=$|[\\s,.:;!?])[\\s,.:;!?]*","i");
          if(!prefijo.test(frase))return false;
          frase=frase.replace(prefijo,"");return true;
        });
        var pack=mxRadio.identificarBateria(frase);
        if(!pack)return "Selecciona o confirma el pack de batería en Pista; no se ha reiniciado ningún contador.";
        if(!cambiarBateriaP(pack.id))throw new Error(document.getElementById("estadoLipoP").textContent || "No se pudo seleccionar la batería.");
        return document.getElementById("estadoLipoP").textContent;
      }
      return consultarClimaCircuitoP().then(function(datos){
        var actual=datos && datos.current;
        if(!actual || actual.temperature_2m==null || actual.wind_speed_10m==null)throw new Error("Datos meteorológicos actuales incompletos.");
        return "Clima del circuito: "+actual.temperature_2m+" grados"+
          (actual.relative_humidity_2m==null ? "" : ", humedad "+actual.relative_humidity_2m+" por ciento")+
          " y viento "+actual.wind_speed_10m+" kilómetros por hora.";
      });
    }).then(function(resultado){if(resultado)limpio+=(limpio?" ":"")+resultado;},function(err){
      console.error("No se pudo ejecutar la acción "+accion+":",err);
      limpio+=(limpio?" ":"")+"No se pudo ejecutar "+accion.toLowerCase()+": "+(err && err.message || "error desconocido")+".";
    });
  },Promise.resolve()).then(function(){return limpio;});
};
function identificarGuiaIngenieroP(texto) {
  var prefijado=mxRadio.analizar(texto,nombreIngenieroP);
  if(prefijado && prefijado.tipo==="guia_comandos")return prefijado;
  var t=String(texto||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[¡!¿?;:,.]/g," ").replace(/\s+/g," ").trim();
  return /^(?:comandos(?: de (?:pista|setup))?|que te puedo decir|que comandos tienes|ayuda de voz)(?:\s+por favor)?$/.test(t) ?
    mxRadio.analizar(nombreIngenieroP+" "+texto,nombreIngenieroP) : null;
}
var _radioFeedP = mxRadio.crearFeed(FB_ROOT + "/radio/" + encodeURIComponent(circId) + "/eventos", function(datos, nuevos) {
  _radioDatosP = datos;
  var estado=document.getElementById("estadoMicroRadioP");
  if(estado.textContent.indexOf("Radio sin sincronizar:")===0)estado.textContent="Radio sincronizada.";
  nuevos.forEach(radioRecibirP);
}, function(err) {
  console.error("Radio del piloto:", err);
  document.getElementById("estadoMicroRadioP").textContent = "Radio sin sincronizar: " + err.message;
});
var _radioMicroP = mxRadio.crearMicrofono({
  cierreRapido:true,
  reinicioPersistente:true,
  consultaDirecta:function(texto){
    return Promise.resolve(_radioMicroP.taller(true)).then(function(){
      return mxIngeniero.procesarRadio(texto,vozP);
    }).finally(function(){return _radioMicroP.taller(false);});
  },
  estado:function(texto, activo) {
    var b = document.getElementById("btnMicroRadioP");
    b.textContent = "🎤 Micrófono Boxes: " + (activo ? "ON" : "OFF");
    b.setAttribute("aria-pressed", String(activo));
    document.getElementById("estadoMicroRadioP").textContent = texto;
  }
});
window.mxRadioPausarVoz = function(pausa,inmediato){ return _radioMicroP.voz(pausa,inmediato); };
window.mxRadioTallerCambio = function(pausa){ return _radioMicroP.taller(pausa); };
window.mxRadioMicroActivo = function(){ return _radioMicroP.escuchando(); };
function propulsionNitroRadioP() {
  var moto=mxGar._s.motos[mxGar._s.idx]||{}, disc=String(moto.disc||"").toUpperCase();
  if(disc!=="TT_1_8" && disc!=="TT_1_10")return false;
  var selector=document.getElementById("setup_propulsion");
  return (selector && selector.value || moto.setup && moto.setup.ficha && moto.setup.ficha.propulsion)==="NITRO";
}
window.mxRadioActualizarPropulsion=function(){
  if(propulsionNitroRadioP())_radioMicroP.apagar("Nitro: escucha continua desactivada. Usa el micrófono manual en boxes.");
};
if (_mxSpeechActive) _radioMicroP.voz(true);
window.addEventListener("pagehide", function(){ _radioFeedP.cerrar(); });

function toggleMicroRadioP() {
  if(propulsionNitroRadioP()){
    _radioMicroP.apagar("Nitro: escucha continua desactivada. Usa el micrófono manual en boxes.");
    return;
  }
  mxIngeniero.cancelarCharla(); desbloquearAudioP(false); _radioMicroP.alternar();
}
function radioContextoP() {
  if (_soloIndividual) return { solo:true, id:_soloIndividual.sessionId, piloto:_soloIndividual, sala:{} };
  var amistosa = usarSalaAmistosa(), sala = amistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  var salaId = amistosa ? amistosaId : "oficial", monitor = !amistosa && sala.monitor;
  var pilotos = amistosa ? (amistosaCache.pilotos || {}) : (rootCache.pilotos || {});
  return { solo:false, sala:sala, salaId:salaId, id:mxRadio.sesion(sala,salaId), pilotos:pilotos,
    piloto:monitor ? (monitor.participantes || {})[uid] : pilotos[uid] };
}
function radioActualizarP(sala, amistosa) {
  if(typeof modoDemo!=="undefined" && modoDemo)return;
  var sesion=mxRadio.sesion(sala,amistosa ? amistosaId : "oficial");
  if(_radioSesionP!==sesion){
    _radioSesionP=sesion;
    if(_radioAvisoTimerP)clearTimeout(_radioAvisoTimerP);
    document.getElementById("avisoRadioP").style.display="none";
  }
  _radioFeedP.conectar(sesion);
}
function radioResponderP(texto, prioridad, textoVoz, trato, valido, esperarMicro) {
  if(typeof modoRally!=="undefined" && modoRally) {
    function adaptar(t){return mxTextoIncidenteRally(t).replace(/la moto/gi,"el coche");}
    texto=adaptar(texto); if(textoVoz)textoVoz=adaptar(textoVoz);
  }
  document.getElementById("estadoMicroRadioP").textContent = texto;
  if(typeof mostrarUltimaRespuestaIngenieroP==="function")mostrarUltimaRespuestaIngenieroP(texto);
  if (vozP && prioridad===1) hablarEnCola(textoVoz||texto,1,{trato:trato,inmediato:true,vozIngeniero:true,esperarMicro:!!esperarMicro});
  else if (vozP && vozConsultaIngenieroSegura()) hablarEnCola(textoVoz||texto,3,{inmediato:true,esperarMicro:!!esperarMicro,valido:function(){return vozConsultaIngenieroSegura() && (!valido || valido());},trato:trato});
}
function escucharComandosIngenieroP(categoria) {
  var guias = {
    general:"Puedes decir caída, paso, vuelta o batería sin nombrarme. Paso y vuelta registran un paso manual cuando la sesión lo permite. También puedes describir qué hace la moto para revisar el setup.",
    pista:"En pista puedes decir caída, paso, vuelta o batería sin nombrarme. Paso y vuelta registran un paso manual cuando la sesión lo permite.",
    setup:"Para revisar el setup dime, por ejemplo, rebota de atrás, se va de delante, hace tope o no gira en curva lenta. También puedes preguntar por neumáticos o reglajes."
  };
  var texto=guias[categoria] || guias.general;
  if(typeof modoRally!=="undefined" && modoRally) {
    var guiasRally={
      general:"Puedes decir salida de pista o vuelco, monto batería uno o dos, cómo voy de ritmo o de batería. También puedes contarme si el coche subvira, sobrevira, rebota en los saltos o pierde tracción.",
      pista:"Di salida de pista o vuelco para anotar el incidente, o pregunta por ritmo y batería.",
      setup:"Para revisar el coche dime si subvira, sobrevira, rebota en los saltos o pierde tracción. Comprueba los reglajes en boxes."
    };
    texto=guiasRally[categoria] || guiasRally.general;
  }
  desbloquearAudioP(false);
  radioResponderP(texto,3,undefined,"nunca");
  if (document.getElementById("ingenieroModal").style.display === "flex") document.getElementById("ingenieroRespuesta").textContent=texto;
  if (!vozP) document.getElementById("estadoMicroRadioP").textContent=texto+" Activa la voz para escucharla.";
  else if (!vozConsultaIngenieroSegura()) document.getElementById("estadoMicroRadioP").textContent=texto+" Voz omitida por seguridad en pista.";
  else if (!("speechSynthesis" in window)) document.getElementById("estadoMicroRadioP").textContent=texto+" La voz no está disponible en este navegador.";
}
function radioObjetivoTextoP(texto, lap) {
  if (!_radioObjetivoP || _radioObjetivoP.sesion !== radioContextoP().id || !(Number(lap) > 0)) return texto;
  var delta = Math.round(Number(lap) - _radioObjetivoP.ms);
  return texto + (delta === 0 ? ", objetivo exacto" : ", " + fmtVoz(Math.abs(delta)) + " " + (delta < 0 ? "por debajo" : "por encima") + " de objetivo");
}
function radioClasificacionP(ctx) {
  if (ctx.solo) return {lista:[], indice:-1};
  var garaje=ctx.solo?{}:(typeof usarSalaAmistosa==="function" && usarSalaAmistosa()?(amistosaCache.garaje||{}):(rootCache.garaje||{}));
  var todos=ordenarPilotos(ctx.pilotos,ctx.sala), propio=todos.find(function(p){return p.id===uid;});
  var categoria=mxCategoriaParticipante(propio || (mxGar._s.motos[mxGar._s.idx]||{}),garaje[uid]);
  var lista=todos.filter(function(p){return mxCategoriaParticipante(p,garaje[p.id])===categoria;}), indice = lista.findIndex(function(p){ return p.id === uid; });
  return {lista:lista,indice:indice};
}
function radioDiferenciaP(a,b) {
  if (!a || !b || Number(a.vueltas) !== Number(b.vueltas)) return null;
  var ta=Number(a.tsClasificacion || a.tsUltimoPaso), tb=Number(b.tsClasificacion || b.tsUltimoPaso);
  return ta && tb ? Math.abs(ta-tb) : null;
}
function radioResumenP(ctx, ambos) {
  var c=radioClasificacionP(ctx), i=c.indice, yo=c.lista[i];
  if (!yo) return "No tengo una clasificación disponible.";
  var delante=radioDiferenciaP(yo,c.lista[i-1]), detras=radioDiferenciaP(yo,c.lista[i+1]);
  var t="Vas en posición " + (i+1) + (yo.mejorMs ? ", mejor vuelta " + fmtVoz(yo.mejorMs) : ", sin mejor vuelta registrada");
  if (ambos) return t + ". En el último paso por meta, delante " + (delante!==null ? (fmtVoz(delante)||"cero segundos") : "sin dato") + ", detrás " + (detras!==null ? (fmtVoz(detras)||"cero segundos") : "sin dato") + ".";
  return t + (delante!==null ? ", en el último paso por meta estabas a " + (fmtVoz(delante)||"cero segundos") + " del piloto de delante." : ", diferencia con el de delante no disponible.");
}
function radioSuspenderConsejoP(id,paso) {
  var ctx=radioContextoP();
  if (!ctx.solo && ctx.id===id && mxRadio.enBoxes(_radioDatosP,uid,paso,ctx.salaId)) return true;
  if (_radioAtaqueP && _radioAtaqueP.sesion===id && _radioAtaqueP.restantes>0) { _radioAtaqueP.restantes--; return true; }
  if (_radioGestionP && _radioGestionP.sesion===id) {
    var c=radioClasificacionP(ctx), diferencia=radioDiferenciaP(c.lista[c.indice],c.lista[c.indice+1]);
    if (diferencia!==null && _radioGestionP.anterior!==null && diferencia<_radioGestionP.anterior)
      radioResponderP("En el último paso por meta tenías " + (fmtVoz(diferencia)||"cero segundos") + " de ventaja; el perseguidor recorta, mantén un ritmo seguro.");
    if (diferencia!==null) _radioGestionP.anterior=diferencia;
    return true;
  }
  return false;
}
function radioEnviarEventoP(c,ctx) {
  if(String(uid).length>80||ctx.id.length>120)throw new Error("El identificador del piloto o de la sesión es demasiado largo para la radio.");
  var p=ctx.piloto || {}, actual=tandaActualParaCompartir(), ev={tipo:c.tipo,texto:String(c.texto || "entro en boxes").slice(0,160),uid:String(uid),
    nombre:String(miNom).slice(0,40),dorsal:String(p.dorsal || "1").slice(0,20),ts:ahoraSrv(),sesion:ctx.id,
    sala:ctx.salaId,vuelta:actual&&actual.vueltaActiva?Math.min(100000,Math.max(0,Number(p.vueltas)||0)+1):0};
  return fetch(FB_ROOT+"/radio/"+encodeURIComponent(circId)+"/eventos.json",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(ev)
  }).then(function(r) {
    if(!r.ok)throw new Error("Firebase HTTP "+r.status+". Comprueba las reglas y el control de radio.");
    if(!c.bateria)radioResponderP(c.tipo==="revision"?"Incidencia anotada para revisión de Dirección.":c.tipo==="boxes"?"Marcado en boxes.":"Mensaje enviado.");
    if(c.tipo==="boxes" && typeof cerrarTandaIngeniero==="function") {
      var tanda=tandaActualParaCompartir();
      if(tanda)cerrarTandaIngeniero(tanda.id,tanda.vueltas,"boxes:"+ev.vuelta,undefined,c.sinGemini===true);
    }
  });
}
function consejoCaidasP(cantidad) {
  var n=Math.max(1,Number(cantidad)||1);
  if(typeof modoRally!=="undefined" && modoRally)return " Revisa el coche y los neumáticos cuando sea seguro.";
  return " Pérdida orientativa: "+(n*6)+" segundos, estimando 6 por caída; no se ha medido. Medio segundo de margen durante "+(n*12)+" vueltas equivale a ese tiempo."+
    (n>=2?" Dosifica el gas y revisa giroscopio y precarga en boxes.":"");
}
function confirmarIncidenteRadioP(ctx, incidente) {
  var mensaje="Anotado "+(incidente==="caida"?"caída":"tráfico")+" en esta vuelta.";
  if(typeof modoRally!=="undefined" && modoRally && modoDemo)mensaje="Incidente de ejemplo anotado en la última vuelta de la demostración.";
  if(incidente==="caida") {
    _radioCaidasP[ctx.id]=ctx.solo?Object.keys(ctx.piloto.incidentesRadio||{}).filter(function(k){return ctx.piloto.incidentesRadio[k]==="caida";}).length:(_radioCaidasP[ctx.id]||0)+1;
    if(typeof tonoEscuderiaP==="function")
      mensaje+=tonoEscuderiaP(" Revisa la moto cuando sea seguro."," Cuando sea seguro, revisa la moto: el box tiene herramientas, no una bola de cristal.");
    if(typeof consejoCaidasP==="function")mensaje+=consejoCaidasP(_radioCaidasP[ctx.id]);
  }
  radioResponderP(mensaje);
}
function pedirConfirmacionSalidaLipoVozP() {
  if(typeof esNitroP==="function" && esNitroP()){radioResponderP(iniciarSalidaIndividual(),1);return;}
  actualizarLipoP();
  if(_lipoP.ms<1000){radioResponderP(iniciarSalidaIndividual(),1);return;}
  _salidaVozLipoPendienteP=true;
  if(_salidaVozLipoTimerP)clearTimeout(_salidaVozLipoTimerP);
  _salidaVozLipoTimerP=setTimeout(function(){
    if(!_salidaVozLipoPendienteP)return;
    _salidaVozLipoPendienteP=false;_salidaVozLipoTimerP=null;
    radioResponderP("No recibí confirmación. No se ha iniciado la salida.",1);
  },30000);
  radioResponderP("La batería tiene "+formatearMinutosSegundos(_lipoP.ms).replace(/\.\d{3}$/,"")+" de uso. Di sí confirmo para ponerla a cero y salir, o no gracias para seguir con esta batería.",1);
}
function resolverConfirmacionSalidaLipoVozP(reiniciar) {
  if(!_salidaVozLipoPendienteP){radioResponderP("No hay una confirmación de batería pendiente.");return;}
  _salidaVozLipoPendienteP=false;
  if(_salidaVozLipoTimerP)clearTimeout(_salidaVozLipoTimerP);
  _salidaVozLipoTimerP=null;
  if(reiniciar&&!reiniciarLipoP(true)){radioResponderP("No pude reiniciar la batería; no se ha iniciado la salida.",1);return;}
  var inicio=iniciarSalidaIndividual();
  radioResponderP((reiniciar?"Batería reiniciada. ":"Entendido, seguimos con esta batería. ")+inicio,1);
}
window.mxSolicitarSalidaVozLiPoP=pedirConfirmacionSalidaLipoVozP;
window.mxConfirmarSalidaVozLiPoP=resolverConfirmacionSalidaLipoVozP;
function distanciaRadioP(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  var fila = Array.from({length:b.length + 1}, function(_, i){ return i; });
  for (var i = 1; i <= a.length; i++) {
    var previa = fila[0]; fila[0] = i;
    for (var j = 1; j <= b.length; j++) {
      var actual = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, previa + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      previa = actual;
    }
  }
  return fila[b.length];
}
function resolverObjetivoCaidaP(ctx, texto) {
  var objetivo = mxRadio.normalizar(texto).replace(/^#/, "").trim(), candidatos = [];
  var pilotos = ordenarPilotos(ctx.pilotos || {}, ctx.sala || {}).filter(function(p){ return p.activo && !p.eliminado; });
  pilotos.forEach(function(p) {
    var alias = [p.nombre, p.apodo, p.alias, p.sobrenombre, p.nombreCorto, p.dorsal, p.numero].filter(Boolean).map(function(v){ return mxRadio.normalizar(v).replace(/^#/, "").trim(); });
    var exacto = alias.some(function(a){ return a === objetivo || (a.length > 2 && objetivo.indexOf(a) >= 0); });
    if (!exacto) {
      var tokens = objetivo.split(/\s+/);
      exacto = alias.some(function(a){ return a.length > 1 && (Math.abs(objetivo.length-a.length)<=1 && distanciaRadioP(objetivo,a)<=1 ||
        tokens.some(function(t){return Math.abs(t.length-a.length)<=1 && distanciaRadioP(t,a)<=1;})); });
    }
    if (exacto) candidatos.push(p);
  });
  if (candidatos.length !== 1) {
    if (candidatos.length > 1) throw new Error("Hay varios pilotos que coinciden; di su nombre o dorsal completo.");
    throw new Error("No encuentro un piloto activo con ese nombre o dorsal.");
  }
  return candidatos[0];
}
function radioReportarCaidaP(ctx, objetivo) {
  if (ctx.solo || !ctx.sala || !ctx.pilotos) throw new Error("Este comando solo funciona en una manga compartida.");
  var afectado = resolverObjetivoCaidaP(ctx, objetivo), promesa, monitor = ctx.sala.monitor;
  if (ctx.salaId === "oficial" && monitor && monitor.estado === "ACTIVO") {
    if(ahoraSrv()<Number(monitor.inicio)||mxMonitor.limite(monitor)&&ahoraSrv()>=mxMonitor.limite(monitor))throw new Error("La manga todavía no ha comenzado o ya terminó.");
    promesa = mxMonitor.marcarCaida(FB, monitor.id, afectado.id, ahoraSrv());
  } else {
    if(ctx.sala.estado!=="EN_CURSO")throw new Error("No hay una manga compartida en curso.");
    var base = ctx.salaId === "oficial" ? FB : rutaSalaAmistosa();
    promesa = mxMonitor.marcarCaidaPiloto(base, afectado.id, ctx.sala.modoJuego || "NORMAL", ahoraSrv());
  }
  return promesa.then(function(res) {
    if (!res || !res.cambiado) {
      radioResponderP("La caída ya se registró hace unos segundos o el piloto ya no está activo.", 1);
      return;
    }
    var datos = res.resultado || {}, mensaje = "Caída anotada para " + afectado.nombre;
    if (datos.vidas !== null && datos.vidas !== undefined) mensaje += ", le quedan " + datos.vidas + " vidas";
    if (datos.eliminado) mensaje += ". " + afectado.nombre + " queda eliminado de la manga";
    radioResponderP(mensaje + "."+(typeof tonoEscuderiaP==="function"?tonoEscuderiaP(" Precaución y revisión en boxes."," Precaución, que en boxes tenemos herramientas listas."):""), 1);
  });
}
function radioBanderaPropiaP(clave) {
  if(!Object.prototype.hasOwnProperty.call(_radioBanderasPropiasP,clave))return false;
  delete _radioBanderasPropiasP[clave];
  return true;
}
function radioMarcarIncidenteP(ctx, incidente) {
  if(typeof modoRally!=="undefined" && modoRally && modoDemo) {
    var vuelta=mxDemo.ultimaTanda.vueltas.length-1, dato=mxDemo.ultimaTanda.vueltas[vuelta];
    if(vuelta<0)throw new Error("No hay una vuelta de ejemplo disponible.");
    if(dato && typeof dato==="object" && dato.incidente)throw new Error("El incidente de ejemplo ya está anotado.");
    mxDemo.ultimaTanda.vueltas[vuelta]={ms:Number(dato && typeof dato==="object"?dato.ms:dato),incidente:incidente};
    var lista=document.getElementById("vueltasDemoP"), ultima=lista && lista.lastElementChild;
    if(ultima)ultima.textContent+=" · "+(incidente==="caida"?"salida de pista / vuelco de ejemplo":"tráfico de ejemplo");
    return Promise.resolve(null);
  }
  if(incidente==="caida" && !Object.prototype.hasOwnProperty.call(_radioCaidasP,ctx.id))
    _radioCaidasP[ctx.id]=Object.values(ctx.piloto && ctx.piloto.incidentesRadio || {}).filter(function(v){return v==="caida";}).length;
  var promesa;
  if(ctx.solo){
    if(ctx.piloto.fase!=="en_curso"||ctx.piloto.pausado||!ctx.piloto.ultimoPaso||ctx.piloto.vueltaInvalidada||
      (ctx.piloto.maxLapMs&&performance.now()-ctx.piloto.ultimoPaso>ctx.piloto.maxLapMs))throw new Error("No hay una vuelta válida en curso.");
    var marcas=ctx.piloto.incidentesRadio||(ctx.piloto.incidentesRadio={}), clave=String(ctx.piloto.vueltas), anterior=marcas[clave];
    if(incidente==="caida" && typeof registrarCaidasMantenimientoP==="function")
      registrarCaidasMantenimientoP(ctx.id,Object.keys(marcas).filter(function(k){return marcas[k]==="caida";}).length);
    marcas[clave]=incidente;
    if(!guardarResultadoIndividual(ctx.piloto)){if(anterior)marcas[clave]=anterior;else delete marcas[clave];throw new Error("No se pudo guardar el incidente.");}
    if(incidente==="caida" && typeof registrarCaidasMantenimientoP==="function")
      registrarCaidasMantenimientoP(ctx.id,Object.keys(marcas).filter(function(k){return marcas[k]==="caida";}).length);
    promesa=Promise.resolve();
  }else{
    var p=ctx.piloto,m=ctx.sala.monitor, paso=Number(p&&p.tsUltimoPaso)||0, actual=tandaActualParaCompartir();
    if(!p||!actual||!actual.vueltaActiva)throw new Error("No hay una vuelta válida en curso.");
    if(ctx.salaId==="oficial"&&m&&m.estado==="ACTIVO"){
      paso=paso||(m.esperarPrimerPaso?0:Number(m.inicioCrono||m.inicio));
      if(!paso)throw new Error("Espera al primer paso por meta.");
      promesa=mxMonitor.marcarIncidente(FB,m.id,uid,paso,incidente);
    }else if(ctx.salaId!=="oficial"&&ctx.sala.estado==="EN_CURSO"){
      if(!paso)throw new Error("Espera al primer paso por meta.");
      promesa=mxMonitor.marcarIncidenteAmistoso(rutaSalaAmistosa(),uid,paso,incidente);
    }else throw new Error("No se puede asociar el incidente de forma segura a esta sesión.");
  }
  return promesa.then(function() {
    if (incidente !== "caida" || ctx.solo) return null;
    var modo = ctx.sala.modoJuego || "NORMAL", monitor = ctx.sala.monitor;
    if (ctx.salaId === "oficial" && monitor && monitor.estado === "ACTIVO")
      return typeof mxMonitor.marcarCaida === "function" ? mxMonitor.marcarCaida(FB, monitor.id, uid, ahoraSrv()) : null;
    return typeof mxMonitor.marcarCaidaPiloto === "function" ?
      mxMonitor.marcarCaidaPiloto(ctx.salaId === "oficial" ? FB : rutaSalaAmistosa(), uid, modo, ahoraSrv()) : null;
  });
}
function registrarCaidaManualP() {
  var ctx = radioContextoP();
  try {
    radioMarcarIncidenteP(ctx, "caida").then(function(resultado) {
      if (resultado && !resultado.cambiado) {
        radioResponderP("La caída ya se registró hace unos segundos.",1);
        return;
      }
      var datos=resultado&&resultado.resultado||{}, texto=typeof modoRally!=="undefined" && modoRally && modoDemo?"Salida de pista / vuelco de ejemplo anotado en la última vuelta":"Caída anotada";
      if(datos.vidas!==null&&datos.vidas!==undefined)texto+=", te quedan "+datos.vidas+" vidas";
      if(datos.eliminado)texto+=". Has quedado eliminado";
      var cantidad=ctx.solo?Object.keys(ctx.piloto.incidentesRadio||{}).filter(function(k){return ctx.piloto.incidentesRadio[k]==="caida";}).length:Number(datos.caidas)||(_radioCaidasP[ctx.id]||0)+1;
      _radioCaidasP[ctx.id]=cantidad;
      radioResponderP(texto+"."+ (typeof tonoEscuderiaP==="function"?tonoEscuderiaP(" Revisa la moto cuando sea seguro."," Cuando sea seguro, revisa la moto: el box tiene herramientas, no una bola de cristal."):"")+
        (typeof consejoCaidasP==="function"?consejoCaidasP(cantidad):""),1);
    }).catch(function(err){ radioResponderP("No se pudo anotar la caída: "+err.message,1); });
  } catch(err) { radioResponderP("No se pudo anotar la caída: "+err.message,1); }
}
function radioEnviarBanderaP(c,ctx, silenciarPropia) {
  var base=ctx.salaId==="oficial"?FB:rutaSalaAmistosa();
  var parche={bandera:c.tipo==="amarilla"?"AMARILLA":"VERDE",banderaTs:ahoraSrv(),
    zonaBandera:c.tipo==="amarilla"?c.zona:null,
    reportadoPor:c.tipo==="amarilla"?"#"+String(ctx.piloto.dorsal||"1")+" "+miNom:null};
  var clave=ctx.salaId+":"+parche.bandera+":"+parche.banderaTs;
  if(silenciarPropia){
    _radioBanderasPropiasP[clave]=true;
    setTimeout(function(){delete _radioBanderasPropiasP[clave];},15000);
  }
  return fetch(base+"/sala.json",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(parche)})
    .then(function(r){if(!r.ok)throw new Error("No se pudo cambiar la bandera: HTTP "+r.status);})
    .catch(function(err){if(silenciarPropia)delete _radioBanderasPropiasP[clave];throw err;});
}
function radioCaidaDirectorP(c,ctx) {
  var incidente=Promise.resolve().then(function(){return radioMarcarIncidenteP(ctx,"caida");})
    .then(function(resultado){
      if(resultado && !resultado.cambiado)throw new Error("La caída ya estaba registrada.");
      _radioCaidasP[ctx.id]=ctx.solo?Object.keys(ctx.piloto.incidentesRadio||{}).filter(function(k){return ctx.piloto.incidentesRadio[k]==="caida";}).length:
        Number(resultado&&resultado.resultado&&resultado.resultado.caidas)||(_radioCaidasP[ctx.id]||0)+1;
    });
  if(ctx.solo)return incidente.then(function(){radioResponderP("Anotado caída en esta vuelta, "+getTratoPiloto()+"."+(typeof consejoCaidasP==="function"?consejoCaidasP(_radioCaidasP[ctx.id]):""));});
  var bandera=Promise.resolve().then(function(){
    if(!ctx.piloto)throw new Error("No hay una sala compartida disponible.");
    if(!rootCache.radioControl||rootCache.radioControl.permitir!==true)throw new Error("La radio compartida está bloqueada o no está configurada por Dirección.");
    return radioEnviarBanderaP(c,ctx,true);
  });
  function resultado(promesa, operacion) {
    return promesa.then(function(){return null;},function(err){console.error(operacion+":",err);return err;});
  }
  return Promise.all([resultado(bandera,"Bandera amarilla"),resultado(incidente,"Registro de caída")]).then(function(errores){
    var trato=getTratoPiloto(), mensaje;
    if(!errores[0]&&!errores[1]) mensaje=trato+", bandera amarilla lanzada en "+c.zona+" y caída anotada en tu vuelta.";
    else if(!errores[0]) mensaje=trato+", bandera amarilla lanzada en "+c.zona+", pero no se pudo anotar la caída: "+errores[1].message;
    else if(!errores[1]) mensaje=trato+", caída anotada en tu vuelta, pero no se pudo lanzar la bandera amarilla: "+errores[0].message;
    else mensaje=trato+", no se pudo lanzar la bandera amarilla: "+errores[0].message+" Tampoco se pudo anotar la caída: "+errores[1].message;
    if(!errores[1] && typeof consejoCaidasP==="function")mensaje+=consejoCaidasP(_radioCaidasP[ctx.id]);
    radioResponderP(mensaje,1);
  });
}
function radioComandoP(c) {
  mxIngeniero.cancelarCharla();
  if(c.tipo==="atajo") return mxAtajosP.ejecutar(c.accion);
  if(c.tipo==="guia_comandos") { escucharComandosIngenieroP(c.categoria); return; }
  var ctx=radioContextoP();
  if(c.tipo==="guardar_nota_voz") { radioResponderP(guardarNotaVozP(c.texto),1); return; }
  if(c.tipo==="leer_notas") { radioResponderP(leerNotasVozP(),undefined,undefined,"siempre",lecturaNotasPermitidaP()?lecturaNotasPermitidaP:null); return; }
  if(c.tipo==="prueba_radio") { radioResponderP("Te recibo alto y claro. Micrófono y audio operativos.",1); return; }
  if(typeof esNitroP==="function" && esNitroP() && (c.tipo==="bateria" || c.tipo==="reiniciar_bateria" || c.tipo==="cambiar_pack" || (c.tipo==="boxes" && c.bateria))){
    radioResponderP("El vehículo es Nitro. Usa el botón de repostaje para registrar combustible.",1);return;
  }
  if(c.tipo==="salida_solo") { pedirConfirmacionSalidaLipoVozP(); return; }
  if(c.tipo==="reiniciar_bateria") { if(typeof confirmarReinicioLipoP==="function")confirmarReinicioLipoP();else reiniciarLipoP(); return; }
  if(c.tipo==="cambiar_pack") {
    if(typeof cambiarBateriaP!=="function"){radioResponderP("El parque de baterías no está disponible.",1);return;}
    cambiarBateriaP(c.id);radioResponderP(document.getElementById("estadoLipoP").textContent,1);return;
  }
  if(c.tipo==="confirmacion_lipo") { resolverConfirmacionSalidaLipoVozP(c.reiniciar); return; }
  if(c.tipo==="boxes" && c.bateria) {
    if(!(typeof confirmarReinicioLipoP==="function"?confirmarReinicioLipoP():reiniciarLipoP())) return;
    marcarBoxesLipoP(ctx);
    if(ctx.solo || !ctx.piloto) return;
    if(!rootCache.radioControl || rootCache.radioControl.permitir!==true) {
      document.getElementById("estadoMicroRadioP").textContent="Batería reiniciada; no se notificó a la sala porque la radio está bloqueada.";
      return;
    }
    return radioEnviarEventoP(c,ctx);
  }
  if(c.tipo==="boxes") {
    marcarBoxesLipoP(ctx);
    if(ctx.solo || !ctx.piloto) { radioResponderP(typeof esNitroP==="function" && esNitroP()?"Marcado en boxes.":"En boxes, contador de batería pausado."); return; }
    if(!rootCache.radioControl || rootCache.radioControl.permitir!==true) {
      radioResponderP(typeof esNitroP==="function" && esNitroP()?"Marcado en boxes; la radio de sala está bloqueada.":"Contador de batería pausado; no se notificó a la sala porque la radio está bloqueada.");
      return;
    }
  }
  if(c.tipo==="finalizar_tanda"){return finalizarTandaPiloto();}
  if(c.tipo==="lider"){
    var clas=radioClasificacionP(ctx), yo=clas.lista[clas.indice], primero=clas.lista[0];
    var gap=radioDiferenciaP(yo,primero);
    radioResponderP(!yo?"No tengo clasificación disponible.":clas.indice===0?"Vas primero.":gap===null?"No hay diferencia en segundos disponible; los pilotos no están en la misma vuelta o faltan pasos.":"En el último paso por meta estabas a "+(fmtVoz(gap)||"cero segundos")+" del líder.",undefined,undefined,"siempre");return;
  }
  if(c.tipo==="ritmo"){
    var tanda=tandaActualParaCompartir(), valores=tanda&&tanda.vueltas||[];
    var laps=valores.map(function(v){return v&&typeof v==="object"?(v.manual||v.invalidada?NaN:Number(v.ms)):Number(v);}).filter(function(v){return Number.isFinite(v)&&v>0;});
    if(!laps.length){radioResponderP("No hay vueltas válidas registradas.",undefined,undefined,"siempre");return;}
    var mejor=Math.min.apply(null,laps), disc=String((mxGar._s.motos[mxGar._s.idx]||{}).disc||"MX").toUpperCase(), umbral=disc==="SM"?500:1000;
    var optimas=laps.filter(function(v){return v-mejor<=umbral;}).length;
    radioResponderP("Tu mejor vuelta es "+fmtVoz(mejor)+". El "+Math.round(optimas*100/laps.length)+" por ciento de tus vueltas está en ritmo óptimo.",undefined,undefined,"siempre");return;
  }
  if(c.tipo==="sintoma"){
    var discSintoma=String((mxGar._s.motos[mxGar._s.idx]||{}).disc||"MX").toUpperCase();
    if(discSintoma!=="MX" && discSintoma!=="SM")return mxIngeniero.procesarRadio(c.texto,vozP);
    if(!mxIngeniero.esConsultaMecanica(c.texto))return mxIngeniero.procesarRadio(c.texto,vozP);
    try { radioResponderP(mxIngeniero.diagnosticarSetupPorSintoma(c.texto),undefined,undefined,"siempre"); }
    catch(err){radioResponderP(err.message,1);}
    return;
  }
  if(c.tipo==="resumen"||c.tipo==="gaps"){radioResponderP(radioResumenP(ctx,c.tipo==="gaps"),undefined,undefined,"siempre");return;}
  if(c.tipo==="azul"){radioResponderP("No puedo determinar la posición real de las motos. Bandera azul automática no disponible.");return;}
  if(c.tipo==="bateria"){
    var m=ctx.sala.monitor, inicio=m?mxMonitor.inicioCrono(m):Number(ctx.sala.inicioCrono||ctx.sala.tsInicio), duracion=Number(m?m.duracionMin:ctx.sala.duracionMin);
    actualizarLipoP();
    var bateria="Tiempo registrado de batería: "+(fmtVoz(_lipoP.ms)||"cero minutos y cero segundos")+"; "+_lipoP.vueltas+" vueltas. Hasta el aviso orientativo de 12 minutos quedan "+(fmtVoz(Math.max(0,720000-_lipoP.ms))||"cero segundos")+". No mide la carga."+(typeof tonoEscuderiaP==="function"?tonoEscuderiaP(" Box preparado para revisarla."," El cargador espera en boxes, sin adivinar la carga."):"");
    radioResponderP((inicio&&duracion?"Quedan "+Math.ceil(Math.max(0,inicio+duracion*60000-ahoraSrv())/60000)+" minutos de manga. ":"")+bateria,undefined,undefined,"siempre");return;
  }
  if(c.tipo==="objetivo"){_radioObjetivoP={sesion:ctx.id,ms:c.ms};radioResponderP("Objetivo fijado en "+formatearMinutosSegundos(c.ms)+".",3,"Objetivo fijado en "+fmtVoz(c.ms)+".");return;}
  if(c.tipo==="ataque"){_radioAtaqueP={sesion:ctx.id,restantes:2};_radioGestionP=null;radioResponderP("Modo ataque activado durante dos vueltas.");return;}
  if(c.tipo==="gestionar"){_radioGestionP={sesion:ctx.id,anterior:null};_radioAtaqueP=null;radioResponderP("Modo gestión activado; mantén un ritmo seguro.");return;}
  if(c.tipo==="invalido"){radioResponderP(c.texto);return;}
  if(c.tipo==="consulta"){
    var accionIngeniero=mxIngeniero.analizar(c.texto).tipo;
    window.mxRespuestaDirectaRadioP=["campos","aplicar","mantenimiento","reiniciar_bateria"].indexOf(accionIngeniero)<0;
    try { mxIngeniero.procesarRadio(c.texto,vozP); }
    finally { window.mxRespuestaDirectaRadioP=false; }
    document.getElementById("estadoMicroRadioP").textContent=document.getElementById("ingenieroRespuesta").textContent;
    return;
  }
  if(c.tipo==="nota"){
    try { localStorage.setItem("mxp_nota_radio_"+uid,c.texto); document.getElementById("notaRadioP").textContent="Nota de boxes: "+c.texto; radioResponderP("Anotada falta de agarre para boxes."); }
    catch(e){throw new Error("No se pudo guardar la nota de boxes: "+e.message);}
    return;
  }
  if(c.tipo==="amarilla")return radioCaidaDirectorP(c,ctx);
  if(c.tipo==="incidente"){
    return radioMarcarIncidenteP(ctx,c.incidente).then(function(resultado){
      if(c.incidente==="caida"&&resultado&&resultado.resultado){
        if(!resultado.cambiado){radioResponderP("La caída ya se registró hace unos segundos.",1);return;}
        _radioCaidasP[ctx.id]=(_radioCaidasP[ctx.id]||0)+1;
        var caida=resultado.resultado, aviso="Caída anotada";
        if(caida.vidas!==null&&caida.vidas!==undefined)aviso+=", te quedan "+caida.vidas+" vidas";
        if(caida.eliminado)aviso+=". Has quedado eliminado";
        radioResponderP(aviso+"."+(typeof tonoEscuderiaP==="function"?tonoEscuderiaP(" Revisa la moto cuando sea seguro."," Cuando sea seguro, revisa la moto: el box tiene herramientas, no una bola de cristal."):"")+
          (typeof consejoCaidasP==="function"?consejoCaidasP(caida.caidas||_radioCaidasP[ctx.id]):""),1);
      }else confirmarIncidenteRadioP(ctx,c.incidente);
    });
  }
  if(c.tipo==="reporte_caida") {
    try { return radioReportarCaidaP(ctx,c.objetivo); }
    catch (err) { radioResponderP(err.message,1); return; }
  }
  if(c.tipo==="desconocido"){radioResponderP("No he entendido el comando. Repítelo, por favor.",3,undefined,"nunca",undefined,true);return;}
  if(ctx.solo||!ctx.piloto){radioResponderP("No hay una sala compartida disponible.");return;}
  if(!rootCache.radioControl||rootCache.radioControl.permitir!==true){radioResponderP("La radio compartida está bloqueada o no está configurada por Dirección.");return;}
  if(c.tipo==="pique"&&ctx.salaId==="oficial"){radioResponderP("El pique solo está disponible en salas amistosas.");return;}
  return c.tipo==="amarilla"||c.tipo==="verde"?radioEnviarBanderaP(c,ctx):radioEnviarEventoP(c,ctx);
}
function radioRecibirP(ev) {
  var ctx=radioContextoP(), edad=ahoraSrv()-Number(ev.ts);
  if(ctx.solo||ev.sala!==ctx.salaId||ev.sesion!==ctx.id||edad < -5000||edad>=15000)return;
  if(ev.tipo==="boxes"&&ev.uid===uid&&mxRadio.enBoxes(_radioDatosP,uid,ctx.piloto&&ctx.piloto.tsUltimoPaso,ctx.salaId)){mxCancelarIngeniero();}
  else if(ev.tipo==="aviso"){
    var banner=document.getElementById("avisoRadioP");
    banner.textContent="📢 AVISO DE PISTA: "+ev.texto;banner.style.display="block";
    if(_radioAvisoTimerP)clearTimeout(_radioAvisoTimerP);
    _radioAvisoTimerP=setTimeout(function(){banner.style.display="none";},Math.max(0,15000-edad));
    if(vozP)hablarEnCola("Algunos equipos comentan que "+ev.texto+", precaución.",1);
  }else if(ev.tipo==="pique"&&ev.uid!==uid&&ctx.salaId!=="oficial"){
    radioResponderP("Mensaje de radio de "+ev.nombre+": "+ev.texto);
  }
}
radioActualizarP(usarSalaAmistosa()?amistosaCache.sala:rootCache.sala,usarSalaAmistosa());
try {
  var notaRadioGuardadaP=localStorage.getItem("mxp_nota_radio_"+uid);
  if(notaRadioGuardadaP)document.getElementById("notaRadioP").textContent="Nota de boxes: "+notaRadioGuardadaP;
} catch(e) { console.error("No se pudo leer la nota de boxes:",e); document.getElementById("notaRadioP").textContent="No se pudo leer la nota de boxes."; }
