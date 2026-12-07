var mxModelos = (function() {
  var by="https://creativecommons.org/licenses/by/4.0/";
  var catalogo=[
    {nombre:"Suzuki RM-Z 450",archivos:["promoto-mx.glb"],autor:"vicky.7774897",enlace:"https://skfb.ly/o9QuC",licencia:by,
      ficha:"449 cc, monocilíndrico 4T DOHC, inyección electrónica y chasis de aluminio de doble viga. En 2008 fue una de las primeras motos de motocross de serie con inyección electrónica."},
    {nombre:"Stark Varg SM",archivos:["atark-varg.glb","stark-varg-sm.glb"],autor:"Hari Yojuta",enlace:"https://sketchfab.com/3d-models/stark-varg-sm-bab4fe6d066342eeb96611f37c616311",licencia:by,
      ficha:"Supermotard eléctrica de hasta 80 CV, potencia ajustable de 10 a 80 CV y unos 124,5 kg según el fabricante. El par anunciado depende de la versión y de la medición.",
      fuente:"https://starkfuture.com/en-AE/products/stark-varg-sm"},
    {nombre:"Motorcycle KTM 250 SX-F",nombreCorto:"KTM 250 SX-F",archivos:["ktm-250-sxf.glb","ktm-250.glb"],autor:"Dakta.Grower.Nzl",enlace:"https://skfb.ly/pIDRR",licencia:by,
      ficha:"249,9 cc, monocilíndrico 4T DOHC, chasis de acero al cromo-molibdeno y suspensiones WP XACT. La SX-F es una referencia de competición en MX2; las especificaciones varían según el año."},
    {nombre:"KTM 450 EXC",archivos:["ktm-450-exc.glb","ktm-450.glb"],autor:"Motocross 3D",enlace:"https://skfb.ly/oIuQY",licencia:by,
      ficha:"Enduro monocilíndrica 4T de aproximadamente 450 cc, con distribución SOHC y suspensiones WP. La configuración exacta depende del año y la versión."},
    {nombre:"(FREE) Honda CRF 450",nombreCorto:"Honda CRF 450",archivos:["honda-crf-450.glb"],autor:"Jacobdesigns",enlace:"https://skfb.ly/oFqPG",licencia:by,
      ficha:"CRF450R: 449,7 cc, monocilíndrico 4T Unicam y chasis de aluminio de doble viga. Una moto de referencia en motocross y supercross; las especificaciones dependen del año."},
    {nombre:"Honda CRF 250 4 stroke dirt-bike",nombreCorto:"Honda CRF 250",archivos:["honda-crf-250.glb"],autor:"moto man 135",enlace:"https://skfb.ly/o6KtO",licencia:by,
      ficha:"CRF250R: 249,4 cc, monocilíndrico 4T DOHC en la versión 2024. Combina agilidad y chasis ligero; las especificaciones pueden variar por año.",
      fuente:"https://honda.racing/ama-sx/machines/crf-250-r"},
    {nombre:"Travis Pastrana Nitro Circus Dirt Bike",nombreCorto:"Travis Pastrana #199",archivos:["travis-pastrana.glb"],autor:"johnnokomis",enlace:"https://skfb.ly/oFBLE",licencia:by,
      ficha:"Moto de freestyle inspirada en Travis Pastrana, dorsal 199, y Nitro Circus. Pastrana realizó un doble backflip en competición en los X Games de 2006."},
    {nombre:"Toyota GR Yaris Rally WRC | www.vecarz.com",nombreCorto:"Toyota GR Yaris Rally",archivos:["rally-car.glb"],autor:"vecarz",enlace:"https://skfb.ly/psBBM",licencia:by,
      ficha:"GR Yaris Rally1: motor 1,6 litros turbo y tracción total. Las versiones híbridas de 2022–2024 añadían una unidad de 100 kW; el reglamento eliminó la unidad híbrida en 2025.",
      fuente:"https://toyotagazooracing.com/wrc/cars/2026/"},
    {nombre:"Beta 450 RX",archivos:["beta-450-rx.glb"],autor:"Kenny3D89",enlace:"https://sketchfab.com/3d-models/beta-450-rx-a9fab5ad8d3e4552a65560f54923c90e",licencia:by,
      ficha:"Modelo Beta 450 RX de motocross. Consulta la ficha del fabricante para las especificaciones del año concreto."},
    {nombre:"Sherco Motocross",archivos:["sherco.glb"],autor:"Dakta.Grower.Nzl",enlace:"https://sketchfab.com/3d-models/sherco-motocross-36f6ff00c6294bfcb0832bc68f8bade8",licencia:by,
      ficha:"Representación de una Sherco de motocross. El modelo 3D no identifica una ficha técnica o año verificables."},
    {nombre:"Ducati Panigale V4",disciplina:"PISTA_1_5",archivos:["ducati_panigale_v4.glb"],autor:"ROY",enlace:"https://skfb.ly/oxzTL",licencia:by,
      ficha:"La Panigale V4 es una superbike de carretera con motor de cuatro cilindros en V y chasis compacto. Su configuración y cifras varían según la versión y el año.\n\nLa familia Panigale V4 también ha dado lugar a versiones de competición utilizadas por Ducati en Superbike. La moto de carreras y la de calle no comparten necesariamente las mismas especificaciones.\n\nSu carenado incorpora soluciones aerodinámicas que han evolucionado entre generaciones. Este modelo 3D representa una moto real, no las características mecánicas de un chasis RC."},
    {nombre:"Kawasaki Ninja H2R",disciplina:"PISTA_1_5",archivos:["kawasaki_ninja_h2r____super_bike_3d_model.glb"],autor:"ARTIST ANKUR SHEORAN",enlace:"https://skfb.ly/oIBvS",licencia:by,
      ficha:"La Ninja H2R es una motocicleta de circuito con motor de cuatro cilindros sobrealimentado. La H2R y la H2 homologada para carretera son versiones distintas.\n\nSu estructura tubular y sus componentes están diseñados para soportar las exigencias de una moto de altas prestaciones. Consulta las especificaciones del fabricante para el año concreto.\n\nLos alerones de su carenado son una de sus señas visuales. La representación 3D no define la aerodinámica ni los reglajes del vehículo RC."},
    {nombre:"Suzuki GSX-R 750",disciplina:"PISTA_1_5",archivos:["2010_suzuki_gsx-r_750.glb"],autor:"Res1n",enlace:"https://skfb.ly/pQD6L",licencia:by,
      ficha:"La GSX-R750 es una deportiva de cuatro cilindros en línea de la familia GSX-R. La representación corresponde a un modelo identificado como 2010; sus datos pueden variar según el mercado.\n\nLa saga GSX-R nació en los años ochenta y mantiene una estrecha relación con la competición de motocicletas. No debe atribuirse un resultado concreto a esta unidad 3D sin documentación adicional.\n\nLa posición de conducción y el carenado buscan reducir la resistencia aerodinámica. El modelo representa una moto a escala real y no determina los componentes de una Superbike RC 1/5."},
    {nombre:"Buggy 1/8",disciplina:"TT_1_8",archivos:["buggy-1-8.glb"]},
    {nombre:"Buggy 1/10",disciplina:"TT_1_10",archivos:["buggy-1-10.glb"]}
  ];
  var disponibles=[], terminada=false, fallo=false, pendiente=null;
  function ruta(nombre){return "models/"+nombre;}
  function buscar(url) {
    for(var i=0;i<catalogo.length;i++)if(catalogo[i].archivos.some(function(a){return ruta(a)===url;}))return catalogo[i];
    return null;
  }
  function porDefecto(moto) {
    var disc=String(moto && moto.disc || "MX").toUpperCase();
    if(disc==="RALLY")return "models/rally-car.glb";
    if(disc==="TT_1_8" || disc==="TT_1_10") {
      var rutaBuggy=disc==="TT_1_8"?"models/buggy-1-8.glb":"models/buggy-1-10.glb";
      return disponibles.some(function(x){return x.url===rutaBuggy;})?rutaBuggy:"";
    }
    if(disc==="PISTA_1_5")return "models/ducati_panigale_v4.glb";
    if(disc==="SM") {
      return disponibles.some(function(x){return x.url==="models/atark-varg.glb";}) || !terminada ?
        "models/atark-varg.glb" : disponibles.some(function(x){return x.url==="models/stark-varg-sm.glb";}) ?
          "models/stark-varg-sm.glb" : "models/atark-varg.glb";
    }
    return "models/promoto-mx.glb";
  }
  function seleccion(moto) {
    var disc=String(moto && moto.disc || "MX").toUpperCase();
    if(disc==="RALLY")return porDefecto(moto);
    var modelo=moto && buscar(moto.modelo3d);
    var compatible=modelo && (modelo.disciplina ? modelo.disciplina===disc : disc==="MX" || disc==="SM") && modelo.nombreCorto!=="Toyota GR Yaris Rally";
    return compatible ? moto.modelo3d : porDefecto(moto);
  }
  function cargar() {
    if(pendiente)return pendiente;
    var archivos=[];
    catalogo.forEach(function(modelo){modelo.archivos.forEach(function(a){archivos.push({url:ruta(a),modelo:modelo});});});
    pendiente=Promise.all(archivos.map(function(item){
      var ctrl=typeof AbortController==="function"?new AbortController():null;
      var timer=ctrl?setTimeout(function(){ctrl.abort();},8000):null;
      return fetch(item.url,{method:"HEAD",cache:"no-store",signal:ctrl?ctrl.signal:undefined}).then(function(res){
        if(res.status===404)return null;
        if(!res.ok)throw new Error("HTTP "+res.status);
        if(/text\/html/i.test(res.headers.get("content-type")||""))return null;
        return item;
      }).catch(function(err){fallo=true;console.warn("No se pudo comprobar el modelo "+item.url+":",err);return null;})
        .finally(function(){if(timer)clearTimeout(timer);});
    })).then(function(items){disponibles=items.filter(Boolean);terminada=true;return disponibles.slice();});
    return pendiente;
  }
  return {buscar:buscar,seleccion:seleccion,porDefecto:porDefecto,cargar:cargar,
    disponibles:function(){return disponibles.slice();},terminada:function(){return terminada;},fallo:function(){return fallo;}};
})();
