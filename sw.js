var CACHE_NAME = "mxp-cache-v202612190206-track-entry-audio";
var CACHE_PREFIX = "mxp-cache-";
var MODEL_VIEWER_CDN = "https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js";
var ESSENTIAL_SHELL = [
  "./",
  "./index.html",
  "./antena.html",
  "./director.html",
  "./admin.html",
  "./manual.html",
  "./dossier_administrador.html",
  "./dossier_pruebas.html",
  "./piloto.html",
  "./vivo.html",
  "./mx.css",
  "./fondo-app.png",
  "./fondo-app.jpg",
  "./audio-pista-abierta-es.wav",
  "./fondo-rc-tt.jpg",
  "./fondo-rc-drift.jpg",
  "./fondo-rc-crawler.jpg",
  "./fondo-rc-rally.jpg",
  "./fondo-rc-pista.jpg",
  "./mx-core.js",
  "./vendor/firebase/firebase-app-compat.js",
  "./vendor/firebase/firebase-database-compat.js",
  "./mx-zona-pista.js",
  "./mx-modelos.js",
  "./mx-auth.js",
  "./mx-ficha.js",
  "./mx-ingeniero.js",
  "./mx-jefa.js",
  "./mx-radio.js",
  "./mx-radio-piloto.js",
  "./mx-telemetria-visual.js",
  "./mx-telemetria-vueltas.js",
  "./mx-telemetria-trazado.js",
  "./mx-atajos.js",
  "./mx-radio-vistas.js",
  "./mx-monitor.js",
  "./mx-presencia.js",
  "./mx-index.js",
  "./mx-antena.js",
  "./mx-antena-ocr.js",
  "./mx-piloto.js",
  "./mx-demo.js",
  "./mx-demo-direccion.js",
  "./mx-baterias.js",
  "./mx-permisos.js",
  "./mx-push.js",
  "./mx-vivo.js",
  "./mx-garaje.js",
  "./mx-garaje-color.js",
  "./mx-tiempos.js",
  "./mx-director-cam.js",
  "./mx-director-admin.js",
  "./mx-director-radio.js",
  "./mx-director-carrera.js",
  "./mx-director-monitor.js",
  "./mx-director-main.js",
  "./mx-admin.js"
];
var OPTIONAL_SHELL = [
  "./manifest.json",
  "./manifest_director.json",
  "./logo.png",
  "./icon-192.png"
];

function cargarRecurso(cache, url) {
  return fetch(url, { cache: "no-store" }).then(function(res) {
    if (!res || !res.ok) throw new Error("No se pudo cachear " + url);
    return cache.put(url, res);
  });
}

self.addEventListener("install", function(e) {
  var stagingName = CACHE_NAME + "-staging";
  e.waitUntil(
    caches.delete(stagingName).then(function() {
      return caches.open(stagingName);
    }).then(function(staging) {
      return Promise.all(ESSENTIAL_SHELL.map(function(url) {
        return cargarRecurso(staging, url);
      })).then(function() {
        return Promise.all(OPTIONAL_SHELL.map(function(url) {
          return cargarRecurso(staging, url).catch(function(err) {
            console.warn("Recurso opcional no cacheado:", url, err);
          });
        }));
      }).then(function() {
        return caches.delete(CACHE_NAME);
      }).then(function() {
        return caches.open(CACHE_NAME);
      }).then(function(finalCache) {
        return staging.keys().then(function(requests) {
          return Promise.all(requests.map(function(req) {
            return staging.match(req).then(function(res) {
              if (!res) throw new Error("Falta recurso en caché temporal: " + req.url);
              return finalCache.put(req, res);
            });
          })).then(function() {
            return Promise.all(ESSENTIAL_SHELL.map(function(url) {
              return finalCache.match(url).then(function(res) {
                if (!res) throw new Error("Falta recurso esencial: " + url);
              });
            }));
          });
        });
      });
    }).then(function() {
      return caches.delete(stagingName);
    }).then(function() {
      return self.skipWaiting();
    }).catch(function(err) {
      return Promise.all([caches.delete(CACHE_NAME), caches.delete(stagingName)]).then(function() {
        throw err;
      });
    })
  );
});

self.addEventListener("activate", function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.map(function(k) {
        if (k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE_NAME) return caches.delete(k);
      }));
    }).then(function() {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function(e) {
  var req = e.request;
  if (req.method === "HEAD" && new URL(req.url).origin === self.location.origin && /\/models\/[^/]+\.glb$/i.test(new URL(req.url).pathname)) {
    e.respondWith(fetch(req).catch(function(){
      return caches.open(CACHE_NAME).then(function(cache){
        return cache.match(req.url, {ignoreSearch:true}).then(function(res){
          return res ? new Response(null,{status:res.status,statusText:res.statusText,headers:res.headers}) : Response.error();
        });
      });
    }));
    return;
  }
  if (req.method !== "GET") return;
  var url = req.url || "";
  if (url.indexOf("firebaseio.com") >= 0 || url.indexOf("firebasedatabase.app") >= 0 || url.indexOf("http") !== 0) return;
  if (url === MODEL_VIEWER_CDN) {
    e.respondWith(fetch(req).then(function(res) {
      if (res.ok) {
        var copia = res.clone();
        caches.open(CACHE_NAME).then(function(cache){ return cache.put(req,copia); }).catch(function(err){ console.warn("No se pudo cachear el visor 3D:",err); });
      }
      return res;
    }).catch(function(){ return caches.match(req).then(function(cached){ return cached || Response.error(); }); }));
    return;
  }
  if (url.indexOf(self.location.origin) !== 0) return;
  var ruta = new URL(url).pathname;
  if ((/\/models\/[^/]+\.glb$/i.test(ruta) || /\/vendor\/tesseract\//i.test(ruta)) && !req.headers.has("range")) {
    e.respondWith(caches.open(CACHE_NAME).then(function(cache) {
      return cache.match(req, {ignoreSearch:true}).then(function(cached) {
        if (cached) return cached;
        return fetch(req).then(function(res) {
          if (!res.ok) return res;
          return cache.put(req,res.clone()).catch(function(err) {
            console.warn("No se pudo guardar el recurso para uso sin conexión:",err);
          }).then(function(){ return res; });
        });
      });
    }));
    return;
  }

  e.respondWith(
    fetch(req, { cache: "no-store" }).then(function(res) {
      if (res && res.status === 200) {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function(cache) {
          cache.put(req, copy).catch(function(err) { console.warn("No se pudo actualizar la caché:", err); });
        }).catch(function(err) { console.warn("No se pudo abrir la caché:", err); });
      }
      return res;
    }).catch(function() {
      return caches.match(req, { ignoreSearch: true }).then(function(cached) {
        return cached || Response.error();
      });
    })
  );
});

self.addEventListener("push", function(e) {
  var configuracion = "https://metropolitano2-fb8ff-default-rtdb.europe-west1.firebasedatabase.app/mx_pro/configuracionGlobal/";
  e.waitUntil(Promise.all([
    fetch(configuracion + "pushHabilitado.json", {cache:"no-store"}).then(function(res) {
      if (!res.ok) throw new Error("No se pudo consultar la configuración Push.");
      return res.json();
    }),
    fetch(configuracion + "fcmVapidKey.json", {cache:"no-store"}).then(function(res) {
      if (!res.ok) throw new Error("No se pudo consultar la clave Push.");
      return res.json();
    })
  ]).then(function(estado) {
    if (estado[0] !== true || typeof estado[1] !== "string" || !estado[1]) return;
    var payload = null, texto = "";
    if (e.data) {
      if (typeof e.data.json === "function") {
        try { payload = e.data.json(); }
        catch (errJson) { payload = null; }
      }
      if (payload === null && typeof e.data.text === "function") {
        try {
          texto = e.data.text();
          try { payload = JSON.parse(texto); }
          catch (errTexto) { payload = texto; }
        } catch (errLectura) {
          if (typeof console !== "undefined" && typeof console.warn === "function")
            console.warn("No se pudo leer el contenido Push:", errLectura);
        }
      }
    }
    var datos = {};
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      datos = payload.notification || payload.data || payload;
      if (!datos || typeof datos !== "object" || Array.isArray(datos)) datos = payload;
    } else if (typeof payload === "string") datos.mensaje = payload;
    var destino;
    try { destino = new URL(datos.url || "./piloto.html", self.registration.scope); }
    catch (err) { destino = new URL("./piloto.html", self.registration.scope); }
    if (destino.origin !== self.location.origin) destino = new URL("./piloto.html", self.registration.scope);
    var titulo = typeof (datos.titulo || datos.title) === "string" ? (datos.titulo || datos.title) : "Metropolitano MX";
    var cuerpo = typeof (datos.mensaje || datos.body) === "string" ? (datos.mensaje || datos.body) : "Nuevo aviso en circuito";
    var opciones = {
      body:cuerpo, icon:new URL("./logo.png", self.registration.scope).href,
      badge:new URL("./logo.png", self.registration.scope).href,
      tag:typeof datos.tipo === "string" && datos.tipo ? datos.tipo : "aviso",
      renotify:true, data:{url:destino.href}
    };
    return Promise.resolve().then(function() {
      return self.registration.showNotification(titulo, opciones);
    }).catch(function(err) {
      if (typeof console !== "undefined" && typeof console.warn === "function")
        console.warn("No se pudo mostrar la notificación con iconos; reintentando sin ellos:", err);
      delete opciones.icon; delete opciones.badge;
      return self.registration.showNotification(titulo, opciones);
    });
  }).catch(function(err) {
    if (typeof console !== "undefined" && typeof console.error === "function")
      console.error("No se pudo comprobar si Push está habilitado:", err);
  }));
});

self.addEventListener("notificationclick", function(e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:"window", includeUncontrolled:true}).then(function(ventanas) {
    var destino = new URL((e.notification.data || {}).url || "./piloto.html", self.registration.scope);
    if (destino.origin !== self.location.origin) destino = new URL("./piloto.html", self.registration.scope);
    for (var i = 0; i < ventanas.length; i++) {
      if (ventanas[i].url === destino.href) return ventanas[i].focus();
    }
    return self.clients.openWindow(destino.href);
  }));
});
