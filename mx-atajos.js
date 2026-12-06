var mxAtajosP = (function() {
  var acciones = [
    ["salida","🏁 Dar salida / Iniciar tanda"],
    ["boxes","⏹️ Parar manga / Entrar a boxes"],
    ["pausa","⏸️ Pausar / Reanudar crono"],
    ["caida","💥 Registrar caída"],
    ["marcha","🏍️ Reanudar / Ya estoy en marcha"],
    ["vuelta","➕ Sumar vuelta manual (+ Vuelta)"],
    ["anular","↩️ Anular última vuelta"],
    ["oficial","🏟️ Cambiar a Sala Pista (Oficial)"],
    ["amistosa","🤝 Cambiar a Carrera Amistosa"],
    ["solo_carrera","🏆 Cambiar a Modo Solo Carrera"],
    ["solo_libre","⏱️ Cambiar a Modo Solo Libre"],
    ["moto","🔄 Cambiar moto activa (siguiente en Garaje)"],
    ["resumen","📊 Decirme cómo voy (posición y tiempos)"],
    ["gaps","⚔️ Decirme diferencia con rivales (Gaps)"],
    ["regularidad","📈 Decirme mejor vuelta y regularidad"],
    ["desgaste","🔋 Decirme estado de batería LiPo y desgaste"],
    ["clima","🌤️ Decirme el clima actual del circuito"],
    ["setup","🔧 Leer resumen de mi setup actual"],
    ["lipo","⚡ Batería LiPo nueva (reiniciar contador)"],
    ["aplicar","✅ Aplicar último ajuste recomendado"],
    ["ms_mas","🎚️ Subir sensibilidad MS6X (+5%)"],
    ["ms_menos","🎚️ Bajar sensibilidad MS6X (-5%)"],
    ["bolsillo","🔒 Activar Modo Bolsillo"],
    ["silencio","🔇 Silenciar avisos automáticos (solo bajo consulta)"],
    ["avisos","🔊 Activar avisos automáticos normales"],
    ["repetir","🔁 Repetir último mensaje"]
  ];
  var captura = null;
  var categorias = [
    ["catalogoCarreraP",["salida","boxes","pausa","caida","marcha","vuelta","anular"]],
    ["catalogoModosP",["oficial","amistosa","solo_carrera","solo_libre","moto"]],
    ["catalogoTelemetriaP",["resumen","gaps","regularidad","desgaste","clima"]],
    ["catalogoMantenimientoP",["setup","lipo","aplicar","ms_mas","ms_menos"]],
    ["catalogoRadioP",["bolsillo","silencio","avisos","repetir"]]
  ];
  function normalizar(texto) {
    return String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")
      .replace(/[^a-z0-9ñ]+/g," ").replace(/\s+/g," ").trim();
  }
  function clave() { return "mxp_atajos_voz_" + encodeURIComponent(uid); }
  function leer() {
    var valor = JSON.parse(localStorage.getItem(clave()) || "[]");
    if (!Array.isArray(valor) || valor.some(function(a) {
      return !a || typeof a.frase !== "string" || !acciones.some(function(x){return x[0]===a.accion;});
    })) throw new Error("Los atajos guardados tienen un formato inválido.");
    return valor;
  }
  function estado(texto) { document.getElementById("estadoAtajosP").textContent=texto; }
  function nombres() {
    var lista=[nombreIngenieroP].concat(typeof cargarAliasIngenieroP==="function" ? cargarAliasIngenieroP() : []);
    var nombre=normalizar(nombreIngenieroP);
    return lista.map(normalizar).filter(function(n) {
      return n && !/^(director|pilotos|pique)(?:\s|$)/.test(n) && (!/^boxes(?:\s|$)/.test(n) || n==="boxes" && nombre==="boxes");
    }).sort(function(a,b){return b.length-a.length;});
  }
  function esNombre(texto) { return nombres().indexOf(normalizar(texto))>=0; }
  function identificar(texto) {
    var t=normalizar(texto), prefijo=nombres().find(function(n){return t.indexOf(n+" ")===0;});
    if (!prefijo) return null;
    var frase=t.slice(prefijo.length).trim(), atajos;
    try { atajos=leer(); }
    catch(err) { console.error("No se pudieron leer los atajos:",err); estado("No se pudieron leer los atajos: "+err.message); return null; }
    var atajo=atajos.find(function(a){return a.frase===frase;});
    return atajo ? {tipo:"atajo",accion:atajo.accion} : null;
  }
  function pintar() {
    var lista=document.getElementById("listaAtajosP"), guia=document.getElementById("guiaAtajosP"), atajos;
    lista.textContent=""; guia.textContent="";
    try { atajos=leer(); }
    catch(err) { console.error("No se pudieron leer los atajos:",err); estado("No se pudieron leer los atajos: "+err.message); return; }
    document.getElementById("sinAtajosGuiaP").hidden=atajos.length>0;
    atajos.forEach(function(a) {
      var etiqueta=acciones.find(function(x){return x[0]===a.accion;})[1], item=document.createElement("li"), texto=document.createElement("span");
      texto.textContent="«"+a.frase+"» → "+etiqueta+" ";
      var borrar=document.createElement("button"); borrar.type="button"; borrar.textContent="Eliminar";
      borrar.addEventListener("click",function() {
        try {
          localStorage.setItem(clave(),JSON.stringify(leer().filter(function(x){return x.frase!==a.frase;})));
          estado("Atajo eliminado."); pintar();
        } catch(err) { console.error("No se pudo eliminar el atajo:",err); estado("No se pudo eliminar el atajo: "+err.message); }
      });
      item.appendChild(texto); item.appendChild(borrar); lista.appendChild(item);
      var linea=document.createElement("li"); linea.textContent="«"+a.frase+"» · "+etiqueta; guia.appendChild(linea);
    });
  }
  function agregar() {
    var frase=normalizar(document.getElementById("fraseAtajoP").value), accion=document.getElementById("accionAtajoP").value;
    if (!frase || frase.length>80) { estado("Escribe una frase de hasta 80 caracteres."); return; }
    if (!acciones.some(function(a){return a[0]===accion;})) { estado("Selecciona una acción válida."); return; }
    try {
      var atajos=leer();
      if (atajos.some(function(a){return a.frase===frase;})) { estado("Esa frase ya tiene una acción; elimínala antes de cambiarla."); return; }
      atajos.push({frase:frase,accion:accion});
      localStorage.setItem(clave(),JSON.stringify(atajos));
      document.getElementById("fraseAtajoP").value=""; estado("Atajo guardado en este móvil."); pintar();
    } catch(err) { console.error("No se pudo guardar el atajo:",err); estado("No se pudo guardar el atajo: "+err.message); }
  }
  function detenerCaptura() {
    if (!captura) return;
    captura.cancelada=true;
    if (captura.rec) {
      try { captura.rec.abort(); } catch(err) { console.warn("No se pudo detener la captura:",err); captura.finalizar(); }
    } else captura.finalizar();
  }
  function capturar() {
    if (captura) return;
    if(typeof mxJefa!=="undefined" && mxJefa.ocupandoMicro()){estado("Espera a que termine la consulta de la Jefa.");return;}
    var SR=window.SpeechRecognition || window.webkitSpeechRecognition, boton=document.getElementById("capturarAtajoP");
    if (!SR) { estado("Este navegador no admite reconocimiento de voz."); return; }
    var sesion={rec:null,timer:null,cancelada:false,terminada:false};
    captura=sesion; boton.disabled=true; estado("Preparando el micrófono...");
    sesion.finalizar=function() {
      if(sesion.terminada)return;
      sesion.terminada=true; clearTimeout(sesion.timer);
      if(sesion.quitarCaptura)sesion.quitarCaptura();
      if(captura===sesion)captura=null;
      boton.disabled=false;
      if(typeof window.mxRadioTallerCambio==="function")window.mxRadioTallerCambio(false);
    };
    Promise.resolve().then(function() {
      return typeof window.mxRadioTallerCambio==="function" ? window.mxRadioTallerCambio(true) : undefined;
    }).then(function() {
      if(sesion.cancelada){sesion.finalizar();return;}
      if(_mxSpeechActive){estado("Espera a que termine el aviso de voz y vuelve a intentarlo.");sesion.finalizar();return;}
      var rec=new SR(); sesion.rec=rec;
      rec.lang="es-ES";rec.continuous=false;rec.interimResults=false;rec.maxAlternatives=1;
      rec.onresult=function(ev) {
        if(sesion.cancelada || sesion.terminada)return;
        var frase=ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript;
        if(!frase){estado("No se reconoció ninguna frase.");return;}
        document.getElementById("fraseAtajoP").value=String(frase).trim();
        estado("Frase capturada. Revísala antes de añadirla.");
      };
      rec.onerror=function(ev){if(!sesion.cancelada)estado("No se pudo capturar la frase: "+(ev.error||"error"));};
      rec.onend=sesion.finalizar;
      sesion.quitarCaptura=mxRegistrarCapturaVoz(rec,function(){
        sesion.cancelada=true;
        estado("Captura interrumpida por un aviso de voz. Vuelve a intentarlo.");
      });
      rec.start(); estado("Escuchando la frase...");
      if(!sesion.terminada)sesion.timer=setTimeout(function(){
        if(sesion.terminada)return;
        estado("Tiempo de escucha agotado.");
        try { rec.abort(); } catch(err) { console.error("No se pudo detener la captura:",err); sesion.finalizar(); }
      },8000);
    }).catch(function(err) {
      console.error("No se pudo capturar la frase:",err); estado("No se pudo capturar la frase: "+err.message); sesion.finalizar();
    });
  }
  function pausarSolo() {
    var s=_soloIndividual;
    if(!s || s.fase!=="en_curso") throw new Error("La pausa solo está disponible durante una sesión Solo.");
    actualizarLipoP();
    if(s.pausado) {
      s.pausado=false; s.reanudadoMono=performance.now();
      if(s.ultimoPaso)s.vueltaInvalidada=true;
      actualizarLipoP();
      return s.ultimoPaso ? "Cronómetro reanudado. La vuelta interrumpida se descarta en el siguiente paso por meta." :
        "Cronómetro reanudado; esperando el primer paso por meta.";
    }
    s.pausaInicio=performance.now(); s.pausado=true; actualizarLipoP();
    return "Cronómetro Solo pausado. No se registrarán pasos hasta reanudar.";
  }
  function anularSolo() {
    var s=_soloIndividual;
    if(!s || s.fase!=="en_curso") throw new Error("Solo se pueden anular vueltas durante una sesión individual.");
    if(s.anulacionPendiente) {
      if(!guardarResultadoIndividual(s) || !sincronizarHistorialIndividual(s))throw new Error("No se pudo guardar la anulación pendiente; vuelve a intentarlo.");
      s.anulacionPendiente=false;
      return "Anulación pendiente guardada.";
    }
    if(!s.tiempos.length) throw new Error("No hay una vuelta para anular.");
    s.vueltasFisicas=Math.max(Number(s.vueltasFisicas)||0,Number(s.vueltas)||0);
    s.tiempos.pop(); s.vueltas=Math.max(0,s.vueltas-1);
    if(s.incidentesRadio)delete s.incidentesRadio[String(s.vueltas)];
    var ultima=s.tiempos[s.tiempos.length-1];
    s.ultima=ultima ? Number(typeof ultima==="object"?ultima.ms:ultima)||0 : 0;
    var validas=s.tiempos.filter(function(v){return !(v && typeof v==="object" && (v.manual||v.invalidada));})
      .map(function(v){return Number(v && typeof v==="object"?v.ms:v);}).filter(function(v){return v>0;});
    s.mejor=validas.length?Math.min.apply(null,validas):0;
    actualizarLipoP();
    document.getElementById("tiemposIndividual").textContent=textoTiemposIndividual(s);
    var guardado=guardarResultadoIndividual(s), historial=sincronizarHistorialIndividual(s);
    if(!guardado || !historial) {
      s.anulacionPendiente=true;
      throw new Error("Vuelta anulada en memoria, pero no se pudo guardar todo el historial. Repite el atajo para reintentar el guardado.");
    }
    return "Última vuelta individual anulada.";
  }
  function ejecutar(accion) {
    try {
      var ctx=radioContextoP(), s=ctx.piloto, texto;
      switch(accion) {
        case "salida": return radioComandoP({tipo:"salida_solo"});
        case "boxes": return radioComandoP({tipo:"boxes",sinGemini:true});
        case "pausa": texto=pausarSolo(); break;
        case "caida": return radioComandoP({tipo:"incidente",incidente:"caida"});
        case "marcha":
          if(_soloIndividual && _soloIndividual.pausado) texto=pausarSolo();
          else if(_lipoBoxesP) { _lipoBoxesP=null; actualizarLipoP(); texto="De nuevo en marcha; contador de batería reanudado cuando haya un paso reciente."; }
          else texto="No hay una pausa de boxes activa.";
          break;
        case "vuelta": sumarVueltaManual(); return;
        case "anular": texto=anularSolo(); break;
        case "oficial":
          if(_soloIndividual || ingenieroEnPistaP()) throw new Error("Detén tu sesión antes de cambiar de sala.");
          if(usarSalaAmistosa()) {
            if(uid===amistosaCache.hostUid && amistosaCache.status==="ACTIVE")throw new Error("Como organizador debes cerrar la sala amistosa antes de salir.");
            salirSalaAmistosa(); texto="Solicitada la salida de la sala amistosa; comprueba el estado en Pista.";
          }
          else texto="Ya estás en la sala oficial.";
          if(_vistaPiloto!=="sala")verTab("sala"); break;
        case "amistosa":
          if(_soloIndividual || ingenieroEnPistaP())throw new Error("Detén tu sesión antes de cambiar de sala.");
          if(_vistaPiloto!=="sala")verTab("sala");
          if(usarSalaAmistosa())texto="Ya estás en una sala amistosa.";
          else {
            if(document.getElementById("contenidoAmistoso").style.display==="none")cambioMenuAmistoso();
            texto="Abierto el acceso a Carrera Amistosa. Elige una sala o introduce su código.";
          }
          break;
        case "solo_carrera": case "solo_libre":
          if(_soloIndividual || usarSalaAmistosa() || ingenieroEnPistaP())throw new Error("Detén tu sesión y sal de la sala amistosa antes de cambiar a Solo.");
          document.getElementById("selModoSolo").value=accion==="solo_carrera"?"CARRERA":"LIBRE";
          actualizarDescripcionModoSoloP(); if(_vistaPiloto!=="sala")verTab("sala");
          texto="Modo Solo "+(accion==="solo_carrera"?"Carrera":"Libre")+" seleccionado. Prepara la cámara para iniciar."; break;
        case "moto":
          if(_soloIndividual || ingenieroEnPistaP())throw new Error("Detén tu sesión antes de cambiar de moto.");
          if(mxGar._s.motos.length<2)throw new Error("No hay otra moto guardada.");
          mxGar.seleccionarMotoCarrusel((mxGar._s.idx+1)%mxGar._s.motos.length);
          texto="Moto activa: "+(mxGar._s.motos[mxGar._s.idx].modelo||"moto")+"."; break;
        case "resumen": case "gaps":
          if(!ctx.solo)return radioComandoP({tipo:accion});
          texto=accion==="gaps"?"En Solo no hay rivales para calcular diferencias.":
            "Sesión Solo, sin posición de carrera. "+s.vueltas+" vueltas; última "+(s.ultima?fmt(s.ultima):"sin dato")+", mejor "+(s.mejor?fmt(s.mejor):"sin dato")+".";
          break;
        case "regularidad":
          var vueltas=s && Array.isArray(s.tiempos)?mxRadio.vueltasConIncidentes(s.tiempos,s.incidentesRadio,ctx.solo):[];
          var validas=vueltas.filter(function(v){return v && typeof v==="object"?!v.manual&&!v.invalidada&&!v.incidente&&Number(v.ms)>0:Number(v)>0;});
          if(!validas.length)throw new Error("No hay vueltas válidas para calcular la regularidad.");
          var stats=mxEstadisticasTanda(validas);
          texto="Mejor vuelta "+fmt(stats.mejor)+"; regularidad "+stats.regularidad.toFixed(1)+" por ciento."; break;
        case "desgaste": actualizarLipoP(); texto=mxIngeniero.resumenMantenimiento(); break;
        case "clima":
          return consultarClimaCircuitoP().then(function(datos) {
            if(!datos.current || datos.current.temperature_2m==null || datos.current.wind_speed_10m==null)throw new Error("Datos actuales incompletos.");
            var actual=datos.current, humedad=actual.relative_humidity_2m==null?"":", humedad "+actual.relative_humidity_2m+" por ciento";
            radioResponderP("Circuito: "+actual.temperature_2m+" grados"+humedad+" y viento "+actual.wind_speed_10m+" kilómetros por hora.");
          }).catch(function(err){console.error("No se pudo consultar el clima:",err);radioResponderP("No se pudo consultar el clima: "+err.message);});
        case "setup":
          var ficha=mxIngeniero.fichaActual(), partes=[];
          MX_FICHA_GRUPOS.forEach(function(g){g.campos.forEach(function(c){if(ficha[c.key])partes.push(c.label+": "+ficha[c.key]);});});
          texto=partes.length?partes.join(". "):"No hay reglajes en la ficha."; break;
        case "lipo": return radioComandoP({tipo:"reiniciar_bateria"});
        case "aplicar": mxIngeniero.procesarAccion("aplicar último ajuste recomendado",vozP); return;
        case "ms_mas": case "ms_menos":
          if(_tabAct!=="garaje")throw new Error("Abre el Garaje para modificar la hoja de setup.");
          var ganancia=String(mxIngeniero.fichaActual().ganancia || "").match(/^\d+$/);
          if(!ganancia)throw new Error("Indica primero la sensibilidad MS6X en la ficha.");
          var nueva=Math.max(0,Math.min(100,Number(ganancia[0])+(accion==="ms_mas"?5:-5)));
          mxIngeniero.procesarAccion("pon ms6x a "+nueva,vozP); return;
        case "bolsillo": abrirBolsillo(); return;
        case "silencio": case "avisos":
          var encender=accion==="avisos";
          if(ingenieroOn!==encender)toggleIngenieroP();
          texto=encender?"Avisos automáticos del Ingeniero activados.":"Avisos automáticos del Ingeniero desactivados; las consultas y alertas de pista siguen disponibles."; break;
        case "repetir": repetirIngenieroP(); return;
        default: throw new Error("Acción de voz desconocida.");
      }
      if(texto)radioResponderP(texto,["resumen","gaps","regularidad","desgaste","setup"].indexOf(accion)>=0?undefined:1);
    } catch(err) {
      console.error("No se pudo ejecutar el atajo:",err);
      radioResponderP("No se pudo ejecutar el atajo: "+err.message,1);
    }
  }
  function iniciar() {
    var selector=document.getElementById("accionAtajoP");
    acciones.forEach(function(a){var op=document.createElement("option");op.value=a[0];op.textContent=a[1];selector.appendChild(op);});
    categorias.forEach(function(grupo) {
      var lista=document.getElementById(grupo[0]);
      grupo[1].forEach(function(id) {
        var etiqueta=acciones.find(function(a){return a[0]===id;})[1], separador=etiqueta.indexOf(" ");
        var item=document.createElement("li"), icono=document.createElement("span"), nombre=document.createElement("span");
        icono.className="comandos-icono"; icono.setAttribute("aria-hidden","true"); icono.textContent=etiqueta.slice(0,separador);
        nombre.textContent=etiqueta.slice(separador+1);
        item.appendChild(icono); item.appendChild(nombre); lista.appendChild(item);
      });
    });
    document.getElementById("agregarAtajoP").addEventListener("click",agregar);
    document.getElementById("capturarAtajoP").addEventListener("click",capturar);
    document.addEventListener("visibilitychange",function(){if(document.visibilityState!=="visible")detenerCaptura();});
    window.addEventListener("pagehide",detenerCaptura);
    pintar();
  }
  iniciar();
  return {identificar:identificar,esNombre:esNombre,ejecutar:ejecutar,detenerCaptura:detenerCaptura};
})();
