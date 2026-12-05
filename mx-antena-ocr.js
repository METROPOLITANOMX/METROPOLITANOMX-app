var mxDorsalLocal = (function() {
  var carga = null, worker = null, cola = Promise.resolve(), pendientes = 0, apagado = null, generacion = 0;
  var base = new URL("vendor/tesseract/", document.baseURI).href;

  function iniciar() {
    if (worker) return Promise.resolve(worker);
    if (!carga) {
      var version = generacion;
      carga = new Promise(function(resolve, reject) {
      var script = document.createElement("script");
      script.src = base + "tesseract.min.js";
      script.onload = resolve;
      script.onerror = function() { script.remove(); reject(new Error("No se pudo cargar el OCR local.")); };
      document.head.appendChild(script);
    }).then(function() {
      return Tesseract.createWorker("eng", 1, {
        workerPath:base + "worker.min.js", corePath:base.replace(/\/$/, ""),
        langPath:base.replace(/\/$/, ""), workerBlobURL:false, gzip:true
      });
    }).then(function(w) {
      if (version !== generacion) {
        return w.terminate().then(function() { throw new Error("La carga del OCR quedó cancelada."); });
      }
      worker = w;
      return w.setParameters({ tessedit_char_whitelist:"0123456789", tessedit_pageseg_mode:"11" }).then(function(){ return w; });
    }).catch(function(err) {
      if (version === generacion) {
        carga = null;
        if (worker) { var fallido=worker; worker=null; fallido.terminate().catch(function(e){console.error("No se pudo cerrar el OCR:", e);}); }
      }
      throw err;
    });
    }
    return carga;
  }
  function conPlazo(promesa, ms) {
    var timer;
    var plazo = new Promise(function(_, reject) {
      timer = setTimeout(function() {
        generacion++; carga = null;
        if (worker) {
          var anterior = worker; worker = null;
          anterior.terminate().catch(function(err){ console.error("No se pudo cerrar el OCR:", err); });
        }
        reject(new Error("Tiempo agotado al leer el dorsal local."));
      }, ms);
    });
    return Promise.race([promesa, plazo]).finally(function(){ clearTimeout(timer); });
  }
  function leer(imagen) {
    if (pendientes >= 3) return Promise.reject(new Error("OCR ocupado; no se pudo analizar otra captura."));
    pendientes++;
    if (apagado) { clearTimeout(apagado); apagado = null; }
    var tarea = cola.then(function() {
      return conPlazo(iniciar().then(function(w) { return w.recognize(imagen); }), 20000).then(function(resultado) {
        var palabras = resultado && resultado.data && resultado.data.words || [];
        var candidatos = palabras.map(function(p) {
          return { texto:String(p.text || "").trim(), confianza:Number(p.confidence) || 0 };
        }).filter(function(p) { return /^\d{1,3}$/.test(p.texto) && p.confianza >= 75; })
          .sort(function(a,b) { return b.confianza - a.confianza; });
        if (!candidatos.length) return "";
        if (candidatos.some(function(p) { return p.texto !== candidatos[0].texto && p.confianza >= candidatos[0].confianza - 15; })) return "";
        return candidatos[0].texto;
      });
    });
    cola = tarea.catch(function(err) { console.error("OCR local:", err); }).then(function() {
      pendientes--;
      if (!pendientes && worker) apagado = setTimeout(function() {
        var anterior = worker; worker = null; carga = null; apagado = null;
        anterior.terminate().catch(function(err) { console.error("No se pudo cerrar el OCR:", err); });
      }, 30000);
    });
    return tarea;
  }
  return { leer:leer };
})();
