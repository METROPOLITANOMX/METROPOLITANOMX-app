var mxRadio = (function() {
  function normalizar(texto) {
    return String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[¡!¿?;:]/g, " ").replace(/\s+/g, " ").trim();
  }
  var ultimaTranscripcion = "", ultimaTranscripcionTs = 0;
  function aceptarTranscripcion(texto) {
    var valor=String(texto || "").trim();
    var clave=normalizar(valor).replace(/[.,]/g," ").replace(/\s+/g," ").trim();
    if (valor.length < 3 || !/[a-z]{2,}/.test(clave)) return false;
    var ahora=Date.now();
    if (clave === ultimaTranscripcion && ahora - ultimaTranscripcionTs < 4000) return false;
    ultimaTranscripcion=clave; ultimaTranscripcionTs=ahora;
    return true;
  }
  function identificarBateria(texto) {
    var t=normalizar(texto).replace(/[,.]/g," ").replace(/\s+/g," ").trim();
    var m=t.match(/^(?:monto|montar|cambio a|cambiar a)\s+(?:la\s+)?(?:bateria|lipo)\s+(?:numero\s+)?#?(\d+|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)(?:\s+por favor)?$/);
    if(!m)return null;
    var numeros={uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
    return {tipo:"cambiar_pack",id:String(numeros[m[1]]||Number(m[1]))};
  }
  function separar(texto, ingeniero, alias) {
    var t = normalizar(texto), nombre = normalizar(ingeniero), palabras = [
      { canal:"director", prefijo:"director" },
      { canal:"pilotos", prefijo:"pilotos" },
      { canal:"boxes", prefijo:"boxes" },
      { canal:"pique", prefijo:"pique" }
    ];
    if (nombre && !/^(director|pilotos|boxes|pique)(?:\s|$)/.test(nombre)) palabras.push({ canal:"ingeniero", prefijo:nombre });
    for (var i = 0; i < palabras.length; i++) {
      var p = palabras[i];
      var indice=p.canal==="ingeniero" ? (t.indexOf(p.prefijo)===0?0:-1) : 0;
      while(indice>=0) {
        if ((!indice || /[\s,]/.test(t.charAt(indice-1))) &&
            t.slice(indice,indice+p.prefijo.length)===p.prefijo &&
            /[\s,]/.test(t.charAt(indice+p.prefijo.length))) {
          var resto = t.slice(indice+p.prefijo.length).replace(/^[,\s]+/, "").trim();
          if (resto) return { canal:p.canal, texto:resto };
        }
        indice=p.canal==="ingeniero" ? t.indexOf(p.prefijo,indice+1) : -1;
      }
    }
    return null;
  }
  function analizar(texto, ingeniero, alias) {
    var comando = separar(texto, ingeniero, alias);
    if (!comando) return null;
    var t = comando.texto, m, activarIngeniero=comando.canal==="ingeniero" ||
      (comando.canal==="boxes" && normalizar(ingeniero)==="boxes");
    if (comando.canal === "director") {
      if (/\b(revisar vuelta|revisar toque|revisar incidencia|toque)\b/.test(t)) return { tipo:"revision", texto:t };
      if (/\b(pista libre|bandera verde|todo despejado|pista limpia)\b/.test(t)) return { tipo:"verde" };
      if (/\b(caida|accidente|peligro|bandera amarilla)\b/.test(t)) {
        m = t.match(/\ben\s+(.+)$/);
        return { tipo:"amarilla", zona:m ? m[1].slice(0, 80).trim() : "pista" };
      }
    } else if (comando.canal === "pilotos") return { tipo:"aviso", texto:t.slice(0, 160) };
    else if (comando.canal === "pique") return { tipo:"pique", texto:t.slice(0, 120) };
    else if (comando.canal === "boxes" && !/^(?:nota|anota|apunta|recuerda|lee|que anote|notas de hoy)(?:[\s,]|$)/.test(t) && /\b(entro|cambio de bateria)\b/.test(t)) return /\bcambio de bateria\b/.test(t) ? { tipo:"boxes", bateria:true } : { tipo:"boxes" };
    else if (comando.canal === "ingeniero" || comando.canal === "boxes") {
      if (activarIngeniero && /^(?:comandos(?: de (?:pista|setup))?|que te puedo decir|que comandos tienes|ayuda de voz)(?:\s+por favor)?[.,]?$/.test(t)) {
        return {tipo:"guia_comandos", categoria:/\bde pista\b/.test(t)?"pista":/\bde setup\b/.test(t)?"setup":"general"};
      }
      var pack=identificarBateria(t);
      if(pack)return pack;
      if (activarIngeniero && /\b(me recibes|prueba de radio|prueba radio|comprobar microfono|comprobar micro)\b/.test(t)) return {tipo:"prueba_radio"};
      var caidaNatural=activarIngeniero && t.match(/^(?:apuntale una caida a|se ha caido)\s+(.+)$/);
      if(caidaNatural)return {tipo:"reporte_caida",objetivo:caidaNatural[1].slice(0,80).trim()};
      if(activarIngeniero && /\b(?:a cuanto voy del primero|cuanto me saca el lider)\b/.test(t))return {tipo:"lider"};
      if(activarIngeniero && /\b(?:como voy de bateria|cuanto me queda de (?:lipo|bateria))\b/.test(t))return {tipo:"bateria"};
      if(activarIngeniero && /\b(?:cual es mi mejor vuelta|como voy de ritmo)\b/.test(t))return {tipo:"ritmo"};
      if (/^(?:lee(?:me)? mis notas|que anote|notas de hoy)(?:\s|$)/.test(t)) return {tipo:"leer_notas"};
      if (/^(?:nota|anota|apunta|recuerda)(?:[\s,]|$)/.test(t)) {
        var original=String(texto || ""), patron=/\b(?:nota|anota|apunta|recuerda)\b/gi, coincidencia, comentario="";
        while((coincidencia=patron.exec(original))) {
          if(normalizar(original.slice(coincidencia.index))===t) {
            comentario=original.slice(coincidencia.index+coincidencia[0].length).replace(/^[\s,:;.!?¡¿-]+/,"").trim();
            break;
          }
        }
        return comentario ? {tipo:"guardar_nota_voz",texto:comentario} : {tipo:"invalido",texto:"Indica el contenido de la nota."};
      }
      if (activarIngeniero && /^(?:salida|dar salida|da(?:r)? la salida|iniciar (?:la )?tanda|inicia (?:la )?tanda|empezar (?:la )?carrera|empieza (?:la )?carrera)(?:\s+por favor)?$/.test(t))
        return {tipo:"salida_solo"};
      if (activarIngeniero && /^(?:si(?: confirmo| por favor)?|no(?: gracias| confirmo)?)[.,]?$/.test(t)) return {tipo:"confirmacion_lipo",reiniciar:/^si\b/.test(t)};
      if ((activarIngeniero ? /^(?:cambio de bateria|bateria nueva|nueva bateria|reset bateria|reiniciar bateria|bateria cargada)(?:\s+por favor)?$/ : /\b(cambio de bateria|bateria nueva|nueva bateria|reset bateria|reiniciar bateria|bateria cargada)\b/).test(t)) return {tipo:"reiniciar_bateria"};
      if ((activarIngeniero ? /^(?:(?:puedes\s+(?:por favor\s+)?)?(?:stop|para|parar|finalizar|detener))(?:\s|$)/ : /\b(stop|para|parar|finalizar|detener)\b/).test(t) && !/\b(no pares|no parar|no para)\b/.test(t)) return { tipo:"finalizar_tanda" };
      var caidaAjena = activarIngeniero && t.match(/^caida\s+(?:de\s+)?(.+)$/);
      if (caidaAjena && caidaAjena[1]) return { tipo:"reporte_caida", objetivo:caidaAjena[1].slice(0, 80).trim() };
      if (typeof modoRally!=="undefined" && modoRally && /^(?:salida de pista|me he salido|me sali|vuelco|he volcado|volque)(?:\s|$)/.test(t)) return {tipo:"incidente",incidente:"caida"};
      if ((activarIngeniero ? /^(?:caida|me he caido|me cai|he tenido una caida|suelo|golpe)(?:\s|$)/ : /\b(caida|me he caido|suelo|golpe)\b/).test(t)) return { tipo:"incidente", incidente:"caida" };
      if ((activarIngeniero ? /^(?:tengo\s+)?(?:trafico|tapado|molestado|doblado)(?:\s|$)/ : /\b(trafico|tapado|molestado|doblado)\b/).test(t)) return { tipo:"incidente", incidente:"trafico" };
      if (/\b(bandera azul)\b/.test(t)) return { tipo:"azul" };
      if (/\b(modo ataque)\b/.test(t)) return { tipo:"ataque" };
      if (/\b(gestionar|conservar)\b/.test(t)) return { tipo:"gestionar" };
      m = t.match(/\bobjetivo\s+(\d{1,3})(?:[.,]|\s+punto\s+|\s+coma\s+)?(\d{1,3})?\b/);
      if (m) {
        var segundos = Number(m[1] + (m[2] ? "." + m[2] : ""));
        return segundos > 0 && segundos <= 300 ? { tipo:"objetivo", ms:Math.round(segundos * 1000) } : { tipo:"invalido", texto:"Indica un objetivo entre 0 y 300 segundos." };
      }
      if ((activarIngeniero ? /^(?:bateria|tiempo restante)$/ : /\b(bateria|tiempo restante)\b/).test(t)) return { tipo:"bateria" };
      if ((activarIngeniero ? /^(?:gaps|diferencias)$/ : /\b(gaps|diferencias)\b/).test(t)) return { tipo:"gaps" };
      if ((activarIngeniero ? /^(?:como voy|posicion|resumen)$/ : /\b(como voy|posicion|resumen)\b/).test(t)) return { tipo:"resumen" };
      if(typeof modoRally!=="undefined" && modoRally && /\b(?:subviraje|subvira|sobreviraje|sobrevira|salto|saltos|rebota|traccion|patina|no agarra|se va de delante|se va de atras|no gira)\b/.test(t))return {tipo:"consulta",texto:t};
      if(activarIngeniero && /\b(?:rebota de atras|se va de delante|nervios[ao] en recta|no gira en curva lenta|toca el suelo|hace tope|se cae en curvas cerradas)\b/.test(t))return {tipo:"sintoma",texto:t};
      if (/\b(patina|desliza|no agarra)\b/.test(t)) {
        if (/\b(como|que|ayuda|recomienda|recomiendas|reglaje|reglajes|ajuste|ajustar)\b/.test(t)) return { tipo:"consulta", texto:t };
        return { tipo:"nota", texto:"Falta de tracción trasera" };
      }
      if (activarIngeniero && /^(?:que|como|por que|cuando|donde|cual|cuanto|cuanta|debo|deberia|puedo|puedes|conviene|recomienda|recomiendas|recomiendame|explica|explicame|analiza|analizame)(?:\s|$)/.test(t))
        return {tipo:"consulta",texto:t};
      return activarIngeniero ? { tipo:"consulta", texto:t } : {tipo:"desconocido"};
    }
    return { tipo:"desconocido" };
  }
  function crearMicrofono(cfg) {
    var activo = false, pausadoVoz = false, pausadoTaller = false, rec = null, timer = null, timerParcial = null, watchdog = null, escuchandoActivo = false, sinEscuchaDesde = 0, disponibleDesde = 0, esperando = [], nombrePendiente = "", nombreHasta = 0, escuchaConfirmada = false, cierresRapidos = 0;
    function notificarEscucha() { if (cfg.estadoEscucha) cfg.estadoEscucha(activo, escuchandoActivo); }
    function estado(texto) { cfg.estado(texto, activo); notificarEscucha(); }
    function cancelarParcial() { if (timerParcial) { clearTimeout(timerParcial); timerParcial = null; } }
    function detenerReconocimiento() {
      cancelarParcial();
      nombrePendiente = ""; nombreHasta = 0;
      if (!rec || rec.invalidado) return;
      rec.invalidado = true;
      escuchandoActivo = false; sinEscuchaDesde = Date.now();
      try { rec.abort(); } catch (e) { rec.invalidado = false; console.warn("No se pudo detener el micrófono:", e); notificarEscucha(); return false; }
      notificarEscucha();
    }
    function cancelarTimer() { if (timer) { clearTimeout(timer); timer = null; } }
    function vozEnCurso() {
      return !!(window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending));
    }
    function reanudar(inmediato) {
      if (!activo || pausadoVoz || pausadoTaller || rec || timer || document.visibilityState !== "visible" || (cfg.reinicioPersistente && vozEnCurso())) return;
      var espera=Math.max(0,disponibleDesde-Date.now());
      if (inmediato && !espera) iniciar();
      else timer = setTimeout(function(){ timer = null; reanudar(true); }, Math.max(espera,inmediato ? 0 : cfg.reinicioPersistente ? 150 : 300));
    }
    function vigilar() {
      if (!activo || pausadoVoz || pausadoTaller || document.visibilityState !== "visible" || vozEnCurso()) return;
      if (rec && !escuchandoActivo && sinEscuchaDesde && Date.now() - sinEscuchaDesde >= 4000) {
        if(cfg.reinicioPersistente) {
          estado("El reconocimiento se interrumpió; reconectando micrófono.");
          detenerReconocimiento();
        } else apagar("El micrófono dejó de escuchar. Pulsa el botón para activarlo de nuevo.");
        return;
      }
      if (!rec) reanudar();
    }
    function iniciar() {
      if (!activo || pausadoVoz || pausadoTaller || rec || document.visibilityState !== "visible" || (cfg.reinicioPersistente && (vozEnCurso() || Date.now()<disponibleDesde))) return;
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition, actual;
      if (!SR) { apagar("El navegador no admite reconocimiento de voz."); return; }
      try { actual = new SR(); } catch (e) { apagar("No se pudo abrir el micrófono: " + e.message); return; }
      rec = actual; actual.lang = "es-ES"; escuchandoActivo = false; sinEscuchaDesde = Date.now();
      var inicio = Date.now();
      var cierreSilencioso = false;
      var huboResultado = false;
      actual.continuous = true;
      actual.interimResults = !!cfg.cierreRapido;
      actual.maxAlternatives = Number.isInteger(cfg.maxAlternatives) && cfg.maxAlternatives > 0 ? cfg.maxAlternatives : 1;
      actual.invalidado = false; actual.audioLiberado = false;
      actual.onstart = function() {
        if (rec === actual && !actual.invalidado) { escuchandoActivo = true; sinEscuchaDesde = 0; notificarEscucha(); }
        if (rec === actual && activo && !actual.invalidado && !escuchaConfirmada) {
          escuchaConfirmada = true;
          estado("Micrófono activo; esperando comandos.");
        }
      };
      actual.onaudiostart = function(){ actual.audioLiberado = false; if (rec === actual && !actual.invalidado) { escuchandoActivo = true; sinEscuchaDesde = 0; notificarEscucha(); } };
      actual.onaudioend = function() {
        actual.audioLiberado = true;
        if (rec === actual) { escuchandoActivo = false; sinEscuchaDesde = Date.now(); notificarEscucha(); }
        if (rec === actual && actual.invalidado)
          esperando.splice(0).forEach(function(resolver){ resolver(); });
      };
      var procesados = {}, parcialTexto = "", parcialIndice = -1;
      function procesarTexto(texto, indice, transcripciones) {
        if (!activo || rec !== actual || actual.invalidado || pausadoVoz || pausadoTaller || procesados[indice]) return;
        if (cfg.consultaDirecta) {
          procesados[indice] = true;
          Promise.resolve().then(function(){return cfg.consultaDirecta(texto, transcripciones || [texto]);}).catch(function(e){
            console.error("Error procesando radio:", e); estado("No se pudo procesar la consulta: " + e.message);
          });
          return;
        }
        if (cfg.cierreRapido && !aceptarTranscripcion(texto)) { procesados[indice] = true; return; }
        var combinado = nombrePendiente && Date.now() <= nombreHasta ? nombrePendiente + " " + texto : "";
        var comando = cfg.guia && (cfg.guia(texto) || (combinado && cfg.guia(combinado)));
        if (!comando) comando = cfg.atajo && (cfg.atajo(texto) || (combinado && cfg.atajo(combinado)));
        if (!comando && cfg.nombreAtajo && cfg.nombreAtajo(texto)) {
          nombrePendiente = texto; nombreHasta = Date.now() + 3000;
          procesados[indice] = true;
          return;
        }
        nombrePendiente = ""; nombreHasta = 0;
        if (!comando) comando = (combinado && analizar(combinado, cfg.nombre(), cfg.alias ? cfg.alias() : [])) ||
          analizar(texto, cfg.nombre(), cfg.alias ? cfg.alias() : []);
        if (!comando && typeof cfg.sinPrefijo === "function") comando = cfg.sinPrefijo(texto);
        if (!comando) return;
        procesados[indice] = true;
        function errorProcesando(e) { console.error("Error procesando radio:", e); estado("No se pudo procesar el comando: " + e.message); }
        if (!cfg.cierreRapido) {
          Promise.resolve().then(function(){return cfg.procesar(comando);}).catch(errorProcesando);
        } else {
          try {
            var resultado = cfg.procesar(comando);
            if (resultado && typeof resultado.then === "function") resultado.catch(errorProcesando);
          } catch(e) { errorProcesando(e); }
        }
      }
      actual.onresult = function(ev) {
        if (!activo || rec !== actual || actual.invalidado || pausadoVoz || pausadoTaller) return;
        huboResultado = true;
        if (parcialIndice >= 0 && (parcialIndice >= ev.results.length || !ev.results[parcialIndice] || !ev.results[parcialIndice][0])) {
          cancelarParcial(); parcialIndice = -1; parcialTexto = "";
        }
        for (var i = ev.resultIndex || 0; i < ev.results.length; i++) {
          var resultado = ev.results[i];
          if (!resultado || !resultado[0] || procesados[i]) continue;
          var texto = String(resultado[0].transcript || "").trim();
          if (resultado.isFinal) {
            if (parcialIndice === i) { cancelarParcial(); parcialIndice = -1; parcialTexto = ""; }
            if (texto) {
              var transcripciones = [];
              for (var alternativa = 0; alternativa < resultado.length; alternativa++) {
                var transcripcion = String(resultado[alternativa] && resultado[alternativa].transcript || "").trim();
                if (transcripcion && transcripciones.indexOf(transcripcion) < 0) transcripciones.push(transcripcion);
              }
              procesarTexto(texto, i, transcripciones);
            }
          } else if (cfg.cierreRapido && (parcialIndice !== i || parcialTexto !== texto)) {
            cancelarParcial(); parcialIndice = i; parcialTexto = texto;
            if (texto) timerParcial = setTimeout(function(){
              timerParcial = null;
              if (rec !== actual || actual.invalidado || !activo) return;
              try { actual.stop(); } catch (e) { console.warn("No se pudo cerrar la frase del micrófono:",e); estado("No se pudo cerrar la frase del micrófono: "+e.message); }
            }, 2200);
          }
        }
      };
      actual.onerror = function(ev) {
        if (rec !== actual || actual.invalidado) return;
        if (ev.error === "aborted" || ev.error === "no-speech") {
          cierreSilencioso = true; escuchandoActivo = false; sinEscuchaDesde = Date.now();
          return;
        }
        activo = false; actual.invalidado = true;
        if (watchdog) { clearInterval(watchdog); watchdog = null; }
        estado("Micrófono detenido: " + (ev.error || "error") + ". Comprueba permisos y conexión.");
      };
      actual.onend = function() {
        if (rec !== actual) return;
        cancelarParcial();
        rec = null; escuchandoActivo = false; sinEscuchaDesde = 0; notificarEscucha();
        esperando.splice(0).forEach(function(resolver){ resolver(); });
        if (activo) {
          if (cfg.reinicioPersistente && !actual.invalidado && (cierreSilencioso || !huboResultado)) {
            estado("Silencio o ruido detectado; reconectando micrófono.");
            reanudar(true);
            return;
          }
          if (!actual.invalidado && !(cfg.reinicioPersistente && cierreSilencioso) && Date.now() - inicio < 1500) cierresRapidos++;
          else cierresRapidos = 0;
          if (cierresRapidos >= 3) {
            activo = false; escuchaConfirmada = false;
            if (watchdog) { clearInterval(watchdog); watchdog = null; }
            estado("El reconocimiento se ha detenido repetidamente. Comprueba los permisos, la conexión y el navegador; vuelve a activar el micrófono.");
          } else reanudar();
        }
      };
      try { actual.start(); }
      catch (e) {
        rec = null; activo = false;
        if (watchdog) { clearInterval(watchdog); watchdog = null; }
        estado("No se pudo iniciar el micrófono: " + e.message);
      }
    }
    function apagar(mensaje) {
      activo = false; escuchaConfirmada = false; cancelarTimer(); detenerReconocimiento();
      if (watchdog) { clearInterval(watchdog); watchdog = null; }
      estado(mensaje || "Micrófono desactivado.");
    }
    function esperarLiberacion() {
      if (!rec || rec.audioLiberado) return null;
      return new Promise(function(resolve,reject){
        var fin = false, timeout = setTimeout(function(){
          if (fin) return; fin = true;
          var indice = esperando.indexOf(liberado); if (indice >= 0) esperando.splice(indice,1);
          var error = new Error("El micrófono de radio no se ha liberado. Ciérralo y vuelve a intentarlo.");
          estado(error.message);
          reject(error);
        },3000);
        function liberado(){ if (fin) return; fin=true; clearTimeout(timeout); resolve(); }
        esperando.push(liberado);
      });
    }
    document.addEventListener("visibilitychange", function(){
      if (!activo) return;
      if (document.visibilityState !== "visible") {
        if (!cfg.reinicioPersistente) apagar("Micrófono desactivado al salir de la aplicación.");
        else { cancelarTimer(); detenerReconocimiento(); }
      } else if (cfg.reinicioPersistente) {
        if (typeof activarWakeLock === "function") activarWakeLock();
        reanudar(true);
      }
    });
    window.addEventListener("pagehide", function(ev){
      if (!activo) return;
      if (cfg.reinicioPersistente && ev.persisted) { cancelarTimer(); detenerReconocimiento(); }
      else apagar("Micrófono desactivado.");
    });
    window.addEventListener("pageshow", function(ev){
      if (cfg.reinicioPersistente && ev.persisted && activo) {
        if (typeof activarWakeLock === "function") activarWakeLock();
        reanudar(true);
      }
    });
    return {
      alternar:function() {
        if (activo) apagar();
        else {
          activo = true; escuchaConfirmada = false; cierresRapidos = 0;
          if (cfg.reinicioPersistente && !watchdog) watchdog = setInterval(vigilar, 4000);
          if (pausadoVoz || pausadoTaller) estado("Micrófono preparado; esperando a que termine el audio.");
          else { estado("Activando micrófono; la voz puede enviarse al servicio del navegador."); iniciar(); }
        }
      },
      voz:function(pausa, inmediato) {
        var estabaPausado = pausadoVoz;
        pausadoVoz = !!pausa;
        if (pausadoVoz) { cancelarTimer(); detenerReconocimiento(); return inmediato ? null : esperarLiberacion(); }
        if (estabaPausado && cfg.reinicioPersistente) disponibleDesde = Date.now() + 900;
        reanudar(); return null;
      },
      taller:function(pausa) {
        pausadoTaller = !!pausa;
        if (pausadoTaller) {
          cancelarTimer(); detenerReconocimiento();
          return esperarLiberacion() || Promise.resolve();
        }
        reanudar(); return Promise.resolve();
      },
      escuchando:function(){ return !!rec; },
      apagar:apagar
    };
  }
  function sesion(sala, salaId) {
    sala = sala || {};
    if (salaId === "oficial" && sala.monitor && sala.monitor.id) return "monitor:" + sala.monitor.id;
    if (salaId !== "oficial") return "amistosa:" + salaId + ":" + String(sala.heatId || sala.tsInicio || "espera");
    return "salida:" + String(sala.tsInicio || "espera");
  }
  function crearFeed(url, cambio, error) {
    var fuente = null, actual = "", datos = {}, vistos = {}, observando = false;
    function visibilidad() {
      if (document.visibilityState === "visible") conectar(actual);
      else if (fuente) { fuente.close(); fuente = null; }
    }
    function conectar(id) {
      if (!observando) { document.addEventListener("visibilitychange", visibilidad); observando = true; }
      if (id === actual && fuente) return;
      if (fuente) fuente.close();
      fuente=null;
      if(id!==actual){actual = id; datos = {}; vistos = {}; cambio(datos, []);}
      if (!id || document.visibilityState !== "visible") return;
      try {
        var q = "?orderBy=" + encodeURIComponent('"sesion"') + "&equalTo=" + encodeURIComponent(JSON.stringify(id));
        var abierto = new EventSource(url + ".json" + q);
        fuente = abierto;
        function recibir(ev) {
          if (fuente !== abierto) return;
          try {
            var m = JSON.parse(ev.data);
            if (!m || typeof m.path !== "string") throw new Error("Respuesta de radio inválida");
            if (m.path === "/") {
              if (ev.type === "put") datos = m.data || {};
              else Object.assign(datos, m.data || {});
            } else {
              var clave = m.path.slice(1);
              if (clave.indexOf("/") !== -1) throw new Error("Actualización parcial de radio inesperada");
              if (m.data === null) delete datos[clave]; else datos[clave] = m.data;
            }
            var nuevos = [];
            Object.keys(datos).forEach(function(k) {
              if (!vistos[k] && datos[k]) { vistos[k] = true; nuevos.push(datos[k]); }
            });
            nuevos.sort(function(a,b){ return Number(a.ts) - Number(b.ts); });
            cambio(datos, nuevos);
          } catch (e) { error(e); }
        }
        abierto.addEventListener("put", recibir); abierto.addEventListener("patch", recibir);
        abierto.addEventListener("cancel", function(e) { if (fuente === abierto) error(new Error("Firebase rechazó la lectura de radio: " + e.data)); });
        abierto.onerror = function() { if (fuente === abierto) error(new Error("Conexión de radio interrumpida; comprueba la red y las reglas publicadas.")); };
      } catch (e) { error(e); }
    }
    return { conectar:conectar, cerrar:function(){
      if (fuente) fuente.close(); fuente = null; actual = "";
      if (observando) { document.removeEventListener("visibilitychange", visibilidad); observando = false; }
    } };
  }
  function enBoxes(eventos, id, paso, salaId) {
    return Object.keys(eventos || {}).some(function(k) {
      var e = eventos[k];
      return e && e.tipo === "boxes" && e.uid === id && (!salaId || e.sala === salaId) && Number(e.ts) >= (Number(paso) || 0);
    });
  }
  function vueltasConIncidentes(valores, marcas, individual) {
    return (Array.isArray(valores) ? valores : []).map(function(v,i) {
      var base=individual ? i : v && typeof v==="object" ? Number(v.ts)-Number(v.ms) : 0;
      var incidente=marcas && marcas[String(base)];
      if (!incidente) return v;
      return typeof v==="object" && v ? Object.assign({},v,{incidente:incidente}) : {ms:Number(v),incidente:incidente};
    });
  }
  return { normalizar:normalizar, aceptarTranscripcion:aceptarTranscripcion, analizar:analizar, identificarBateria:identificarBateria, crearMicrofono:crearMicrofono,
    sesion:sesion, crearFeed:crearFeed, enBoxes:enBoxes, vueltasConIncidentes:vueltasConIncidentes };
})();
