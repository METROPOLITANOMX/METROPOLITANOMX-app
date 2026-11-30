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
  var cfg = null, reconocimiento = null, temporizador = null, secuencia = 0, ultima = null, esperandoRadio = false, disciplinaVisual = "";
  var fuentes = [
    ["MX33","https://www.losi.com/product/pro-line-racing-1-4-dunlop-geomax-mx33-cr4-front-tire-mtd-black-promoto-mx/PRO1022910.html"],
    ["MX53","https://www.losi.com/product/losi-dunlop-mx53-front-tire-with-foam-60-shore-promoto-mx/LOS46008.html"],
    ["MX14","https://www.losi.com/product/pro-line-racing-1-4-dunlop-geomax-mx14-v2-bead-cr4-rear-tire-promoto-mx/PRO1024700.html"],
    ["Hole Shot","https://www.losi.com/product/pro-line-racing-1-4-hole-shot-2.0-v2-bead-m3-motocross-rear-tire-promoto-mx/PRO1025202.html"],
    ["Supermoto","https://www.losi.com/product/pro-line-racing-1-4-supermoto-2.0-s3-motorcycle-rear-tire-promoto-mx-sm/PRO10245203.html"],
    ["Hot Lap","https://www.losi.com/product/pro-line-racing-1-4-hot-lap-mx-m3-front-tire-promoto-mx-sm/PRO1024402.html"]
  ];
  function normalizar(s) { return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[,]/g," "); }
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
  function fichaActual() {
    var moto=cfg.moto()||{}, ficha=(moto.setup&&moto.setup.ficha)||{}, valores={};
    MX_FICHA_GRUPOS.forEach(function(g){g.campos.forEach(function(c){
      var el=cfg.enGaraje()&&document.getElementById(c.id||"setup_"+c.key);
      valores[c.key]=String((el ? el.value : c.key==="disc" ? moto.disc : ficha[c.key]) || "");
    });});
    return valores;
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
    return {campos:campos,disc:disc,actual:JSON.stringify(f),
      texto:nombre+". Ficha actual: "+resumenTexto+". "+detalle+(explicacion.length?" Por qué: "+explicacion.join(" "):"")+" Son ajustes orientativos; verifica compatibilidad y temperaturas.",
      textoBreve:nombre+". "+(breve || "Cuando pares, revisamos juntos los reglajes en boxes.")};
  }
  function formulario() {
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
  function analizar(texto) {
    var t=normalizar(texto), orden=/\b(pon|poner|aplica|aplicar|sube|baja|ajusta|cambia|configura|establece|horquilla a)\b/.test(t);
    if (/\b(cambio de bateria|bateria nueva|bateria cargada)\b/.test(t)) return {tipo:"reiniciar_bateria"};
    if (/\b(mantenimiento|revision)\s+(completo|completa|general)\b/.test(t)) return {tipo:"mantenimiento",componente:"todos"};
    if (/\b(cadena|pinon|corona)\b/.test(t) && /\b(nueva|nuevo|cambiada|cambiado|revisada|revisado)\b/.test(t)) return {tipo:"mantenimiento",componente:"cadena"};
    if (/\b(flywheel|volante|rodamientos)\b/.test(t) && /\b(nueva|nuevo|cambiada|cambiado|revisada|revisado|revisados)\b/.test(t)) return {tipo:"mantenimiento",componente:"flywheel"};
    if (/\b(freno|pinza|cable)\b/.test(t) && /\b(nueva|nuevo|cambiada|cambiado|revisada|revisado)\b/.test(t)) return {tipo:"mantenimiento",componente:"freno"};
    if (/\b(aceite|aceites)\b/.test(t) && /\b(nuevo|nuevos|cambiado|cambiados|revisado|revisados)\b/.test(t)) return {tipo:"mantenimiento",componente:"aceites"};
    if(orden && /\b(aplica|aplicar)\b.*\b(recomendacion|(?:estos|esos|los) cambios)\b/.test(t))return {tipo:"aplicar"};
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
    if(/\b(direccion|salvaservos|servo)\b/.test(t) && /\b(rebota|rebote|imprecision|salvaservos|servo)\b/.test(t))return {tipo:"perfil",perfil:"direccion"};
    if(/\b(rebota|rebote|tope|saltos|salto|recepcion)\b/.test(t))perfil="saltos";
    else if(/\b(no gira|gira mal|se va recta al girar|revirado|revirada|tecnico|tecnica|agilidad|curva)\b/.test(t))perfil="tecnica";
    else if(/\b(patina|deslizante|agarre|traccion)\b/.test(t))perfil="deslizante";
    else if(/\b(velocidad|punta|recta|rectas)\b/.test(t))perfil="rectas";
    else if(/\b(direccion|salvaservos|servo)\b/.test(t))return {tipo:"perfil",perfil:"direccion"};
    if(terreno)return {tipo:"recomendacion",terreno:terreno,perfil:perfil};
    if(perfil && perfil!=="deslizante")return {tipo:"perfil",perfil:perfil};
    if(perfil)return {tipo:"aclarar",texto:"Indica el terreno para elegir un neumático. "+perfiles.deslizante.texto};
    return {tipo:"aclarar",texto:"Indica terreno o problema: neumáticos, saltos, dirección, agarre o rectas. En Garaje también puedes dictar cambios concretos."};
  }
  function estado(texto) {
    var el=document.getElementById("ingenieroRespuesta");if(el)el.textContent=texto;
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
  function textoVozMecanica(texto) {
    return texto.replace(/\bMS6X(?:\s+Gain)?\b/gi,"eme ese seis equis")
      .replace(/\bESC\b/gi,"variador").replace(/\b1\s*\/\s*4\b/g,"un cuarto")
      .replace(/(\d)\s*[–—-]\s*(?=\d)/g,"$1 a ")
      .replace(/\+/g,"").replace(/\bcSt\b/gi,"").replace(/\bmm\b/gi,"milímetros")
      .replace(/%/g," por ciento").replace(/\s*\/\s*/g," o ")
      .replace(/\b\d+(?:[.,]\d+)?\b/g,function(valor){
        var partes=valor.split(/[.,]/), entero=numeroVoz(Number(partes[0]));
        return partes.length===1 ? entero : entero+" coma "+partes[1].split("").map(function(d){return numeroVoz(Number(d));}).join(" ");
      })
      .replace(/Por qué:/,"Mira, te explico por qué.")
      .replace(/Si endureces demasiado/,"Ten en cuenta que si endureces demasiado")
      .replace(/\s+/g," ").trim();
  }
  function responder(texto, vozPermitida, requiereParado, trato, valido) {
    estado(texto);
    if(vozPermitida===false)return;
    if(!("speechSynthesis" in window)){estado(texto+" La voz no está disponible en este navegador.");return;}
    if(!cfg.vozSegura()){estado(texto+" Voz omitida por seguridad cerca de meta; la respuesta permanece en pantalla.");return;}
    hablarEnCola(requiereParado?textoVozMecanica(texto):texto,3,{natural:!!requiereParado,trato:trato,valido:function(){
      var seguro=cfg.vozSegura() && (!valido || valido()) && !(requiereParado && cfg.enPista && cfg.enPista());
      if(!seguro)estado(texto+" Voz omitida por seguridad en pista; la respuesta permanece en pantalla.");
      return seguro;
    }});
  }
  function procesar(texto, motoInicial, tabInicial, vozPermitida) {
    if(cfg.procesarNotaVoz) {
      try {
        var nota=cfg.procesarNotaVoz(texto);
        if(nota) { responder(nota.texto,vozPermitida,false,nota.lectura?"siempre":"auto",nota.valido); return; }
      } catch(err) { responder(err.message,vozPermitida,false); return; }
    }
    var a=analizar(texto), respuesta="", nombre=cfg.nombre()||"piloto", requiereParado=false;
    try {
      if(a.tipo==="reiniciar_bateria") {
        if(!cfg.enGaraje() || !tabInicial || cfg.moto()!==motoInicial)throw new Error("Abre el Garaje para registrar el cambio de batería.");
        if(!reiniciarLipoP(true))throw new Error("No se pudo reiniciar la batería.");
        respuesta="Batería reiniciada a cero, "+nombre+", listo para salir con pack nuevo.";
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
          aplicarCampos(ultima.recomendacion.campos);
        } else {
          var disc=fichaActual().disc;
          if(disc!=="MX" && disc!=="SM")throw new Error("Selecciona MX Tierra o Supermoto Asfalto antes de aplicar cambios.");
          if(disc==="SM" && (a.campos.neumaticoDel || a.campos.neumaticoTras))throw new Error("Supermoto Asfalto: no se pueden aplicar neumáticos de tacos MX.");
          aplicarCampos(a.campos);
        }
        respuesta="Hecho "+nombre+", actualizado en tu hoja de setup. Revisa y guarda la moto."+(a.aviso||"");
      } else if(a.tipo==="recomendacion" || a.tipo==="perfil" || a.tipo==="aclarar") {
        var terrenoPedido=/\b(neumaticos?|ruedas?|terreno|tierra|arena|barro|asfalto|supermoto|karting|pista)\b/.test(normalizar(texto))?a.terreno:"";
        var r=consultaMecanica(texto,terrenoPedido,a.perfil);ultima={moto:cfg.moto(),recomendacion:r};
        requiereParado=!(cfg.enPista && cfg.enPista());
        respuesta=nombre+", "+(requiereParado?r.texto:r.textoBreve);
      }
      else {ultima=null;respuesta=nombre+", "+a.texto;}
    } catch(e){respuesta=e.message;}
    responder(respuesta,vozPermitida,requiereParado);
  }
  function cerrar() {
    secuencia++;
    esperandoRadio=false;
    if(temporizador){clearTimeout(temporizador);temporizador=null;}
    if(reconocimiento){try{reconocimiento.abort();}catch(e){console.warn("No se pudo detener el micrófono:",e);}reconocimiento=null;}
    document.getElementById("ingenieroModal").style.display="none";
    if(typeof window.mxRadioTallerCambio==="function")window.mxRadioTallerCambio(false);
  }
  function interrumpirEscucha() {
    if(!reconocimiento)return;
    secuencia++;
    if(temporizador){clearTimeout(temporizador);temporizador=null;}
    try {reconocimiento.abort();}catch(e){console.warn("No se pudo detener el micrófono:",e);}
    reconocimiento=null;
    estado("Escucha interrumpida por un aviso de pista. Vuelve a tocar el micrófono cuando termine.");
  }
  function escuchar() {
    if(esperandoRadio){estado("Esperando a que se libere el micrófono de radio. También puedes escribir la consulta.");return;}
    var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){estado("El navegador no admite reconocimiento de voz. Escribe tu consulta abajo.");return;}
    if(reconocimiento){estado("Ya estoy escuchando.");return;}
    mxCancelarIngeniero();
    if(_mxSpeechActive){estado("Espera a que termine el aviso de pista y vuelve a tocar el micrófono.");return;}
    var rec;
    try {rec=new SR();}catch(e){estado("No se pudo abrir el micrófono: "+e.message+". Escribe tu consulta.");return;}
    var turno=++secuencia, moto=cfg.moto(), enGaraje=cfg.enGaraje(), resultado="", fallo="";
    reconocimiento=rec;rec.lang="es-ES";rec.interimResults=false;rec.continuous=false;rec.maxAlternatives=1;
    rec.onresult=function(ev){if(turno===secuencia && ev.results && ev.results[0] && ev.results[0][0])resultado=ev.results[0][0].transcript;};
    rec.onerror=function(e){if(turno===secuencia)fallo="Micrófono: "+(e.error||"error")+". Comprueba permisos o escribe la consulta.";};
    rec.onend=function(){
      if(turno!==secuencia)return;
      if(temporizador){clearTimeout(temporizador);temporizador=null;}reconocimiento=null;
      if(fallo)estado(fallo);else if(resultado)procesar(resultado,moto,enGaraje);else estado("No se entendió la consulta. Inténtalo de nuevo o escríbela.");
    };
    try {
      rec.start();
      estado("Escuchando hasta 12 segundos. El reconocimiento puede enviar voz al servicio de tu navegador.");
      temporizador=setTimeout(function(){if(reconocimiento===rec)try{rec.stop();}catch(e){estado("No se pudo detener el micrófono: "+e.message);}},12000);
    } catch(e) {reconocimiento=null;estado("No se pudo iniciar el micrófono: "+e.message+". Escribe tu consulta.");}
  }
  function abrir(conMicro) {
    var libre=typeof window.mxRadioTallerCambio==="function"?window.mxRadioTallerCambio(true):null, turno=++secuencia;
    esperandoRadio=!!libre;
    document.getElementById("ingenieroModal").style.display="flex";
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
    },formulario:formulario,previsualizar:previsualizar,aplicarVisual:aplicarVisual,
    abrir:abrir,cerrar:cerrar,escuchar:escuchar,interrumpirEscucha:interrumpirEscucha,consultarTexto:consultarTexto,
    procesarRadio:function(texto,vozPermitida){procesar(texto,cfg.moto(),cfg.enGaraje(),vozPermitida);},
    analizar:analizar,recomendacion:recomendacion,catalogo:catalogo};
})();
