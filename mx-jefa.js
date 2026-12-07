var mxJefa = (function() {
  var limite=null, usadas=null, fecha="", fuentes=[], reloj=null, ocupada=false, escucha=null, version=0;
  var sistema="Eres la Jefa de Equipo, cercana y natural. Conversa en español sobre cualquier tema, como una persona. Usa los datos disponibles del piloto y la pista cuando sean pertinentes; si faltan, usa conocimiento general sin inventar mediciones ni mencionar errores de telemetría. No afirmes haber realizado acciones. Sé clara y breve. Devuelve únicamente JSON con la propiedad respuesta.";
  function dia() {
    var d=new Date();
    return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  }
  function texto(id, valor) { document.getElementById(id).textContent=valor; }
  function pintar() {
    if(modoDemo){texto("jefaCuotaP","Modo Demo: respuestas locales de ejemplo, sin Gemini.");return;}
    texto("jefaCuotaP",limite===null || usadas===null ? "📋 Comprobando disponibilidad..." :
      "📋 Disponibles hoy: "+Math.max(0,limite-usadas)+"/"+limite);
  }
  function cerrarFuentes() { fuentes.forEach(function(f){f.close();}); fuentes=[]; }
  function conectar() {
    if(modoDemo){pintar();return;}
    var hoy=dia(); if(fecha===hoy && fuentes.length)return;
    cerrarFuentes(); fecha=hoy; limite=null; usadas=null; pintar();
    function observar(url, asignar, invalidar) {
      var fuente=new EventSource(url+".json"); fuentes.push(fuente);
      fuente.addEventListener("put",function(ev){
        try {
          var mensaje=JSON.parse(ev.data);
          if(mensaje.path!=="/")throw new Error("Actualización inesperada.");
          asignar(mensaje.data); pintar();
        } catch(err){invalidar();console.error("Cuota de la Jefa:",err);texto("jefaCuotaP","No se pudo leer la cuota compartida.");}
      });
      fuente.addEventListener("cancel",function(){cerrarFuentes();limite=null;usadas=null;texto("jefaCuotaP","Firebase rechazó la lectura de la cuota.");});
      fuente.onerror=function(){
        invalidar();
        if(fuente.readyState===2){cerrarFuentes();limite=null;usadas=null;}
        texto("jefaCuotaP","Cuota sin conexión; comprueba Firebase.");
      };
    }
    try {
      observar(FB_ROOT+"/configuracionGlobal/jefaLimiteDiario",function(v){
        if(v===null)v=15;
        if(!Number.isInteger(v) || v<0 || v>500)throw new Error("Límite inválido.");
        limite=v;
      },function(){limite=null;});
      observar(FB_ROOT+"/jefaCuotaDiaria/"+hoy,function(v){
        if(v===null)v=0;
        if(!Number.isInteger(v) || v<0)throw new Error("Contador inválido.");
        usadas=v;
      },function(){usadas=null;});
    } catch(err){cerrarFuentes();console.error("No se pudo conectar la cuota:",err);texto("jefaCuotaP","No se pudo conectar la cuota compartida.");}
  }
  function reservar() {
    if(modoDemo)return Promise.reject(new Error("La Jefa no está disponible en Modo Demo."));
    conectar();
    var ruta=FB_ROOT+"/jefaCuotaDiaria/"+dia()+".json";
    var controlador=typeof AbortController==="function"?new AbortController():null;
    var timer=controlador ? setTimeout(function(){controlador.abort();},10000) : null;
    return fetch(FB_ROOT+"/configuracionGlobal/jefaLimiteDiario.json?t="+Date.now(),
      {cache:"no-store",signal:controlador ? controlador.signal : undefined}).then(function(res){
      if(!res.ok)throw new Error("Firebase límite diario: HTTP "+res.status);
      return res.json();
    }).then(function(valor){
      var limiteActual=valor===null?15:valor;
      if(!Number.isInteger(limiteActual) || limiteActual<0 || limiteActual>500)throw new Error("El límite diario no es válido.");
      return mxTransaccionFirebase(ruta,function(actual){
        if(actual===null)actual=0;
        if(!Number.isInteger(actual) || actual<0)throw new Error("El contador de cuota no es válido.");
        if(actual>=limiteActual)return;
        return actual+1;
      },0,controlador && controlador.signal);
    }).then(function(escrito){if(!escrito)throw new Error("Se ha alcanzado el límite diario de consultas.");})
      .catch(function(err){if(err.name==="AbortError")throw new Error("Tiempo agotado al reservar la cuota; comprueba el contador antes de reintentar.");throw err;})
      .finally(function(){if(timer)clearTimeout(timer);});
  }
  function contexto() {
    var datos=contextoEquipoIngenieroP();
    datos.moto.setup=mxIngeniero.fichaActual(true);
    return datos;
  }
  function liberar(sesion) {
    if(!sesion || sesion.liberada)return;
    sesion.liberada=true;
    if(sesion.timer)clearTimeout(sesion.timer);
    if(sesion.quitar)sesion.quitar();
    if(escucha===sesion)escucha=null;
    if(sesion.pausada && typeof window.mxRadioTallerCambio==="function")
      window.mxRadioTallerCambio(false).catch(function(err){console.error("No se pudo reanudar la radio:",err);texto("jefaEstadoP","No se pudo reanudar el micrófono: "+err.message);});
  }
  function solicitar(pregunta, datos, respaldo, sesion, destino, estado, imagen) {
    var turno=++version, motivo="no disponible", hablando=false, contextoAccion=window.mxContextoAccionGeminiP();
    estado=estado || "jefaEstadoP";
    ocupada=true;
    texto(estado,"Consultando análisis inteligente...");
    var consulta=modoDemo ? Promise.resolve({respuesta:mxDemo.responderLocal(pregunta,datos.moto && datos.moto.disc)}) :
      mxIngeniero.consultarIA(pregunta,{cuotaCompartida:true,contexto:datos,sistema:sistema+" "+mxIngeniero.especialidadActiva()+(window.mxInstruccionesAccionesGeminiP||""),imagen:imagen,
      antesDeConsultar:function(){
        if(turno!==version || sesion && sesion.liberada)throw new Error("Consulta cancelada.");
        return reservar();
      },onFallback:function(m){motivo=m;}});
    return consulta.then(function(ia){
      if(turno!==version)return;
      if(!ia || !ia.respuesta)throw new Error(motivo);
      return Promise.resolve(window.mxEjecutarAccionesGeminiP(String(ia.respuesta).trim(),pregunta,contextoAccion,function(){return turno===version && !(sesion && sesion.liberada);})).then(function(respuesta){
        if(turno!==version)return;
        texto(destino,respuesta);
        texto(estado,modoDemo?"Respuesta local de ejemplo.":"Respuesta recibida.");
        if(vozP && "speechSynthesis" in window) {
          hablando=true;
          var encolada=hablarEnCola(respuesta,3,{inmediato:true,esperarMicro:true,trato:"nunca",repetible:true,
            valido:function(){return turno===version && vozP;},
            onerror:function(err){texto(estado,mxMensajeErrorVoz(err));},
            onfinish:function(){hablando=false;ocupada=false;liberar(sesion);}});
          if(!encolada){hablando=false;texto(estado,"No se pudo iniciar la locución.");liberar(sesion);}
        } else {
          texto(estado,"Respuesta escrita; voz desactivada o no disponible en este momento.");
          liberar(sesion);
        }
      });
    }).catch(function(err){
      console.warn("Consulta de la Jefa no disponible:",err.message);
      if(turno===version) {
        var aviso=err.message==="Se ha alcanzado el límite diario de consultas." ? err.message : "No se pudo consultar a la Jefa: "+err.message;
        texto(estado,aviso);
        if(err.message==="Se ha alcanzado el límite diario de consultas." && vozP)
          hablarEnCola(aviso,3,{inmediato:true,esperarMicro:true,trato:"nunca"});
      }
      liberar(sesion);
    }).finally(function(){if(!hablando)ocupada=false;});
  }
  function consultarTexto() {
    if(ocupada || escucha){texto("jefaEstadoP","Espera a que termine la consulta actual.");return;}
    var pregunta=document.getElementById("jefaPreguntaP").value.trim();
    if(!pregunta){texto("jefaEstadoP","Escribe una consulta.");return;}
    try {solicitar(pregunta,contexto(),null,null,"jefaRespuestaP");}
    catch(err){console.error("No se pudo obtener el contexto:",err);texto("jefaEstadoP","No se pudo preparar la consulta: "+err.message);}
  }
  function analizarNeumatico(input) {
    var foto=input.files && input.files[0];
    input.value="";
    if(!foto)return;
    if(ocupada || escucha){texto("jefaEstadoP","Espera a que termine la consulta actual.");return;}
    if(modoDemo){texto("jefaEstadoP","El diagnóstico por imagen no está disponible en Modo Demo.");return;}
    if(!/^image\/(?:jpeg|png|webp)$/.test(foto.type) || foto.size<=0 || foto.size>5*1024*1024) {
      texto("jefaEstadoP","Selecciona una imagen JPEG, PNG o WebP de hasta 5 MB.");return;
    }
    ocupada=true;
    var solicitud=version;
    texto("jefaEstadoP","Preparando la imagen del neumático...");
    var lector=new FileReader();
    lector.onerror=function(){ocupada=false;texto("jefaEstadoP","No se pudo leer la imagen; inténtalo de nuevo.");};
    lector.onload=function(){
      if(solicitud!==version){ocupada=false;return;}
      var img=new Image();
      img.onerror=function(){ocupada=false;texto("jefaEstadoP","No se pudo abrir la imagen del neumático.");};
      img.onload=function(){
        if(solicitud!==version){ocupada=false;return;}
        try {
          var datos=mxOptimizarFoto(img,img.naturalWidth,img.naturalHeight);
          var encabezado=datos.match(/^data:(image\/(?:webp|jpeg|png));base64,/i);
          if(!encabezado)throw new Error("Formato de imagen comprimida no válido.");
          solicitar("Observa el neumático de la foto. Describe solo lo visible, posibles signos de desgaste y qué revisar; indica si la imagen no permite una conclusión fiable.",
            contexto(),null,null,"jefaRespuestaP",null,{mimeType:encabezado[1],data:datos.slice(encabezado[0].length)});
        } catch(err){ocupada=false;console.error("No se pudo preparar el diagnóstico:",err);texto("jefaEstadoP","No se pudo preparar el diagnóstico: "+err.message);}
      };
      img.src=lector.result;
    };
    try {lector.readAsDataURL(foto);}
    catch(err){ocupada=false;console.error("No se pudo leer la imagen:",err);texto("jefaEstadoP","No se pudo abrir la imagen: "+err.message);}
  }
  function hablar() {
    if(ocupada || escucha){texto("jefaEstadoP","Espera a que termine la consulta actual.");return;}
    conectar();
    if(mxIngeniero.escuchando() || _entrenamientoIngenieroP || _mxCapturasVoz.length || _mxSpeechActive ||
      document.getElementById("ingenieroModal").style.display!=="none" ||
      window.getComputedStyle(document.getElementById("modalPermisosP")).display!=="none"){texto("jefaEstadoP","Espera a que termine la escucha o el aviso actual.");return;}
    var SR=window.SpeechRecognition || window.webkitSpeechRecognition;
    if(!SR){texto("jefaEstadoP","El navegador no admite reconocimiento de voz.");return;}
    desbloquearAudioP(false);
    var sesion={pausada:true,liberada:false,rec:null,pregunta:"",cancelada:false};
    escucha=sesion;texto("jefaEstadoP","Preparando micrófono...");
    Promise.resolve().then(function(){return window.mxRadioTallerCambio(true);}).then(function(){
      if(sesion.liberada || sesion.cancelada)return;
      if(_mxSpeechActive || mxIngeniero.escuchando())throw new Error("Hay otra escucha o aviso en curso.");
      var rec=new SR();sesion.rec=rec;
      rec.lang="es-ES";rec.continuous=false;rec.interimResults=false;rec.maxAlternatives=1;
      rec.onresult=function(ev){
        var r=ev.results && ev.results[0];
        if(!sesion.cancelada && r && r.isFinal && r[0])sesion.pregunta=String(r[0].transcript||"").trim();
        if(sesion.pregunta) {
          if(sesion.timer)clearTimeout(sesion.timer);
          try{rec.stop();}catch(err){console.warn("No se pudo cerrar el reconocimiento:",err);}
          sesion.timer=setTimeout(function(){
            if(!sesion.liberada && sesion.rec){sesion.cancelada=true;try{rec.abort();}catch(err){console.warn("No se pudo abortar la escucha:",err);}texto("jefaEstadoP","El navegador no ha liberado el micrófono.");liberar(sesion);}
          },3000);
        }
      };
      rec.onerror=function(ev){if(!sesion.cancelada)texto("jefaEstadoP","Micrófono: "+(ev.error||"error")+".");sesion.cancelada=true;};
      rec.onend=function(){
        if(sesion.liberada)return;
        if(sesion.timer)clearTimeout(sesion.timer);
        sesion.rec=null;
        if(sesion.quitar){sesion.quitar();sesion.quitar=null;}
        if(sesion.cancelada || !sesion.pregunta){if(!sesion.cancelada)texto("jefaEstadoP","No se reconoció ninguna consulta.");liberar(sesion);return;}
        try {solicitar(sesion.pregunta,contexto(),null,sesion,"jefaRespuestaP");}
        catch(err){console.error("No se pudo obtener el contexto:",err);texto("jefaEstadoP","No se pudo preparar la consulta: "+err.message);liberar(sesion);}
      };
      sesion.quitar=mxRegistrarCapturaVoz(rec,function(){sesion.cancelada=true;texto("jefaEstadoP","Consulta interrumpida por un aviso de pista.");});
      rec.start();
      texto("jefaEstadoP","Escuchando una consulta...");
      sesion.timer=setTimeout(function(){
        try{rec.stop();}catch(err){console.error("No se pudo cerrar el micrófono:",err);texto("jefaEstadoP","No se pudo cerrar el micrófono: "+err.message);liberar(sesion);return;}
        sesion.timer=setTimeout(function(){if(!sesion.liberada){sesion.cancelada=true;try{rec.abort();}catch(err){console.warn("No se pudo abortar la escucha:",err);}texto("jefaEstadoP","El navegador no ha liberado el micrófono.");liberar(sesion);}},3000);
      },15000);
    }).catch(function(err){console.error("No se pudo iniciar la consulta de voz:",err);texto("jefaEstadoP","No se pudo abrir el micrófono: "+err.message);liberar(sesion);});
  }
  document.addEventListener("visibilitychange",function(){
    if(document.visibilityState==="visible")conectar();
    else if(escucha){
      var sesion=escucha;sesion.cancelada=true;version++;
      if(sesion.rec)try{sesion.rec.abort();}catch(err){console.warn("No se pudo cerrar la escucha:",err);}
      texto("jefaEstadoP","Consulta de voz cancelada al salir de la aplicación.");liberar(sesion);
    }
  });
  window.addEventListener("pagehide",function(){
    version++;cerrarFuentes();if(reloj){clearInterval(reloj);reloj=null;}
    if(escucha){if(escucha.rec)try{escucha.rec.abort();}catch(err){console.warn("No se pudo cerrar la escucha:",err);}liberar(escucha);}
  });
  window.addEventListener("pageshow",function(ev){if(ev.persisted){conectar();if(!modoDemo && !reloj)reloj=setInterval(conectar,60000);}});
  conectar(); if(!modoDemo)reloj=setInterval(conectar,60000);
  return {texto:consultarTexto,hablar:hablar,reservar:reservar,analizarNeumatico:analizarNeumatico,ocupandoMicro:function(){return !!escucha;},analizar:function(pregunta,datos,respaldo,destino,estado){
    destino=destino || "jefaRespuestaP";estado=estado || "jefaEstadoP";
    if(ocupada || escucha){texto(estado,"Espera a que termine la consulta actual.");return;}
    solicitar(pregunta,datos,respaldo,null,destino,estado);
  }};
})();
