var CACHE_NAME = "mxp-cache-v202612042000-modal-comandos";
var CACHE_PREFIX = "mxp-cache-";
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
  "./garaje-hud-fondo.png",
  "./mx-core.js",
  "./mx-auth.js",
  "./mx-ficha.js",
  "./mx-ingeniero.js",
  "./mx-radio.js",
  "./mx-radio-piloto.js",
  "./mx-atajos.js",
  "./mx-radio-vistas.js",
  "./mx-monitor.js",
  "./mx-presencia.js",
  "./mx-index.js",
  "./mx-antena.js",
  "./mx-piloto.js",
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
  "./logo.png"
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
  if (req.method !== "GET") return;
  var url = req.url || "";
  if (url.indexOf("firebaseio.com") >= 0 || url.indexOf("firebasedatabase.app") >= 0 || url.indexOf("http") !== 0) return;
  if (url.indexOf(self.location.origin) !== 0) return;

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
  e.waitUntil(Promise.all([
    fetch("https://metropolitano-mx-circuit-default-rtdb.firebaseio.com/mx_pro/configuracionGlobal/pushHabilitado.json", {cache:"no-store"}),
    fetch("https://metropolitano-mx-circuit-default-rtdb.firebaseio.com/mx_pro/configuracionGlobal/fcmVapidKey.json", {cache:"no-store"})
  ]).then(function(respuestas) {
    if (!respuestas[0].ok || !respuestas[1].ok) throw new Error("No se pudo comprobar la configuración Push.");
    return Promise.all(respuestas.map(function(res) { return res.json(); }));
  }).then(function(config) {
    if (config[0] !== true || typeof config[1] !== "string" || !config[1].trim()) return;
    if (!e.data) throw new Error("Notificación Push sin contenido.");
    var payload = e.data.json();
    var datos = payload.notification || payload.data || payload;
    var destino = new URL(datos.url || "./piloto.html", self.registration.scope);
    if (destino.origin !== self.location.origin) destino = new URL("./piloto.html", self.registration.scope);
    return self.registration.showNotification(String(datos.title || "Metropolitano MX"), {
      body:String(datos.body || ""),
      icon:new URL("./logo.png", self.registration.scope).href,
      data:{url:destino.href}
    });
  }).catch(function(err) {
    console.error("No se pudo mostrar la notificación Push:", err);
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
