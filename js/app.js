(function () {
  'use strict';

  const LOCAL_STORAGE_KEY = 'quewar_calc_v1';
  const DEMO_STORAGE_KEY = 'quewar_demo_calc_v1';
  const AUTH_TOKEN_KEY = 'quewar_auth_token_v1';
  const BACKUP_PREFIX = 'QUEWAR1:';
  const DEMO_MODE = new URLSearchParams(window.location.search).get('demo') === '1';
  const IS_APPS_SCRIPT = (typeof google !== 'undefined' && google.script && google.script.run);
  const GAS_METHODS = new Set([
    'getAuthStatus', 'setupFirstAdmin', 'login', 'getCurrentUser', 'logout',
    'loadAppState', 'saveAppState',
    'exportBackupToDrive', 'exportCsvToDrive'
  ]);
  const ORDER_USER_TABS = new Set(['pedidos', 'calendario', 'mis-pedidos']);
  const gasBridge = DEMO_MODE || IS_APPS_SCRIPT ? null : createGasBridge();
  const HAS_REMOTE_BACKEND = !DEMO_MODE && (IS_APPS_SCRIPT || (gasBridge && gasBridge.configured));
  let authToken = '';
  let currentUser = { firstName: 'Quewar', lastName: '', role: 'admin', id: 'public' };

  function createGasBridge() {
    const config = window.QUEWAR_CONFIG || {};
    const webAppUrl = String(config.gasWebAppUrl || '').trim();
    const allowedOrigins = new Set(['https://script.google.com', 'https://script.googleusercontent.com']);
    const dynamicAppsScriptOrigin = /^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/i;
    const pending = new Map();
    let nextRequestId = 0;
    let bridgeOrigin = '';
    let bridgeWindow = null;
    let resolveReady;
    let rejectReady;
    let readyTimer;
    const ready = new Promise((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });

    if (!webAppUrl) {
      return {
        configured: false,
        call: () => Promise.reject(new Error('Configura la URL de Apps Script en js/config.js.'))
      };
    }

    let bridgeUrl;
    try {
      bridgeUrl = new URL(webAppUrl);
      if (bridgeUrl.protocol !== 'https:' || bridgeUrl.hostname !== 'script.google.com' || !bridgeUrl.pathname.endsWith('/exec')) {
        throw new Error('La URL debe ser la URL HTTPS de la aplicación web y terminar en /exec.');
      }
      bridgeUrl.searchParams.set('bridge', '1');
    } catch (error) {
      return {
        configured: true,
        call: () => Promise.reject(error)
      };
    }

    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.title = 'Conexión privada con Google Drive';

    function isBridgeFrame(source) {
      let current = source;
      for (let depth = 0; current && depth < 8; depth += 1) {
        if (current === frame.contentWindow) return true;
        if (current.parent === current) return false;
        current = current.parent;
      }
      return false;
    }

    function isAllowedBridgeOrigin(origin) {
      return allowedOrigins.has(origin) || dynamicAppsScriptOrigin.test(origin);
    }

    function handleMessage(event) {
      if (!isAllowedBridgeOrigin(event.origin)) return;

      const message = event.data;
      if (message && message.type === 'QUEWAR_GAS_BRIDGE_READY') {
        if (!isBridgeFrame(event.source)) return;
        bridgeWindow = event.source;
        bridgeOrigin = event.origin;
        clearTimeout(readyTimer);
        resolveReady();
        return;
      }

      if (event.source !== bridgeWindow) return;
      if (!message || message.type !== 'QUEWAR_GAS_RESPONSE' || typeof message.id !== 'string') return;
      const request = pending.get(message.id);
      if (!request) return;

      clearTimeout(request.timer);
      pending.delete(message.id);
      if (message.ok) request.resolve(message.result);
      else request.reject(new Error(message.error || 'Error al comunicarse con Apps Script.'));
    }

    window.addEventListener('message', handleMessage);
    readyTimer = setTimeout(() => {
      rejectReady(new Error('No se pudo conectar con Apps Script. Verifica el acceso y vuelve a cargar la página.'));
    }, 20000);
    frame.src = bridgeUrl.toString();
    document.body.appendChild(frame);

    return {
      configured: true,
      call(method, args) {
        if (!GAS_METHODS.has(method)) return Promise.reject(new Error('Operación de Apps Script no permitida.'));

        return ready.then(() => new Promise((resolve, reject) => {
          const id = `quewar-${Date.now()}-${++nextRequestId}`;
          const timeout = method === 'login' || method === 'setupFirstAdmin' ? 90000 : 30000;
          const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error('Apps Script no respondió a tiempo.'));
          }, timeout);
          pending.set(id, { resolve, reject, timer });

          try {
            bridgeWindow.postMessage({ type: 'QUEWAR_GAS_CALL', id, method, args }, bridgeOrigin);
          } catch (error) {
            clearTimeout(timer);
            pending.delete(id);
            reject(error);
          }
        }));
      }
    };
  }

  function callAppsScript(method, ...args) {
    if (DEMO_MODE) return Promise.reject(new Error('Apps Script está deshabilitado en el modo demostración.'));
    if (!GAS_METHODS.has(method)) return Promise.reject(new Error('Operación de Apps Script no permitida.'));

    if (IS_APPS_SCRIPT) {
      return new Promise((resolve, reject) => {
        const runner = google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler(reject);
        try {
          runner[method].apply(runner, args);
        } catch (error) {
          reject(error);
        }
      });
    }

    return gasBridge.call(method, args);
  }

  const SEED = {
  "insumos": [
    {
      "id": "INS-B01",
      "name": "PVC",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 11700.0,
      "builtin": true
    },
    {
      "id": "INS-B02",
      "name": "Cordura",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 3700.0,
      "builtin": true
    },
    {
      "id": "INS-B03",
      "name": "Cinta Mochila 5 cm Negra",
      "cat": "Cintas y Terminaciones",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 855.0,
      "builtin": true
    },
    {
      "id": "INS-B04",
      "name": "Cinta Mochila 3 cm Negra",
      "cat": "Cintas y Terminaciones",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 280.0,
      "builtin": true
    },
    {
      "id": "INS-B05",
      "name": "Hebillas enchufe",
      "cat": "Herrajes y Avíos",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 1900.0,
      "builtin": true
    },
    {
      "id": "INS-B06",
      "name": "Mosquetón o Dados",
      "cat": "Herrajes y Avíos",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 220.0,
      "builtin": true
    },
    {
      "id": "INS-B07",
      "name": "Cierre tapa completo",
      "cat": "Cierres",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 300.0,
      "builtin": true
    },
    {
      "id": "INS-B08",
      "name": "Cierre N° 10",
      "cat": "Cierres",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 1200.0,
      "builtin": true
    },
    {
      "id": "INS-B09",
      "name": "Deslizador N° 10",
      "cat": "Cierres",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 500.0,
      "builtin": true
    },
    {
      "id": "INS-B10",
      "name": "Parches",
      "cat": "Marca e Identidad",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 2000.0,
      "builtin": true
    },
    {
      "id": "INS-B11",
      "name": "Dados pase 5",
      "cat": "Herrajes y Avíos",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 250.0,
      "builtin": true
    },
    {
      "id": "INS-B12",
      "name": "Velcro",
      "cat": "Cintas y Terminaciones",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 3000,
      "builtin": true
    },
    {
      "id": "INS-T01",
      "name": "Lona (Botiquín)",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 0,
      "builtin": true
    },
    {
      "id": "INS-T02",
      "name": "Tela (Botiquín)",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 5000.0,
      "builtin": true
    },
    {
      "id": "INS-T03",
      "name": "Red (Botiquín)",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 6966.0,
      "builtin": true
    },
    {
      "id": "INS-T04",
      "name": "Gross",
      "cat": "Cintas y Terminaciones",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 600.0,
      "builtin": true
    },
    {
      "id": "INS-T05",
      "name": "Logo (Botiquín)",
      "cat": "Marca e Identidad",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 1900.0,
      "builtin": true
    },
    {
      "id": "INS-T06",
      "name": "Cruz",
      "cat": "Marca e Identidad",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 220.0,
      "builtin": true
    },
    {
      "id": "INS-T07",
      "name": "Tira cierres",
      "cat": "Cierres",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 300.0,
      "builtin": true
    },
    {
      "id": "INS-M01",
      "name": "PVC Cuerpo",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 11100.0,
      "builtin": true
    },
    {
      "id": "INS-M02",
      "name": "PVC Faja / Comp. (incl. excedente)*",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 8600.0,
      "builtin": true
    },
    {
      "id": "INS-M03",
      "name": "Frontura",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 11000.0,
      "builtin": true
    },
    {
      "id": "INS-M04",
      "name": "Frontura hombros",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 11000.0,
      "builtin": true
    },
    {
      "id": "INS-M05",
      "name": "Trucker",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 2500.0,
      "builtin": true
    },
    {
      "id": "INS-M06",
      "name": "Trucker espalda",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 2500.0,
      "builtin": true
    },
    {
      "id": "INS-M07",
      "name": "Cierre y deslizador",
      "cat": "Cierres",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 1000.0,
      "builtin": true
    },
    {
      "id": "INS-M08",
      "name": "Hebillas 4u 3 cm",
      "cat": "Herrajes y Avíos",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 700.0,
      "builtin": true
    },
    {
      "id": "INS-M09",
      "name": "Reguladores 3 cm",
      "cat": "Herrajes y Avíos",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 100.0,
      "builtin": true
    },
    {
      "id": "INS-M10",
      "name": "Logo (Mochila K1/K2)",
      "cat": "Marca e Identidad",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 100.0,
      "builtin": true
    },
    {
      "id": "INS-M11",
      "name": "Bies",
      "cat": "Cintas y Terminaciones",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 500.0,
      "builtin": true
    },
    {
      "id": "INS-M12",
      "name": "Cinta mochila 5 cm",
      "cat": "Cintas y Terminaciones",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 500.0,
      "builtin": true
    },
    {
      "id": "INS-M13",
      "name": "Herrajes D",
      "cat": "Herrajes y Avíos",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 100.0,
      "builtin": true
    },
    {
      "id": "INS-M14",
      "name": "Escaleras 3 cm",
      "cat": "Herrajes y Avíos",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 120.0,
      "builtin": true
    },
    {
      "id": "INS-M15",
      "name": "Cinta 3 cm",
      "cat": "Cintas y Terminaciones",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 350.0,
      "builtin": true
    },
    {
      "id": "INS-M16",
      "name": "Red (Mochila K1/K2)",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 2900.0,
      "builtin": true
    },
    {
      "id": "INS-M17",
      "name": "Aislante 3 mm",
      "cat": "Telas y Lonas",
      "unit": "m",
      "pkgQty": 1,
      "pkgPrice": 2200.0,
      "builtin": true
    },
    {
      "id": "INS-BP01",
      "name": "Cinta 5 cm (BackPack 12L)",
      "cat": "Cintas y Terminaciones",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 950.0,
      "builtin": true
    },
    {
      "id": "INS-BP02",
      "name": "Deslizador (BackPack 12L)",
      "cat": "Cierres",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 450.0,
      "builtin": true
    },
    {
      "id": "INS-BP03",
      "name": "Cordura (BackPack 12L)",
      "cat": "Telas y Lonas",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 250.0,
      "builtin": true
    },
    {
      "id": "INS-BP04",
      "name": "Cierre (BackPack 12L)",
      "cat": "Cierres",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 200.0,
      "builtin": true
    },
    {
      "id": "INS-BP05",
      "name": "Lona (BackPack 12L)",
      "cat": "Telas y Lonas",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 154.0,
      "builtin": true
    },
    {
      "id": "INS-BP06",
      "name": "Cinta 3 cm (BackPack 12L)",
      "cat": "Cintas y Terminaciones",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 120.0,
      "builtin": true
    },
    {
      "id": "INS-BP07",
      "name": "Gross (BackPack 12L)",
      "cat": "Cintas y Terminaciones",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 100.0,
      "builtin": true
    },
    {
      "id": "INS-BP08",
      "name": "Logo (BackPack 12L)",
      "cat": "Marca e Identidad",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 60.0,
      "builtin": true
    },
    {
      "id": "INS-BP09",
      "name": "Escaleras x 2 (BackPack 12L)",
      "cat": "Herrajes y Avíos",
      "unit": "u",
      "pkgQty": 1,
      "pkgPrice": 50.0,
      "builtin": true
    }
  ],
  "products": [
    {
      "id": "QW-001",
      "cat": "Bolsos y Petates",
      "name": "Mini Quewar 2L",
      "capacity": "2L",
      "measures": "30 cm x 10 cm x 10 cm",
      "materialsText": "Bagun Antidesgarro y Anti-UV, Hilo Nylon Poliamida, Base Cordura Negra",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso con cierres reforzados, base con protección extra de Cordura Negra y dos bolsillos en el interior. Pensado para la ciudad o viajes cortos.",
      "imageUrl": "./img/products/mini2.jpg",
      "salePrice": 30000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Sin desglose en Excel (editable)",
      "builtin": true,
      "items": []
    },
    {
      "id": "QW-002",
      "cat": "Bolsos y Petates",
      "name": "Petate Quewar 20L",
      "capacity": "20L",
      "measures": "38 cm x 23 cm x 23 cm",
      "materialsText": "PVC Antidesgarro y Anti-UV, Hilo Nylon Poliamida",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso con cierres reforzados de 10mm. Pensado para la ciudad o viajes cortos de hasta 1 día. No incluye tiras tipo mochila (se agregan a pedido).",
      "imageUrl": "./img/products/20l.jpg",
      "salePrice": 45000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Bolsos y Petates",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-B01",
          "qty": 0.5
        },
        {
          "insumoId": "INS-B03",
          "qty": 2.74
        },
        {
          "insumoId": "INS-B04",
          "qty": 4.0
        },
        {
          "insumoId": "INS-B07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B10",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-003",
      "cat": "Bolsos y Petates",
      "name": "Petate Quewar 40L",
      "capacity": "40L",
      "measures": "48 cm x 28 cm x 28 cm",
      "materialsText": "PVC Antidesgarro y Anti-UV, Hilo Nylon Poliamida, Base Cordura Negra",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso con cierres reforzados de 10mm y base con protección extra de Cordura Negra. Pensado para viajes cortos de hasta 3 días. Tiras tipo mochila opcionales a pedido.",
      "imageUrl": "./img/products/40L2.jpg",
      "salePrice": 65000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Bolsos y Petates",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-B01",
          "qty": 0.64
        },
        {
          "insumoId": "INS-B02",
          "qty": 0.2015
        },
        {
          "insumoId": "INS-B03",
          "qty": 7.0
        },
        {
          "insumoId": "INS-B04",
          "qty": 4.0
        },
        {
          "insumoId": "INS-B07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B10",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B11",
          "qty": 4.0
        }
      ]
    },
    {
      "id": "QW-004",
      "cat": "Bolsos y Petates",
      "name": "Petate Quewar 60L",
      "capacity": "60L",
      "measures": "58 cm x 30 cm x 30 cm",
      "materialsText": "PVC Antidesgarro y Anti-UV, Hilo Nylon Poliamida, Base Cordura Negra",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso con cierres reforzados de 10mm y base de Cordura Negra. Ideal para viajes de hasta 4/5 días. Tiras tipo mochila opcionales a pedido.",
      "imageUrl": "./img/products/60L.webp",
      "salePrice": 70000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Bolsos y Petates",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-B01",
          "qty": 0.64
        },
        {
          "insumoId": "INS-B02",
          "qty": 0.26
        },
        {
          "insumoId": "INS-B03",
          "qty": 7.0
        },
        {
          "insumoId": "INS-B04",
          "qty": 4.0
        },
        {
          "insumoId": "INS-B07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B10",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B11",
          "qty": 4.0
        }
      ]
    },
    {
      "id": "QW-005",
      "cat": "Bolsos y Petates",
      "name": "Petate Quewar 80L",
      "capacity": "80L",
      "measures": "60 cm x 40 cm x 40 cm",
      "materialsText": "PVC Antidesgarro y Anti-UV, Hilo Nylon Poliamida, Base Cordura Negra",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso con cierres reforzados de 10mm y base de Cordura Negra. Pensado para viajes de hasta 6/7 días. Tiras tipo mochila opcionales a pedido.",
      "imageUrl": "./img/products/80L.jpg",
      "salePrice": 75000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Bolsos y Petates",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-B01",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B02",
          "qty": 0.25
        },
        {
          "insumoId": "INS-B03",
          "qty": 10.0
        },
        {
          "insumoId": "INS-B04",
          "qty": 6.0
        },
        {
          "insumoId": "INS-B07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 1.2
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B10",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B11",
          "qty": 4.0
        }
      ]
    },
    {
      "id": "QW-006",
      "cat": "Bolsos y Petates",
      "name": "Petate Quewar 110L",
      "capacity": "110L",
      "measures": "80 cm x 40 cm x 40 cm",
      "materialsText": "PVC Antidesgarro y Anti-UV, Hilo Nylon Poliamida, Base Cordura Negra",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso con cierres reforzados de 10mm y base de Cordura Negra. Pensado para viajes de hasta 10 días. Tiras tipo mochila opcionales a pedido.",
      "imageUrl": "./img/products/110.jpg",
      "salePrice": 85000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Bolsos y Petates",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-B01",
          "qty": 1.25
        },
        {
          "insumoId": "INS-B02",
          "qty": 0.35
        },
        {
          "insumoId": "INS-B03",
          "qty": 10.64
        },
        {
          "insumoId": "INS-B04",
          "qty": 6.0
        },
        {
          "insumoId": "INS-B05",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B07",
          "qty": 0.533333
        },
        {
          "insumoId": "INS-B08",
          "qty": 1.2
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B10",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-007",
      "cat": "Bolsos y Petates",
      "name": "Petate Quewar 130L",
      "capacity": "130L",
      "measures": "85 cm x 43 cm x 43 cm",
      "materialsText": "PVC Antidesgarro y Anti-UV, Hilo Nylon Poliamida, Base Cordura Negra",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso con cierres reforzados de 10mm y base de Cordura Negra. Pensado para viajes de hasta 13 días. Tiras tipo mochila opcionales a pedido.",
      "imageUrl": "./img/products/140.jpg",
      "salePrice": 90000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Bolsos y Petates",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-B01",
          "qty": 1.3
        },
        {
          "insumoId": "INS-B02",
          "qty": 0.35
        },
        {
          "insumoId": "INS-B03",
          "qty": 9.42
        },
        {
          "insumoId": "INS-B04",
          "qty": 6.0
        },
        {
          "insumoId": "INS-B05",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 1.4
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B10",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-008",
      "cat": "Bolsos y Petates",
      "name": "Petate Quewar 160L",
      "capacity": "160L",
      "measures": "80 cm x 51 cm x 51 cm",
      "materialsText": "PVC Antidesgarro y Anti-UV, Hilo Nylon Poliamida, Base Cordura Negra",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso con cierres reforzados de 10mm y base de Cordura Negra. Pensado para viajes de hasta 15 días. Tiras tipo mochila opcionales a pedido.",
      "imageUrl": "./img/products/160.jpg",
      "salePrice": 100000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Bolsos y Petates",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-B01",
          "qty": 1.538462
        },
        {
          "insumoId": "INS-B02",
          "qty": 0.35
        },
        {
          "insumoId": "INS-B03",
          "qty": 13.099415
        },
        {
          "insumoId": "INS-B04",
          "qty": 4.714286
        },
        {
          "insumoId": "INS-B05",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 1.416667
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B10",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-009",
      "cat": "Bolsos y Petates",
      "name": "Petate Quewar 200L",
      "capacity": "200L",
      "measures": "94 cm x 53 cm x 53 cm",
      "materialsText": "PVC Antidesgarro y Anti-UV, Hilo Nylon Poliamida, Base Cordura Negra",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso con cierres reforzados de 10mm y base de Cordura Negra. Pensado para viajes de hasta 20 días. Tiras tipo mochila opcionales a pedido.",
      "imageUrl": "./img/products/180.jpg",
      "salePrice": 110000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Bolsos y Petates",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-B01",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B02",
          "qty": 0.5
        },
        {
          "insumoId": "INS-B03",
          "qty": 16.0
        },
        {
          "insumoId": "INS-B04",
          "qty": 6.0
        },
        {
          "insumoId": "INS-B05",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 1.2
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B10",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-010",
      "cat": "Bolsos y Petates",
      "name": "Mega Quewar 1100L (Para Camionetas)",
      "capacity": "1100L",
      "measures": "1.5 m x 1 m x 0.70 m",
      "materialsText": "PVC Antidesgarro y Anti-UV, Hilo Nylon Poliamida",
      "colorsText": "Rojo, Negro, Naranja, Verde Oscuro, Azul, Gris (tiras azules o verde manzana), Amarillo (14 colores disponibles a costo extra)",
      "description": "Bolso para cajas de camionetas con cierres reforzados de 10mm pensado para llevar equipajes. Tela impermeable (costuras no impermeables).",
      "imageUrl": "./img/products/1100L.jpg",
      "salePrice": 170000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Bolsos y Petates",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-B01",
          "qty": 5.0
        },
        {
          "insumoId": "INS-B04",
          "qty": 10.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 1.5
        },
        {
          "insumoId": "INS-B09",
          "qty": 4.4
        },
        {
          "insumoId": "INS-B10",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B12",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-011",
      "cat": "Mochilas",
      "name": "Mochila K1 20L",
      "capacity": "20L",
      "measures": "40 cm x 25 cm x 15 cm",
      "materialsText": "PVC Antidesgarro y Trucker Anti-UV, Hilo Nylon Poliamida",
      "colorsText": "Rojo, Negro, Naranja, Verde Oscuro, Azul, Gris y colores especiales a pedido (14 colores disponibles)",
      "description": "Mochila ultra resistente con dos bolsillos (uno interior y otro exterior).",
      "imageUrl": "./img/products/k220l.jpg",
      "salePrice": 65000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · K2 20L",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-M01",
          "qty": 0.066667
        },
        {
          "insumoId": "INS-M02",
          "qty": 0.324047
        },
        {
          "insumoId": "INS-M03",
          "qty": 0.1428
        },
        {
          "insumoId": "INS-M04",
          "qty": 0.016666
        },
        {
          "insumoId": "INS-M05",
          "qty": 0.251468
        },
        {
          "insumoId": "INS-M06",
          "qty": 0.066668
        },
        {
          "insumoId": "INS-M07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-M08",
          "qty": 2.0
        },
        {
          "insumoId": "INS-M09",
          "qty": 4.0
        },
        {
          "insumoId": "INS-M10",
          "qty": 1.0
        },
        {
          "insumoId": "INS-M11",
          "qty": 1.0
        },
        {
          "insumoId": "INS-M12",
          "qty": 0.25
        },
        {
          "insumoId": "INS-M13",
          "qty": 2.0
        },
        {
          "insumoId": "INS-M14",
          "qty": 2.0
        },
        {
          "insumoId": "INS-M15",
          "qty": 4.5
        },
        {
          "insumoId": "INS-M16",
          "qty": 0.053334
        },
        {
          "insumoId": "INS-M17",
          "qty": 0.1
        }
      ]
    },
    {
      "id": "QW-012",
      "cat": "Mochilas",
      "name": "Mochila K2 30L",
      "capacity": "30L",
      "measures": "50 cm x 30 cm x 15 cm",
      "materialsText": "PVC Antidesgarro y Trucker Anti-UV, Hilo Nylon Poliamida",
      "colorsText": "Rojo, Negro, Naranja, Verde Oscuro, Azul, Gris y colores especiales a pedido (14 colores disponibles)",
      "description": "Mochila ultra resistente de mayor capacidad con dos bolsillos (uno interior y otro exterior).",
      "imageUrl": "./img/products/mochiK2.jpg",
      "salePrice": 75000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · K2 40L",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-M01",
          "qty": 0.1
        },
        {
          "insumoId": "INS-M02",
          "qty": 0.41467
        },
        {
          "insumoId": "INS-M03",
          "qty": 0.1
        },
        {
          "insumoId": "INS-M04",
          "qty": 0.016666
        },
        {
          "insumoId": "INS-M05",
          "qty": 0.4
        },
        {
          "insumoId": "INS-M06",
          "qty": 0.1
        },
        {
          "insumoId": "INS-M07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-M08",
          "qty": 2.0
        },
        {
          "insumoId": "INS-M09",
          "qty": 4.0
        },
        {
          "insumoId": "INS-M10",
          "qty": 1.0
        },
        {
          "insumoId": "INS-M11",
          "qty": 1.0
        },
        {
          "insumoId": "INS-M12",
          "qty": 0.3
        },
        {
          "insumoId": "INS-M13",
          "qty": 2.0
        },
        {
          "insumoId": "INS-M14",
          "qty": 2.0
        },
        {
          "insumoId": "INS-M15",
          "qty": 4.5
        },
        {
          "insumoId": "INS-M16",
          "qty": 0.053334
        },
        {
          "insumoId": "INS-M17",
          "qty": 0.15
        }
      ]
    },
    {
      "id": "QW-013",
      "cat": "Mochilas",
      "name": "Mochila Inka 10L+5",
      "capacity": "10L+5",
      "measures": "50 cm x 25 cm x 15 cm",
      "materialsText": "Bagun y Trucker, Hilo Nylon Poliamida",
      "colorsText": "Blanco, Rojo, Negro, Naranja, Verde, Azul, Gris y colores especiales a pedido (14 colores disponibles)",
      "description": "Mochila con 1 bolsillo interior y tiras exteriores de compresión para achicar.",
      "imageUrl": "./img/products/INKA10.jpg",
      "salePrice": 75000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Ref. Excel · Back Pack 12L",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-BP01",
          "qty": 1
        },
        {
          "insumoId": "INS-BP02",
          "qty": 1
        },
        {
          "insumoId": "INS-BP03",
          "qty": 1
        },
        {
          "insumoId": "INS-BP04",
          "qty": 1
        },
        {
          "insumoId": "INS-BP05",
          "qty": 1
        },
        {
          "insumoId": "INS-BP06",
          "qty": 1
        },
        {
          "insumoId": "INS-BP07",
          "qty": 1
        },
        {
          "insumoId": "INS-BP08",
          "qty": 1
        },
        {
          "insumoId": "INS-BP09",
          "qty": 1
        }
      ]
    },
    {
      "id": "QW-014",
      "cat": "Mochilas",
      "name": "Mochila Inka 20L+5",
      "capacity": "20L+5",
      "measures": "50 cm x 25 cm x 25 cm",
      "materialsText": "Bagun y Trucker, Hilo Nylon Poliamida",
      "colorsText": "Blanco, Rojo, Negro, Naranja, Verde, Azul, Gris y colores especiales a pedido (14 colores disponibles)",
      "description": "Mochila con 1 bolsillo interior y tiras exteriores de compresión para achicar.",
      "imageUrl": "./img/products/inka20resized.jpg",
      "salePrice": 80000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Sin desglose en Excel (editable)",
      "builtin": true,
      "items": []
    },
    {
      "id": "QW-015",
      "cat": "Mochilas",
      "name": "Mochila Inka 30L+5",
      "capacity": "30L+5",
      "measures": "50 cm x 30 cm x 30 cm",
      "materialsText": "Bagun y Trucker, Hilo Nylon Poliamida",
      "colorsText": "Blanco, Rojo, Negro, Naranja, Verde, Azul, Gris y colores especiales a pedido (14 colores disponibles)",
      "description": "Mochila con 1 bolsillo interior y tiras exteriores de compresión para achicar.",
      "imageUrl": "./img/products/inka25.jpg",
      "salePrice": 85000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Sin desglose en Excel (editable)",
      "builtin": true,
      "items": []
    },
    {
      "id": "QW-016",
      "cat": "Accesorios y Complementos",
      "name": "Botiquín Mini",
      "capacity": "Mini",
      "measures": "17 cm x 13 cm x 3 cm",
      "materialsText": "Cordura / PVC Antidesgarro y Hilo Nylon Poliamida",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Botiquín compacto ideal para salidas diarias o mochilas chicas.",
      "imageUrl": "./img/products/boti.jpg",
      "salePrice": 18000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Botiquin",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-T02",
          "qty": 0.04
        },
        {
          "insumoId": "INS-T03",
          "qty": 0.04
        },
        {
          "insumoId": "INS-T04",
          "qty": 0.2
        },
        {
          "insumoId": "INS-T05",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T06",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 0.2
        },
        {
          "insumoId": "INS-B09",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-017",
      "cat": "Accesorios y Complementos",
      "name": "Botiquín Mediano",
      "capacity": "Mediano",
      "measures": "19 cm x 14 cm x 9 cm",
      "materialsText": "Cordura / PVC Antidesgarro y Hilo Nylon Poliamida",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Botiquín tamaño intermedio para excursiones y viajes cortos.",
      "imageUrl": "./img/products/boti.jpg",
      "salePrice": 25000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Botiquin",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-T02",
          "qty": 0.07
        },
        {
          "insumoId": "INS-T03",
          "qty": 0.07
        },
        {
          "insumoId": "INS-T04",
          "qty": 0.5
        },
        {
          "insumoId": "INS-T05",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T06",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 0.2
        },
        {
          "insumoId": "INS-B09",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-018",
      "cat": "Accesorios y Complementos",
      "name": "Botiquín Large",
      "capacity": "Large",
      "measures": "25 cm x 20 cm x 10 cm",
      "materialsText": "Cordura / PVC Antidesgarro y Hilo Nylon Poliamida",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Botiquín amplio para expediciones, vehículos o grupos.",
      "imageUrl": "./img/products/boti.jpg",
      "salePrice": 30000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Botiquin",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-T02",
          "qty": 0.1
        },
        {
          "insumoId": "INS-T03",
          "qty": 0.05
        },
        {
          "insumoId": "INS-T04",
          "qty": 0.6
        },
        {
          "insumoId": "INS-T05",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T06",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T07",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 0.4
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        }
      ]
    },
    {
      "id": "QW-019",
      "cat": "Accesorios y Complementos",
      "name": "Botiquín Mega",
      "capacity": "Mega",
      "measures": "40 cm x 30 cm x 15 cm",
      "materialsText": "Cordura / PVC Antidesgarro y Hilo Nylon Poliamida",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Botiquín de gran capacidad para campamentos base, camionetas o rescates.",
      "imageUrl": "./img/products/boti.jpg",
      "salePrice": 40000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Desglose Excel · Botiquin",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-T02",
          "qty": 0.12
        },
        {
          "insumoId": "INS-T03",
          "qty": 0.1
        },
        {
          "insumoId": "INS-T04",
          "qty": 0.7
        },
        {
          "insumoId": "INS-T05",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T06",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T07",
          "qty": 2.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 0.4
        },
        {
          "insumoId": "INS-B09",
          "qty": 2.0
        }
      ]
    },
    {
      "id": "QW-020",
      "cat": "Accesorios y Complementos",
      "name": "Morrales",
      "capacity": "Estándar",
      "measures": "19 cm x 23 cm x 7 cm",
      "materialsText": "Cordura",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Morral liviano hecho en Cordura con tres bolsillos (uno exterior con cierre y dos interiores sin cierre).",
      "imageUrl": "./img/products/morral.jpg",
      "salePrice": 35000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Ref. Excel · Base K1 20L (editable)",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-M01",
          "qty": 0.066667
        },
        {
          "insumoId": "INS-M02",
          "qty": 0.324047
        },
        {
          "insumoId": "INS-M03",
          "qty": 0.1428
        },
        {
          "insumoId": "INS-M04",
          "qty": 0.016666
        },
        {
          "insumoId": "INS-M05",
          "qty": 0.251468
        },
        {
          "insumoId": "INS-M06",
          "qty": 0.066668
        },
        {
          "insumoId": "INS-M07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-M08",
          "qty": 2.0
        },
        {
          "insumoId": "INS-M09",
          "qty": 4.0
        },
        {
          "insumoId": "INS-M10",
          "qty": 1.0
        },
        {
          "insumoId": "INS-M11",
          "qty": 1.0
        },
        {
          "insumoId": "INS-M12",
          "qty": 0.25
        },
        {
          "insumoId": "INS-M13",
          "qty": 2.0
        },
        {
          "insumoId": "INS-M14",
          "qty": 2.0
        },
        {
          "insumoId": "INS-M15",
          "qty": 4.5
        },
        {
          "insumoId": "INS-M16",
          "qty": 0.053334
        },
        {
          "insumoId": "INS-M17",
          "qty": 0.1
        }
      ]
    },
    {
      "id": "QW-021",
      "cat": "Accesorios y Complementos",
      "name": "Organizadores",
      "capacity": "Estándar (a medida a pedido)",
      "measures": "25 cm x 15 cm x 8 cm",
      "materialsText": "Cordura / Bagun",
      "colorsText": "Interior naranja + 14 colores exteriores disponibles",
      "description": "Organizador con interior naranja para encontrar mejor las cosas y 5 separadores interiores (2 con cierre). Consultar por medidas especiales a pedido.",
      "imageUrl": "./img/products/nece.jpg",
      "salePrice": 30000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Ref. Excel · Base Botiquín Mini (editable)",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-T02",
          "qty": 0.04
        },
        {
          "insumoId": "INS-T03",
          "qty": 0.04
        },
        {
          "insumoId": "INS-T04",
          "qty": 0.2
        },
        {
          "insumoId": "INS-T05",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T06",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 0.2
        },
        {
          "insumoId": "INS-B09",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-022",
      "cat": "Accesorios y Complementos",
      "name": "Materas y Yerberas",
      "capacity": "Set completo",
      "measures": "Estándar para termo y yerbera",
      "materialsText": "Cordura / PVC Antidesgarro",
      "colorsText": "14 colores disponibles (combinables a costo extra)",
      "description": "Bolso para termo y yerberas por separado (se pueden usar juntas o por separado según prefieras).",
      "imageUrl": "./img/products/yerba.jpeg",
      "salePrice": 44000.0,
      "isQuote": false,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Ref. Excel · Base Botiquín Mediano (editable)",
      "builtin": true,
      "items": [
        {
          "insumoId": "INS-T02",
          "qty": 0.07
        },
        {
          "insumoId": "INS-T03",
          "qty": 0.07
        },
        {
          "insumoId": "INS-T04",
          "qty": 0.5
        },
        {
          "insumoId": "INS-T05",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T06",
          "qty": 1.0
        },
        {
          "insumoId": "INS-T07",
          "qty": 1.0
        },
        {
          "insumoId": "INS-B08",
          "qty": 0.2
        },
        {
          "insumoId": "INS-B09",
          "qty": 1.0
        }
      ]
    },
    {
      "id": "QW-023",
      "cat": "A Pedido",
      "name": "Fundas o Trabajos Especiales",
      "capacity": "A medida",
      "measures": "Personalizada según pedido",
      "materialsText": "PVC Antidesgarro, Bagun, Cordura, Hilo Nylon Poliamida",
      "colorsText": "14 colores disponibles y combinaciones a pedido",
      "description": "Trabajos a medida según complejidad (fundas, bolsos especiales). Consultar cotización y plazos.",
      "imageUrl": "./img/products/fundas.jpg",
      "salePrice": 0,
      "isQuote": true,
      "rinde": 1,
      "extras": 0,
      "markupPct": 150,
      "sourceNote": "Sin desglose en Excel (editable)",
      "builtin": true,
      "items": []
    }
  ]
};

  // Categories
  const INSUMO_CATS = ['Todas', 'Telas y Lonas', 'Cintas y Terminaciones', 'Cierres', 'Herrajes y Avíos', 'Marca e Identidad', 'Otros'];
  const PROD_CATS = ['Todas', 'Bolsos y Petates', 'Mochilas', 'Accesorios y Complementos', 'A Pedido', 'Mis productos'];
  const EXPENSE_CATS = ['Taller y Alquiler', 'Insumos generales', 'Marketing y Ads', 'Servicios e Impuestos', 'Flete y Logística', 'Otros'];

  const SECTION_LABELS = {
    'pedidos': 'Pedidos · Nuevo registro',
    'calendario': 'Calendario interno de entregas',
    'mis-pedidos': 'Mis Pedidos · Seguimiento',
    'productos': 'Productos y Costos',
    'stock': 'Stock de Productos',
    'insumos': 'Insumos y Materias Primas',
    'produccion': 'Producción y Compras',
    'finanzas': 'Finanzas y Rentabilidad'
  };

  // App State
  let state = createDefaultState();

  // Ephemeral UI State
  const ui = {
    activeTab: 'pedidos',
    insQuery: '',
    insCat: 'Todas',
    insSort: 'asc', // 'asc' | 'desc'
    editingInsumoId: null,
    prodQuery: '',
    prodCat: 'Todas',
    expandedProdId: null,
    stockQuery: '',
    stockSortBy: 'qty',   // 'qty' | 'alpha'
    stockSortDir: 'desc', // 'asc' | 'desc'
    ordFilter: 'Todos',
    ordQuery: '',
    editingOrderId: null,
    draftOrder: createEmptyDraft(),
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    calSelectedDate: null,
    checkedPendingIds: new Set(),
    finMonth: currentMonthStr(),
    syncStatus: HAS_REMOTE_BACKEND ? 'loading' : 'local',
    lastSavedAt: null,
    driveFolderUrl: '',
    stateRevision: ''
  };

  let saveTimer = null;
  let saveInProgress = false;
  let saveQueued = false;

  function createDefaultState() {
    return {
      version: 1,
      insumos: structuredClone(SEED.insumos),
      products: structuredClone(SEED.products),
      stock: [],
      orders: [],
      expenses: [],
      fixedConfig: {
        monthlyFixed: 0,
        monthlyUnits: 20
      }
    };
  }

  function todayStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function currentMonthStr() {
    return todayStr(0).slice(0, 7);
  }

  function createEmptyDraft() {
    const firstProd = (typeof state !== 'undefined' && state && Array.isArray(state.products))
      ? state.products[0]
      : SEED.products[0];
    return {
      cliente: '',
      whatsapp: '',
      fechaEntrega: todayStr(14),
      notas: '',
      envio: 0,
      adelanto: 0,
      items: [{
        productId: firstProd ? firstProd.id : '__custom__',
        name: firstProd ? firstProd.name : '',
        qty: 1,
        unitPrice: firstProd ? firstProd.salePrice : 0,
        colorNota: ''
      }]
    };
  }

  function createEmptyOrderItem() {
    const firstProd = state.products[0];
    return {
      productId: firstProd ? firstProd.id : '__custom__',
      name: firstProd ? firstProd.name : '',
      qty: 1,
      unitPrice: firstProd ? firstProd.salePrice : 0,
      colorNota: ''
    };
  }

  // Utilities
  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtMoney(n, decimals = 0) {
    const val = Number(n || 0);
    return '$' + val.toLocaleString('es-AR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function fmtDateAr(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || 'Sin fecha';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  function fmtMonthLabel(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
    const [y, m] = ym.split('-');
    const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    return `${months[Number(m) - 1] || m} ${y}`;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function updateSyncPill(status, text) {
    ui.syncStatus = status;
    const pill = document.getElementById('syncPill');
    pill.className = 'sync-pill ' + (status === 'ok' ? 'ok' : status === 'saving' ? 'saving' : status === 'err' ? 'err' : '');
    pill.textContent = text;
  }

  function setAuthMode(mode) {
    document.getElementById('authLoading').hidden = true;
    document.getElementById('authLoginForm').hidden = mode !== 'login';
    document.getElementById('authSetupForm').hidden = mode !== 'setup';
  }

  function setAuthError(message) {
    const errorEl = document.getElementById('authError');
    errorEl.textContent = message || '';
    errorEl.hidden = !message;
  }

  async function enterAuthenticatedApp(session) {
    if (!session || !session.token || !session.user || !['admin', 'pedidos'].includes(session.user.role)) {
      throw new Error('El servidor devolvió una sesión no válida.');
    }

    authToken = session.token;
    currentUser = session.user;
    try {
      await loadInitialState();
    } catch (error) {
      authToken = '';
      currentUser = null;
      sessionStorage.removeItem(AUTH_TOKEN_KEY);
      throw error;
    }

    sessionStorage.setItem(AUTH_TOKEN_KEY, authToken);
    const isAdmin = currentUser.role === 'admin';
    document.getElementById('userLabel').textContent =
      `${currentUser.firstName} ${currentUser.lastName} · ${isAdmin ? 'Administrador' : 'Gestión de pedidos'}`;
    document.getElementById('userProfile').hidden = false;
    document.getElementById('btnHamMenu').hidden = !isAdmin;
    document.getElementById('btnManageUsers').hidden = true;
    document.getElementById('btnDrive').hidden = !isAdmin;
    document.getElementById('authScreen').hidden = true;
    document.body.classList.remove('auth-locked');
  }

  async function enterDemoApp() {
    currentUser = { firstName: 'Modo', lastName: 'demostración', role: 'admin' };
    await loadInitialState();
    document.getElementById('userProfile').hidden = true;
    document.getElementById('btnManageUsers').hidden = true;
    document.getElementById('btnDrive').hidden = true;
    document.getElementById('authScreen').hidden = true;
    document.body.classList.remove('auth-locked');
  }

  async function initializeAuthentication() {
    if (DEMO_MODE) {
      try {
        await enterDemoApp();
      } catch (error) {
        console.error('No se pudo iniciar la demostración local:', error);
        setAuthMode('login');
        document.getElementById('authLoginForm').hidden = true;
        setAuthError(error.message || 'No se pudo iniciar la demostración local.');
      }
      return;
    }

    const loginForm = document.getElementById('authLoginForm');
    const setupForm = document.getElementById('authSetupForm');

    loginForm.addEventListener('submit', async event => {
      event.preventDefault();
      setAuthError('');
      const submit = loginForm.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        const session = await callAppsScript(
          'login',
          document.getElementById('loginEmail').value,
          document.getElementById('loginPassword').value
        );
        await enterAuthenticatedApp(session);
      } catch (error) {
        console.error('Error de inicio de sesión:', error);
        setAuthError(error.message || 'No se pudo iniciar sesión.');
      } finally {
        document.getElementById('loginPassword').value = '';
        submit.disabled = false;
      }
    });

    setupForm.addEventListener('submit', async event => {
      event.preventDefault();
      setAuthError('');
      const submit = setupForm.querySelector('[type="submit"]');
      submit.disabled = true;
      const userData = {
        firstName: document.getElementById('setupFirstName').value,
        lastName: document.getElementById('setupLastName').value,
        email: document.getElementById('setupEmail').value,
        password: document.getElementById('setupPassword').value,
        role: 'admin'
      };
      try {
        const session = await callAppsScript(
          'setupFirstAdmin',
          document.getElementById('setupKey').value,
          userData
        );
        await enterAuthenticatedApp(session);
      } catch (error) {
        console.error('Error al crear el administrador inicial:', error);
        setAuthError(error.message || 'No se pudo crear el administrador.');
      } finally {
        document.getElementById('setupKey').value = '';
        document.getElementById('setupPassword').value = '';
        submit.disabled = false;
      }
    });

    document.getElementById('btnLogout').addEventListener('click', async () => {
      try {
        await callAppsScript('logout', authToken);
      } catch (error) {
        console.error('Error al cerrar la sesión en el servidor:', error);
      } finally {
        sessionStorage.removeItem(AUTH_TOKEN_KEY);
        window.location.reload();
      }
    });

    document.getElementById('btnManageUsers').addEventListener('click', openUsersModal);
    document.getElementById('createUserForm').addEventListener('submit', async event => {
      event.preventDefault();
      if (!currentUser || currentUser.role !== 'admin') return;
      const form = event.currentTarget;
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        await callAppsScript('createUser', {
          firstName: document.getElementById('newUserFirstName').value,
          lastName: document.getElementById('newUserLastName').value,
          email: document.getElementById('newUserEmail').value,
          password: document.getElementById('newUserPassword').value,
          role: document.getElementById('newUserRole').value
        });
        form.reset();
        await renderUsersList();
        showToast('Usuario creado correctamente.');
      } catch (error) {
        console.error('Error al crear el usuario:', error);
        showToast(error.message || 'No se pudo crear el usuario.');
      } finally {
        submit.disabled = false;
      }
    });

    if (!HAS_REMOTE_BACKEND) {
      setAuthMode('login');
      setAuthError('La conexión con Apps Script todavía no está configurada en js/config.js.');
      return;
    }

    const storedToken = sessionStorage.getItem(AUTH_TOKEN_KEY);
    if (storedToken) {
      try {
        const response = await callAppsScript('getCurrentUser', storedToken);
        await enterAuthenticatedApp({ token: storedToken, user: response.user });
        return;
      } catch (error) {
        console.error('La sesión guardada ya no es válida:', error);
        sessionStorage.removeItem(AUTH_TOKEN_KEY);
      }
    }

    try {
      const status = await callAppsScript('getAuthStatus');
      setAuthError('');
      setAuthMode(status.setupRequired ? 'setup' : 'login');
    } catch (error) {
      console.error('No se pudo comprobar el estado de autenticación:', error);
      setAuthMode('login');
      setAuthError(error.message || 'No se pudo conectar con Apps Script.');
    }
  }

  // Calculations
  function getInsumoMap() {
    const map = new Map();
    for (const ins of state.insumos) map.set(ins.id, ins);
    return map;
  }

  function getInsumoUnitCost(ins) {
    if (!ins || !ins.pkgQty) return 0;
    return Number(ins.pkgPrice || 0) / Number(ins.pkgQty || 1);
  }

  function getFixedPerUnit() {
    const monthly = Number(state.fixedConfig?.monthlyFixed || 0);
    const units = Math.max(1, Number(state.fixedConfig?.monthlyUnits || 1));
    return monthly / units;
  }

  function calcProductMetrics(prod) {
    const insMap = getInsumoMap();
    let insumosCost = 0;
    const lines = (prod.items || []).map(it => {
      const ins = insMap.get(it.insumoId);
      const unitCost = ins ? getInsumoUnitCost(ins) : 0;
      const sub = unitCost * Number(it.qty || 0);
      insumosCost += sub;
      return { ...it, insumo: ins, unitCost, subtotal: sub };
    });

    const rinde = Math.max(1, Number(prod.rinde || 1));
    const extras = Number(prod.extras || 0);
    const fixedShare = getFixedPerUnit() * rinde;
    const batchTotal = insumosCost + extras + fixedShare;
    const unitTotalCost = batchTotal / rinde;
    const salePrice = prod.isQuote ? 0 : Number(prod.salePrice || 0);
    const markupPct = Number(prod.markupPct ?? 150);
    const suggestedPrice = Math.round((unitTotalCost * (1 + markupPct / 100)) / 100) * 100;
    const profitUnit = salePrice > 0 ? (salePrice - unitTotalCost) : 0;
    const realMarginPct = salePrice > 0 ? (profitUnit / salePrice) * 100 : 0;

    return {
      lines,
      insumosCost,
      rinde,
      extras,
      fixedShare,
      batchTotal,
      unitTotalCost,
      salePrice,
      markupPct,
      suggestedPrice,
      profitUnit,
      realMarginPct
    };
  }

  function calcOrderInsumosCost(order) {
    const prodMap = new Map(state.products.map(p => [p.id, p]));
    let totalCost = 0;
    for (const it of (order.items || [])) {
      const p = prodMap.get(it.productId);
      if (p) {
        const m = calcProductMetrics(p);
        totalCost += (m.insumosCost / m.rinde) * Number(it.qty || 0);
      }
    }
    return totalCost;
  }

  // Persistence (authenticated Apps Script backend)
  function persistState(immediate = false) {
    if (DEMO_MODE) {
      clearTimeout(saveTimer);
      const saveDemoState = () => {
        try {
          localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
          updateSyncPill('local', '🧪 Demo local · guardada en este navegador');
        } catch (error) {
          console.error('Error al guardar los datos locales de la demostración:', error);
          updateSyncPill('err', '⚠️ Error al guardar la demo');
          showToast('No se pudieron guardar los cambios de la demo en este navegador.');
        }
      };

      if (immediate) saveDemoState();
      else saveTimer = setTimeout(saveDemoState, 700);
      return;
    }

    if (!HAS_REMOTE_BACKEND) {
      updateSyncPill('err', '⚠️ Configura Apps Script');
      return;
    }

    updateSyncPill('saving', '⏳ Guardando en Google Sheets...');
    clearTimeout(saveTimer);
    if (saveInProgress) {
      saveQueued = true;
      return;
    }

    const runSave = async () => {
      saveInProgress = true;
      saveQueued = false;
      try {
        const response = await callAppsScript('saveAppState', authToken, structuredClone(state), ui.stateRevision);
        if (!response || !response.ok) {
          throw new Error(response && response.error ? response.error : 'No se pudo guardar en Google Sheets.');
        }
        ui.stateRevision = response.revision || ui.stateRevision;
        ui.lastSavedAt = new Date();
        const hh = String(ui.lastSavedAt.getHours()).padStart(2, '0');
        const mm = String(ui.lastSavedAt.getMinutes()).padStart(2, '0');
        updateSyncPill('ok', `☁️ Google Sheets OK (${hh}:${mm})`);
      } catch (error) {
        console.error('Error al guardar en Google Sheets:', error);
        updateSyncPill('err', '⚠️ Error Google Sheets');
        showToast(error.message || 'No se pudo guardar en Google Sheets.');
      } finally {
        saveInProgress = false;
        if (saveQueued) {
          saveQueued = false;
          persistState(true);
        }
      }
    };

    if (immediate) runSave();
    else saveTimer = setTimeout(runSave, 700);
  }

  async function loadInitialState() {
    if (DEMO_MODE) {
      const savedDemoState = localStorage.getItem(DEMO_STORAGE_KEY);
      if (savedDemoState) {
        let parsedDemoState;
        try {
          parsedDemoState = JSON.parse(savedDemoState);
        } catch (error) {
          console.error('No se pudieron leer los datos locales de la demostración:', error);
          throw new Error('Los datos guardados de la demo están dañados. Borra los datos del sitio y vuelve a abrir el enlace.');
        }
        if (!parsedDemoState || typeof parsedDemoState !== 'object' || Array.isArray(parsedDemoState)) {
          throw new Error('Los datos guardados de la demo no tienen un formato válido.');
        }
        state = mergeDefaults(parsedDemoState, 'admin');
      } else {
        state = createDefaultState();
      }

      syncCheckedPending();
      renderAll();
      updateSyncPill('local', '🧪 Demo local · no sincroniza con Drive');
      return;
    }

    if (!HAS_REMOTE_BACKEND) {
      throw new Error('Configura primero la conexión segura con Apps Script.');
    }

    updateSyncPill('saving', '⏳ Leyendo Google Sheets...');
    let response = await callAppsScript('loadAppState', authToken);
    if (!response || !response.ok) {
      throw new Error(response && response.error ? response.error : 'No se pudo leer la base de datos de Google Sheets.');
    }

    ui.stateRevision = response.revision || '';
    if (response.folderUrl) ui.driveFolderUrl = response.folderUrl;
    if (response.exists && response.data) {
      state = mergeDefaults(response.data, currentUser.role);
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } else {
      let legacyState = null;
      try {
        const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && Array.isArray(parsed.products)) legacyState = parsed;
        }
      } catch (error) {
        console.error('No se pudo leer el respaldo local anterior:', error);
      }
      state = legacyState ? mergeDefaults(legacyState, 'admin') : createDefaultState();
      response = await callAppsScript('saveAppState', authToken, structuredClone(state), ui.stateRevision);
      if (!response || !response.ok) {
        throw new Error(response && response.error ? response.error : 'No se pudo inicializar la base de datos.');
      }
      ui.stateRevision = response.revision || '';
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    }

    syncCheckedPending();
    renderAll();
    updateSyncPill('ok', '☁️ Google Sheets conectados');
  }

  function mergeDefaults(loaded, role = currentUser && currentUser.role) {
    const isAdmin = role === 'admin';
    return {
      version: 1,
      insumos: isAdmin
        ? (Array.isArray(loaded.insumos) && loaded.insumos.length ? loaded.insumos : structuredClone(SEED.insumos))
        : [],
      products: Array.isArray(loaded.products) && loaded.products.length
        ? loaded.products
        : (isAdmin ? structuredClone(SEED.products) : []),
      stock: isAdmin && Array.isArray(loaded.stock) ? loaded.stock : [],
      orders: Array.isArray(loaded.orders) ? loaded.orders : [],
      expenses: isAdmin && Array.isArray(loaded.expenses) ? loaded.expenses : [],
      fixedConfig: isAdmin && loaded.fixedConfig
        ? loaded.fixedConfig
        : { monthlyFixed: 0, monthlyUnits: 20 }
    };
  }

  function syncCheckedPending() {
    const pendingIds = new Set(state.orders.filter(o => o.status !== 'entregado').map(o => o.id));
    if (ui.checkedPendingIds.size === 0) {
      ui.checkedPendingIds = pendingIds;
    } else {
      for (const id of [...ui.checkedPendingIds]) {
        if (!pendingIds.has(id)) ui.checkedPendingIds.delete(id);
      }
      for (const id of pendingIds) {
        if (!ui.checkedPendingIds.has(id)) ui.checkedPendingIds.add(id);
      }
    }
  }

  // Backup encoding (UTF-8 safe Base64)
  function encodeBackup(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return BACKUP_PREFIX + btoa(bin);
  }

  function decodeBackup(str) {
    const trimmed = String(str || '').trim();
    if (!trimmed.startsWith(BACKUP_PREFIX)) throw new Error('El texto no comienza con ' + BACKUP_PREFIX);
    const b64 = trimmed.slice(BACKUP_PREFIX.length);
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  }

  // Navigation (Bottom Bar + Hamburger Drawer)
  function openHamDrawer() {
    const drawer = document.getElementById('hamDrawer');
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    document.getElementById('btnHamMenu').setAttribute('aria-expanded', 'true');
  }

  function closeHamDrawer() {
    const drawer = document.getElementById('hamDrawer');
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    document.getElementById('btnHamMenu').setAttribute('aria-expanded', 'false');
  }

  document.getElementById('btnHamMenu').addEventListener('click', openHamDrawer);
  document.getElementById('btnCloseHam').addEventListener('click', closeHamDrawer);
  document.getElementById('hamBackdrop').addEventListener('click', closeHamDrawer);

  document.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
      closeHamDrawer();
    });
  });

  function switchTab(tab) {
    ui.activeTab = tab;
    const subEl = document.getElementById('activeSectionSub');
    if (subEl && SECTION_LABELS[tab]) {
      subEl.textContent = SECTION_LABELS[tab];
    }

    document.querySelectorAll('nav.tabs button').forEach(b => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    document.querySelectorAll('.ham-link').forEach(b => {
      b.classList.toggle('on', b.dataset.tab === tab);
    });

    document.querySelectorAll('section.tab-panel').forEach(sec => {
      sec.hidden = sec.id !== `tab-${tab}`;
    });

    renderTab(tab);
  }

  function renderAll() {
    renderTab(ui.activeTab);
  }

  function renderTab(tab) {
    if (tab === 'pedidos') renderPedidos();
    else if (tab === 'calendario') renderCalendario();
    else if (tab === 'mis-pedidos') renderMisPedidos();
    else if (tab === 'insumos') renderInsumos();
    else if (tab === 'productos') renderProductos();
    else if (tab === 'stock') renderStock();
    else if (tab === 'produccion') renderProduccion();
    else if (tab === 'finanzas') renderFinanzas();
  }

  // ==========================
  // SECCION: INSUMOS (EDITAR + ELIMINAR + ORDEN ALFABETICO CRECIENTE/DECRECIENTE)
  // ==========================
  function renderInsumos() {
    const sec = document.getElementById('tab-insumos');
    const zeroCount = state.insumos.filter(i => !i.pkgPrice || Number(i.pkgPrice) <= 0).length;
    const q = ui.insQuery.toLowerCase().trim();
    const dir = ui.insSort === 'desc' ? -1 : 1;

    const list = state.insumos
      .filter(i => {
        const catOk = ui.insCat === 'Todas' || i.cat === ui.insCat;
        const qOk = !q || i.name.toLowerCase().includes(q) || i.cat.toLowerCase().includes(q);
        return catOk && qOk;
      })
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' }) * dir);

    sec.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>Insumos y Materias Primas</h2>
          <p class="sub">${state.insumos.length} insumos cargados · ${zeroCount > 0 ? `<span class="warn-text">${zeroCount} sin precio base</span>` : `<span class="ok-text">Todos con precio</span>`}</p>
        </div>
      </div>

      <div class="bar">
        <input type="search" id="insSearch" placeholder="🔍 Buscar tela, cinta, cierre, hebilla..." value="${escHtml(ui.insQuery)}">
        <button type="button" class="btn red" id="btnNewInsumo">+ Nuevo insumo</button>
      </div>

      <div class="chips" style="align-items:center;">
        <span style="font-size:11.5px;font-weight:700;color:var(--muted);margin-right:2px;">Orden alfabético:</span>
        <button type="button" class="chip ${ui.insSort === 'asc' ? 'on' : ''}" data-ins-sort="asc">🔤 A → Z (Creciente)</button>
        <button type="button" class="chip ${ui.insSort === 'desc' ? 'on' : ''}" data-ins-sort="desc">🔤 Z → A (Decreciente)</button>
      </div>

      <div class="chips" id="insChips">
        ${INSUMO_CATS.map(c => `<button type="button" class="chip ${ui.insCat === c ? 'on' : ''}" data-cat="${escHtml(c)}">${escHtml(c)}</button>`).join('')}
      </div>

      <div id="insList">
        ${list.length === 0 ? `<div class="card"><p style="margin:0;color:var(--muted)">No se encontraron insumos con ese filtro.</p></div>` : list.map(renderInsumoCard).join('')}
      </div>
    `;

    const sInput = document.getElementById('insSearch');
    sInput.addEventListener('input', e => {
      ui.insQuery = e.target.value;
      const pos = sInput.selectionStart;
      renderInsumos();
      const el = document.getElementById('insSearch');
      el.focus();
      el.setSelectionRange(pos, pos);
    });

    document.getElementById('btnNewInsumo').addEventListener('click', openNewInsumoModal);

    sec.querySelectorAll('[data-ins-sort]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.insSort = btn.dataset.insSort;
        renderInsumos();
      });
    });

    document.querySelectorAll('#insChips .chip').forEach(ch => {
      ch.addEventListener('click', () => {
        ui.insCat = ch.dataset.cat;
        renderInsumos();
      });
    });

    sec.querySelectorAll('[data-edit-ins]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.editingInsumoId = (ui.editingInsumoId === btn.dataset.editIns) ? null : btn.dataset.editIns;
        renderInsumos();
      });
    });

    sec.querySelectorAll('[data-del-ins]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ins = state.insumos.find(x => x.id === btn.dataset.delIns);
        if (!ins) return;
        if (confirm(`¿Eliminar el insumo "${ins.name}"?`)) {
          state.insumos = state.insumos.filter(x => x.id !== ins.id);
          if (ui.editingInsumoId === ins.id) ui.editingInsumoId = null;
          persistState();
          renderInsumos();
          showToast('Insumo eliminado ✓');
        }
      });
    });

    sec.querySelectorAll('[data-save-ins]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.saveIns;
        const ins = state.insumos.find(x => x.id === id);
        if (!ins) return;
        const wrap = btn.closest('.inline-edit');
        const nameEl = wrap.querySelector('.ei-name');
        const qty = Math.max(0.0001, Number(wrap.querySelector('.ei-qty').value || 1));
        const price = Math.max(0, Number(wrap.querySelector('.ei-price').value || 0));
        const cat = wrap.querySelector('.ei-cat').value;
        const unitEl = wrap.querySelector('.ei-unit');
        if (nameEl && nameEl.value.trim()) ins.name = nameEl.value.trim();
        ins.pkgQty = qty;
        ins.pkgPrice = price;
        ins.cat = cat;
        if (unitEl) ins.unit = unitEl.value;
        ui.editingInsumoId = null;
        persistState();
        renderInsumos();
        showToast('Insumo actualizado ✓');
      });
    });

    sec.querySelectorAll('[data-cancel-ins]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.editingInsumoId = null;
        renderInsumos();
      });
    });
  }

  function renderInsumoCard(ins) {
    const unitCost = getInsumoUnitCost(ins);
    const hasPrice = Number(ins.pkgPrice) > 0;
    const isEditing = ui.editingInsumoId === ins.id;
    const unitLabel = ins.unit === 'm' ? 'metro' : 'unidad';

    return `
      <div class="card">
        <div class="item-head">
          <div>
            <h3 class="item-title">${escHtml(ins.name)}</h3>
            <span class="badge">${escHtml(ins.cat)}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn sec sm" data-edit-ins="${escHtml(ins.id)}" aria-label="Editar ${escHtml(ins.name)}">✏️ Editar</button>
            <button type="button" class="btn del sm" data-del-ins="${escHtml(ins.id)}" aria-label="Eliminar ${escHtml(ins.name)}">🗑️ Eliminar</button>
          </div>
        </div>
        <div class="kv-row">
          <div class="kv-cell">
            <small>Compra / Paquete</small>
            <b>${hasPrice ? `${fmtMoney(ins.pkgPrice)} · ${ins.pkgQty} ${escHtml(ins.unit)}` : `<span class="warn-text">Sin precio ($0)</span>`}</b>
          </div>
          <div class="kv-cell">
            <small>Costo por ${escHtml(unitLabel)}</small>
            <b class="${hasPrice ? 'ok-text' : ''}">${hasPrice ? fmtMoney(unitCost, unitCost < 100 ? 2 : 0) : '—'}</b>
          </div>
        </div>
        ${isEditing ? `
          <div class="inline-edit">
            <div style="margin-bottom:8px;">
              <label class="lbl">Nombre del insumo</label>
              <input type="text" class="ei-name" value="${escHtml(ins.name)}">
            </div>
            <div class="grid-3">
              <div>
                <label class="lbl">Cantidad que comprás</label>
                <input type="number" step="any" min="0.01" class="ei-qty" value="${ins.pkgQty}">
              </div>
              <div>
                <label class="lbl">Unidad</label>
                <select class="ei-unit">
                  <option value="m" ${ins.unit === 'm' ? 'selected' : ''}>Metro (m)</option>
                  <option value="u" ${ins.unit === 'u' ? 'selected' : ''}>Unidad (u)</option>
                </select>
              </div>
              <div>
                <label class="lbl">Precio pagado ($)</label>
                <input type="number" step="any" min="0" class="ei-price" value="${ins.pkgPrice}">
              </div>
            </div>
            <div style="margin-top:8px;">
              <label class="lbl">Categoría</label>
              <select class="ei-cat">
                ${INSUMO_CATS.filter(c => c !== 'Todas').map(c => `<option value="${escHtml(c)}" ${ins.cat === c ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}
              </select>
            </div>
            <div style="display:flex;gap:8px;margin-top:10px;">
              <button type="button" class="btn forest sm" data-save-ins="${escHtml(ins.id)}">💾 Guardar cambios</button>
              <button type="button" class="btn sec sm" data-cancel-ins="${escHtml(ins.id)}">Cancelar</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function openNewInsumoModal() {
    const body = document.getElementById('dlgInsumoBody');
    body.innerHTML = `
      <form id="frmNewInsumo" style="display:grid;gap:10px;">
        <div>
          <label class="lbl">Nombre del insumo</label>
          <input type="text" id="niName" required placeholder="Ej: Bagun Anti-UV Negro">
        </div>
        <div class="grid-2">
          <div>
            <label class="lbl">Categoría</label>
            <select id="niCat">
              ${INSUMO_CATS.filter(c => c !== 'Todas').map(c => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="lbl">Unidad de uso</label>
            <select id="niUnit">
              <option value="m">Metro (m)</option>
              <option value="u">Unidad (u)</option>
            </select>
          </div>
        </div>
        <div class="grid-2">
          <div>
            <label class="lbl">Tamaño paquete / rollo</label>
            <input type="number" step="any" min="0.01" id="niQty" value="1" required>
          </div>
          <div>
            <label class="lbl">Precio pagado ($)</label>
            <input type="number" step="any" min="0" id="niPrice" value="0" required>
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-top:6px;">
          <button type="submit" class="btn red" style="flex:1">Guardar insumo</button>
          <button type="button" class="btn sec" data-close="dlgInsumo">Cancelar</button>
        </div>
      </form>
    `;
    const dlg = document.getElementById('dlgInsumo');
    dlg.showModal();
    body.querySelector('[data-close]').addEventListener('click', () => dlg.close());
    document.getElementById('frmNewInsumo').addEventListener('submit', e => {
      e.preventDefault();
      const name = document.getElementById('niName').value.trim();
      if (!name) return;
      state.insumos.unshift({
        id: 'INS-U-' + Date.now(),
        name,
        cat: document.getElementById('niCat').value,
        unit: document.getElementById('niUnit').value,
        pkgQty: Math.max(0.0001, Number(document.getElementById('niQty').value || 1)),
        pkgPrice: Math.max(0, Number(document.getElementById('niPrice').value || 0)),
        builtin: false
      });
      dlg.close();
      persistState();
      renderInsumos();
      showToast('Nuevo insumo agregado ✓');
    });
  }

  // ==========================
  // SECCION: PRODUCTOS (COSTOS POR MODELO)
  // ==========================
  function renderProductos() {
    const sec = document.getElementById('tab-productos');
    const q = ui.prodQuery.toLowerCase().trim();
    const list = state.products.filter(p => {
      const catOk = ui.prodCat === 'Todas' || (ui.prodCat === 'Mis productos' ? !p.builtin : p.cat === ui.prodCat);
      const qOk = !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q);
      return catOk && qOk;
    });

    const fixedUnit = getFixedPerUnit();

    sec.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>Productos y Costos de Producción</h2>
          <p class="sub">${state.products.length} modelos Quewar </p>
        </div>
      </div>

      <div class="bar">
        <input type="search" id="prodSearch" placeholder="🔍 Buscar petate, mochila, botiquín, QW-..." value="${escHtml(ui.prodQuery)}">
        <button type="button" class="btn red" id="btnNewProd">+ Nuevo producto</button>
      </div>

      <div class="chips" id="prodChips">
        ${PROD_CATS.map(c => `<button type="button" class="chip ${ui.prodCat === c ? 'on' : ''}" data-cat="${escHtml(c)}">${escHtml(c)}</button>`).join('')}
      </div>

      <div id="prodList">
        ${list.map(renderProductCard).join('')}
      </div>
    `;

    const pInput = document.getElementById('prodSearch');
    pInput.addEventListener('input', e => {
      ui.prodQuery = e.target.value;
      const pos = pInput.selectionStart;
      renderProductos();
      const el = document.getElementById('prodSearch');
      el.focus();
      el.setSelectionRange(pos, pos);
    });

    document.getElementById('btnNewProd').addEventListener('click', openNewProductModal);
    document.querySelectorAll('#prodChips .chip').forEach(ch => {
      ch.addEventListener('click', () => {
        ui.prodCat = ch.dataset.cat;
        renderProductos();
      });
    });

    sec.querySelectorAll('[data-toggle-prod]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.expandedProdId = (ui.expandedProdId === btn.dataset.toggleProd) ? null : btn.dataset.toggleProd;
        renderProductos();
      });
    });

    if (ui.expandedProdId) {
      bindProductDetailEvents(sec, ui.expandedProdId);
    }
  }

  function renderProductCard(prod) {
    const m = calcProductMetrics(prod);
    const isExp = ui.expandedProdId === prod.id;
    const hasRecipe = (prod.items || []).length > 0;
    const badgeClass = prod.sourceNote && prod.sourceNote.includes('Desglose Excel') ? 'forest' : (hasRecipe ? 'amber' : 'red');

    return `
      <div class="card" id="pcard-${escHtml(prod.id)}">
        <div class="prod-top">
          <img class="prod-thumb" src="${escHtml(prod.imageUrl || './img/logo.png')}" alt="${escHtml(prod.name)}" onerror="this.src='./img/logo.png'">
          <div class="prod-meta">
            <div class="item-head">
              <div>
                <h3 class="item-title">${escHtml(prod.name)} <small style="color:var(--muted);font-weight:600">(${escHtml(prod.id)})</small></h3>
                <span class="badge">${escHtml(prod.cat)}</span>
                <span class="badge ${badgeClass}">${escHtml(prod.sourceNote || (hasRecipe ? 'Receta cargada' : 'Sin receta'))}</span>
              </div>
              <button type="button" class="btn ${isExp ? 'red' : 'sec'} sm" data-toggle-prod="${escHtml(prod.id)}">
                ${isExp ? '▲ Cerrar' : '✏️ Ver / Editar'}
              </button>
            </div>
            ${prod.measures ? `<div style="font-size:12px;color:var(--muted);margin-top:4px;">Medidas: ${escHtml(prod.measures)}</div>` : ''}
          </div>
        </div>

        <div class="kv-row">
          <div class="kv-cell">
            <small>Costo insumos</small>
            <b>${hasRecipe ? fmtMoney(m.insumosCost / m.rinde) : `<span class="warn-text">Sin desglose</span>`}</b>
          </div>
          <div class="kv-cell">
            <small>Costo total c/ fijos</small>
            <b>${fmtMoney(m.unitTotalCost)}</b>
          </div>
          <div class="kv-cell">
            <small>Precio venta</small>
            <b>${prod.isQuote ? `<span class="badge amber">A cotizar</span>` : fmtMoney(m.salePrice)}</b>
          </div>
          <div class="kv-cell">
            <small>Ganancia neta</small>
            <b class="${m.profitUnit > 0 ? 'ok-text' : ''}">${prod.isQuote ? '—' : fmtMoney(m.profitUnit)}</b>
          </div>
          <div class="kv-cell">
            <small>Margen real</small>
            <b>${prod.isQuote || m.salePrice <= 0 ? '—' : `${Math.round(m.realMarginPct)}%`}</b>
          </div>
        </div>

        ${isExp ? renderProductDetail(prod, m) : ''}
      </div>
    `;
  }

  function renderProductDetail(prod, m) {
    return `
      <div class="inline-edit" data-prod-editor="${escHtml(prod.id)}">
        <div class="grid-2" style="margin-bottom:10px;">
          <div>
            <label class="lbl">Nombre del producto</label>
            <input type="text" class="pe-name" value="${escHtml(prod.name)}">
          </div>
          <div>
            <label class="lbl">Categoría</label>
            <select class="pe-cat">
              ${PROD_CATS.filter(c => c !== 'Todas' && c !== 'Mis productos').map(c => `<option value="${escHtml(c)}" ${prod.cat === c ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}
            </select>
          </div>
        </div>

        <strong style="font-size:13px;">Desglose de insumos (${m.lines.length})</strong>
        <div class="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Insumo</th>
                <th style="width:95px;">Cant.</th>
                <th>Unidad</th>
                <th class="r">Subtotal</th>
                <th style="width:34px;"></th>
              </tr>
            </thead>
            <tbody>
              ${m.lines.length === 0 ? `<tr><td colspan="5" style="color:var(--muted)">Sin insumos cargados. Agregá los materiales debajo para calcular el costo real.</td></tr>` : m.lines.map((line, idx) => `
                <tr>
                  <td>${escHtml(line.insumo ? line.insumo.name : line.insumoId)}</td>
                  <td><input type="number" step="any" min="0" class="pe-iqty" data-idx="${idx}" value="${line.qty}" style="padding:5px 6px;"></td>
                  <td>${escHtml(line.insumo ? line.insumo.unit : 'u')}</td>
                  <td class="r">${fmtMoney(line.subtotal, 2)}</td>
                  <td><button type="button" class="btn del sm pe-idel" data-idx="${idx}" aria-label="Quitar insumo">✕</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="bar" style="margin-top:10px;align-items:center;">
          <select class="pe-add-sel" style="flex:2;min-width:180px;">
            ${state.insumos.map(ins => `<option value="${escHtml(ins.id)}">${escHtml(ins.name)} (${fmtMoney(getInsumoUnitCost(ins))}/${escHtml(ins.unit)})</option>`).join('')}
          </select>
          <input type="number" step="any" min="0.01" class="pe-add-qty" value="1" style="width:90px;">
          <button type="button" class="btn sec sm pe-add-btn">+ Agregar insumo</button>
        </div>

        <div class="grid-4" style="margin-top:12px;">
          <div>
            <label class="lbl">Rinde (u.)</label>
            <input type="number" min="1" step="1" class="pe-rinde" value="${m.rinde}">
          </div>
          <div>
            <label class="lbl">Extras taller ($)</label>
            <input type="number" min="0" step="any" class="pe-extras" value="${m.extras}">
          </div>
          <div>
            <label class="lbl">Gastos fijos (auto)</label>
            <input type="text" readonly value="${fmtMoney(m.fixedShare)}" style="background:#eceff2;">
          </div>
          <div>
            <label class="lbl">% Ganancia objetivo</label>
            <input type="number" min="0" step="5" class="pe-markup" value="${m.markupPct}">
          </div>
        </div>

        <div class="grid-2" style="margin-top:10px;align-items:end;">
          <div>
            <label class="lbl">Precio de venta Quewar ($)</label>
            <input type="number" min="0" step="100" class="pe-price" value="${prod.salePrice}" ${prod.isQuote ? 'disabled' : ''}>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:12.5px;padding-bottom:8px;">
            <input type="checkbox" class="pe-quote" ${prod.isQuote ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--red);">
            Trabajo especial "A cotizar" (sin precio fijo)
          </label>
        </div>

        <div class="card dark" style="margin-top:12px;margin-bottom:0;">
          <div class="grid-3">
            <div>
              <small class="muted">Costo unidad (c/ fijos)</small>
              <div style="font-size:16px;font-weight:800;" class="num">${fmtMoney(m.unitTotalCost)}</div>
            </div>
            <div>
              <small class="muted">Precio sugerido (${m.markupPct}%)</small>
              <div style="font-size:16px;font-weight:800;color:#fca5a5;" class="num">${fmtMoney(m.suggestedPrice)}</div>
            </div>
            <div>
              <small class="muted">Ganancia / Margen actual</small>
              <div style="font-size:16px;font-weight:800;color:#6ee7b7;" class="num">
                ${prod.isQuote ? 'A cotizar' : `${fmtMoney(m.profitUnit)} (${Math.round(m.realMarginPct)}%)`}
              </div>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">
            ${!prod.isQuote ? `<button type="button" class="btn red sm pe-apply-sug">Aplicar precio sugerido (${fmtMoney(m.suggestedPrice)})</button>` : ''}
            ${!prod.builtin ? `<button type="button" class="btn del sm pe-del-prod">🗑️ Eliminar producto</button>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function bindProductDetailEvents(sec, prodId) {
    const editor = sec.querySelector(`[data-prod-editor="${CSS.escape(prodId)}"]`);
    if (!editor) return;
    const prod = state.products.find(p => p.id === prodId);
    if (!prod) return;

    const saveAndRefresh = () => {
      persistState();
      renderProductos();
    };

    editor.querySelector('.pe-name').addEventListener('change', e => {
      prod.name = e.target.value.trim() || prod.name;
      saveAndRefresh();
    });
    editor.querySelector('.pe-cat').addEventListener('change', e => {
      prod.cat = e.target.value;
      saveAndRefresh();
    });
    editor.querySelectorAll('.pe-iqty').forEach(inp => {
      inp.addEventListener('change', e => {
        const idx = Number(inp.dataset.idx);
        prod.items[idx].qty = Math.max(0, Number(e.target.value || 0));
        prod.sourceNote = prod.builtin ? 'Editado en app' : 'Mi producto';
        saveAndRefresh();
      });
    });
    editor.querySelectorAll('.pe-idel').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        prod.items.splice(idx, 1);
        saveAndRefresh();
      });
    });
    editor.querySelector('.pe-add-btn').addEventListener('click', () => {
      const iid = editor.querySelector('.pe-add-sel').value;
      const qty = Math.max(0.001, Number(editor.querySelector('.pe-add-qty').value || 1));
      prod.items = prod.items || [];
      prod.items.push({ insumoId: iid, qty });
      prod.sourceNote = prod.builtin ? 'Editado en app' : 'Mi producto';
      saveAndRefresh();
      showToast('Insumo agregado al modelo ✓');
    });
    editor.querySelector('.pe-rinde').addEventListener('change', e => {
      prod.rinde = Math.max(1, Number(e.target.value || 1));
      saveAndRefresh();
    });
    editor.querySelector('.pe-extras').addEventListener('change', e => {
      prod.extras = Math.max(0, Number(e.target.value || 0));
      saveAndRefresh();
    });
    editor.querySelector('.pe-markup').addEventListener('change', e => {
      prod.markupPct = Math.max(0, Number(e.target.value || 0));
      saveAndRefresh();
    });
    editor.querySelector('.pe-price').addEventListener('change', e => {
      prod.salePrice = Math.max(0, Number(e.target.value || 0));
      saveAndRefresh();
    });
    editor.querySelector('.pe-quote').addEventListener('change', e => {
      prod.isQuote = e.target.checked;
      saveAndRefresh();
    });
    const sugBtn = editor.querySelector('.pe-apply-sug');
    if (sugBtn) {
      sugBtn.addEventListener('click', () => {
        const m = calcProductMetrics(prod);
        prod.salePrice = m.suggestedPrice;
        prod.isQuote = false;
        saveAndRefresh();
        showToast('Precio sugerido aplicado ✓');
      });
    }
    const delBtn = editor.querySelector('.pe-del-prod');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        if (confirm(`¿Eliminar el producto "${prod.name}"?`)) {
          state.products = state.products.filter(p => p.id !== prod.id);
          ui.expandedProdId = null;
          saveAndRefresh();
        }
      });
    }
  }

  function openNewProductModal() {
    const body = document.getElementById('dlgProductoBody');
    body.innerHTML = `
      <form id="frmNewProd" style="display:grid;gap:10px;">
        <div>
          <label class="lbl">Nombre del producto / modelo</label>
          <input type="text" id="npName" required placeholder="Ej: Bolso Expedición 50L">
        </div>
        <div class="grid-2">
          <div>
            <label class="lbl">Categoría</label>
            <select id="npCat">
              ${PROD_CATS.filter(c => c !== 'Todas' && c !== 'Mis productos').map(c => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="lbl">Precio de venta ($ ARS)</label>
            <input type="number" id="npPrice" min="0" step="100" value="0">
          </div>
        </div>
        <div>
          <label class="lbl">Medidas / Detalle</label>
          <input type="text" id="npMeasures" placeholder="Ej: 50 cm x 30 cm x 25 cm">
        </div>
        <div style="display:flex;gap:8px;margin-top:6px;">
          <button type="submit" class="btn red" style="flex:1">Crear y cargar insumos</button>
          <button type="button" class="btn sec" data-close="dlgProducto">Cancelar</button>
        </div>
      </form>
    `;
    const dlg = document.getElementById('dlgProducto');
    dlg.showModal();
    body.querySelector('[data-close]').addEventListener('click', () => dlg.close());
    document.getElementById('frmNewProd').addEventListener('submit', e => {
      e.preventDefault();
      const name = document.getElementById('npName').value.trim();
      if (!name) return;
      const newId = 'QW-U-' + String(Date.now()).slice(-4);
      state.products.unshift({
        id: newId,
        cat: document.getElementById('npCat').value,
        name,
        capacity: '',
        measures: document.getElementById('npMeasures').value.trim(),
        imageUrl: './img/logo.png',
        salePrice: Math.max(0, Number(document.getElementById('npPrice').value || 0)),
        isQuote: false,
        rinde: 1,
        extras: 0,
        markupPct: 150,
        sourceNote: 'Mi producto (editable)',
        builtin: false,
        items: []
      });
      ui.expandedProdId = newId;
      dlg.close();
      persistState();
      renderProductos();
      showToast('Producto creado — agregá sus insumos ✓');
    });
  }

  // ==========================
  // SECCION: STOCK (COLORES DE MUESTRARIO + DETALLES + COLUMNA COLOR EN LISTADO)
  // ==========================
  const STOCK_COLORS = [
    { name: 'Negro', hex: '#18181b' },
    { name: 'Gris', hex: '#8e9299' },
    { name: 'Blanco', hex: '#f8fafc', border: '#cbd5e1' },
    { name: 'Crema', hex: '#f3ead8', border: '#d6c7a9' },
    { name: 'Verde oscuro', hex: '#14532d' },
    { name: 'Violeta', hex: '#581c87' },
    { name: 'Azul Francia', hex: '#1d4ed8' },
    { name: 'Azul oscuro', hex: '#172554' },
    { name: 'Beige', hex: '#d2b48c' },
    { name: 'Naranja', hex: '#f97316' },
    { name: 'Fucsia', hex: '#ec4899' },
    { name: 'Rojo', hex: '#dc2626' },
    { name: 'Amarillo', hex: '#facc15', border: '#ca8a04' },
    { name: 'Verde claro', hex: '#4ade80' },
    { name: 'Combinación', hex: 'linear-gradient(135deg,#dc2626 0%,#facc15 50%,#1d4ed8 100%)' }
  ];

  function getStockColorMeta(colorName) {
    const found = STOCK_COLORS.find(c => c.name.toLowerCase() === String(colorName || '').trim().toLowerCase());
    if (found) return found;
    return { name: colorName || 'Negro', hex: '#18181b' };
  }

  function getSortedStockRows() {
    if (!Array.isArray(state.stock)) state.stock = [];
    const prodMap = new Map((state.products || []).map(p => [String(p.id), p]));
    const q = (ui.stockQuery || '').trim().toLowerCase();

    const rows = state.stock
      .map(entry => {
        const prod = prodMap.get(String(entry.productId));
        const name = prod ? prod.name : (entry.name || 'Producto sin referencia');
        const salePrice = prod && !prod.isQuote ? Number(prod.salePrice || 0) : Number(entry.unitPrice || 0);
        const qty = Math.max(0, Number(entry.qty || 0));
        const rawColor = entry.color || entry.nota || 'Negro';
        const colorMeta = getStockColorMeta(rawColor);
        const detalle = entry.detalle !== undefined ? String(entry.detalle || '') : (entry.color ? String(entry.nota || '') : '');
        return {
          id: entry.id,
          productId: String(entry.productId || ''),
          name,
          qty,
          color: colorMeta.name,
          colorMeta,
          detalle,
          salePrice,
          updatedAt: entry.updatedAt || ''
        };
      })
      .filter(r => {
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.color.toLowerCase().includes(q) ||
          r.detalle.toLowerCase().includes(q)
        );
      });

    const dir = ui.stockSortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (ui.stockSortBy === 'alpha') {
        const cmpName = a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
        if (cmpName !== 0) return cmpName * dir;
        return a.color.localeCompare(b.color, 'es', { sensitivity: 'base' }) * dir;
      }
      if (a.qty !== b.qty) {
        return (a.qty - b.qty) * dir;
      }
      const cmpName = a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
      if (cmpName !== 0) return cmpName;
      return a.color.localeCompare(b.color, 'es', { sensitivity: 'base' });
    });

    return rows;
  }

  function renderStock() {
    const sec = document.getElementById('tab-stock');
    if (!Array.isArray(state.stock)) state.stock = [];

    const rows = getSortedStockRows();
    const totalUnidades = state.stock.reduce((acc, it) => acc + Math.max(0, Number(it.qty || 0)), 0);
    const valorizado = rows.reduce((acc, r) => acc + r.qty * r.salePrice, 0);

    const productsSorted = [...(state.products || [])].sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' })
    );

    sec.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>Stock de Productos</h2>
          <p class="sub">Agregá los productos terminados discriminados por color y detalle</p>
        </div>
      </div>

      <div class="kv-row" style="margin-top:0;padding-top:0;border-top:0;margin-bottom:12px;">
        <div class="kv-cell"><small>Registros en stock</small><b>${state.stock.length}</b></div>
        <div class="kv-cell"><small>Unidades totales</small><b>${totalUnidades} u.</b></div>
        <div class="kv-cell"><small>Valorizado est.</small><b>${fmtMoney(valorizado)}</b></div>
      </div>

      <div class="card">
        <h3 class="item-title" style="margin-bottom:10px;">➕ Agregar / actualizar producto en Stock</h3>
        <div style="display:grid;gap:10px;">
          <div class="grid-2">
            <div>
              <label class="lbl">Producto disponible</label>
              <select id="stkProductSel">
                <option value="">-- Seleccionar producto --</option>
                ${productsSorted.map(p => `
                  <option value="${escHtml(p.id)}">
                    ${escHtml(p.name)} (${p.isQuote ? 'A cotizar' : fmtMoney(p.salePrice)})
                  </option>
                `).join('')}
              </select>
            </div>
            <div>
              <label class="lbl">Color (muestrario Quewar)</label>
              <select id="stkColorSel">
                ${STOCK_COLORS.map(c => `<option value="${escHtml(c.name)}">${escHtml(c.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="grid-3">
            <div>
              <label class="lbl">Cantidad</label>
              <input type="number" id="stkQtyInput" min="0" step="1" value="1">
            </div>
            <div>
              <label class="lbl">Acción</label>
              <select id="stkModeSel">
                <option value="add">Sumar al stock actual</option>
                <option value="set">Fijar cantidad exacta</option>
              </select>
            </div>
            <div>
              <label class="lbl">Detalles</label>
              <input type="text" id="stkDetailInput" placeholder="Ej: Cierre negro, tiras reforzadas...">
            </div>
          </div>
          <div>
            <button type="button" class="btn forest" id="btnSaveStockItem">💾 Guardar en Stock</button>
          </div>
        </div>
      </div>

      <div class="bar">
        <input type="search" id="stkSearch" placeholder="🔍 Buscar por producto, color o detalle..." value="${escHtml(ui.stockQuery)}">
      </div>

      <div class="card" style="padding:10px 12px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div class="chips" style="margin:0;">
            <button type="button" class="chip ${ui.stockSortBy === 'qty' ? 'on' : ''}" data-stk-sortby="qty">📊 Por cantidad</button>
            <button type="button" class="chip ${ui.stockSortBy === 'alpha' ? 'on' : ''}" data-stk-sortby="alpha">🔤 Alfabético</button>
          </div>
          <div class="chips" style="margin:0;">
            <button type="button" class="chip red ${ui.stockSortDir === 'asc' ? 'on' : ''}" data-stk-dir="asc">
              ${ui.stockSortBy === 'alpha' ? 'A → Z (Creciente)' : 'Menor → Mayor (Creciente)'}
            </button>
            <button type="button" class="chip red ${ui.stockSortDir === 'desc' ? 'on' : ''}" data-stk-dir="desc">
              ${ui.stockSortBy === 'alpha' ? 'Z → A (Decreciente)' : 'Mayor → Menor (Decreciente)'}
            </button>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="item-title" style="margin-bottom:8px;">📋 Listado de disponibilidad (${rows.length})</h3>
        ${rows.length === 0 ? `
          <p style="margin:0;color:var(--muted);">No hay productos cargados en stock todavía.</p>
        ` : `
          <div class="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Color</th>
                  <th>Detalles</th>
                  <th class="r">Cant.</th>
                  <th class="r">Ajuste</th>
                  <th class="r">Quitar</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map(r => {
                  const swatchStyle = r.colorMeta.hex.startsWith('linear-gradient')
                    ? `background:${r.colorMeta.hex};`
                    : `background:${r.colorMeta.hex};border:1px solid ${r.colorMeta.border || 'rgba(0,0,0,0.22)'};`;
                  return `
                    <tr>
                      <td><strong>${escHtml(r.name)}</strong></td>
                      <td style="white-space:nowrap;">
                        <span style="display:inline-flex;align-items:center;gap:6px;font-weight:700;">
                          <i style="width:12px;height:12px;border-radius:50%;display:inline-block;flex-shrink:0;${swatchStyle}"></i>
                          ${escHtml(r.color)}
                        </span>
                      </td>
                      <td style="color:var(--muted);font-size:12px;">${r.detalle ? escHtml(r.detalle) : '—'}</td>
                      <td class="r">
                        <span class="badge ${r.qty === 0 ? 'red' : 'dark'}" style="font-size:12.5px;">${r.qty} u.</span>
                      </td>
                      <td class="r" style="white-space:nowrap;">
                        <button type="button" class="btn sec sm" data-stk-dec="${escHtml(r.id)}">−1</button>
                        <button type="button" class="btn sec sm" data-stk-inc="${escHtml(r.id)}">+1</button>
                      </td>
                      <td class="r">
                        <button type="button" class="btn del sm" data-stk-del="${escHtml(r.id)}">🗑️</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    document.getElementById('btnSaveStockItem').addEventListener('click', () => {
      const productId = document.getElementById('stkProductSel').value;
      const color = document.getElementById('stkColorSel').value || 'Negro';
      const qtyVal = Math.max(0, Math.floor(Number(document.getElementById('stkQtyInput').value || 0)));
      const mode = document.getElementById('stkModeSel').value;
      const detalle = document.getElementById('stkDetailInput').value.trim();

      if (!productId) {
        showToast('Seleccioná un producto');
        document.getElementById('stkProductSel').focus();
        return;
      }

      const prod = (state.products || []).find(p => String(p.id) === String(productId));
      if (!prod) return;

      const existing = state.stock.find(
        s =>
          String(s.productId) === String(productId) &&
          String(s.color || 'Negro').trim().toLowerCase() === color.trim().toLowerCase() &&
          String(s.detalle || '').trim().toLowerCase() === detalle.toLowerCase()
      );

      if (existing) {
        existing.qty = mode === 'set' ? qtyVal : (Number(existing.qty || 0) + qtyVal);
        existing.name = prod.name;
        existing.color = color;
        existing.detalle = detalle;
        existing.nota = detalle;
        existing.updatedAt = todayStr(0);
      } else {
        state.stock.unshift({
          id: 'STK-' + String(Date.now()).slice(-6),
          productId: String(prod.id),
          name: prod.name,
          color,
          detalle,
          nota: detalle,
          qty: qtyVal,
          updatedAt: todayStr(0)
        });
      }

      persistState(true);
      renderStock();
      showToast('Stock guardado en Drive ✓');
    });

    const stkSearch = document.getElementById('stkSearch');
    stkSearch.addEventListener('input', e => {
      ui.stockQuery = e.target.value;
      const pos = stkSearch.selectionStart;
      renderStock();
      const el = document.getElementById('stkSearch');
      el.focus();
      el.setSelectionRange(pos, pos);
    });

    sec.querySelectorAll('[data-stk-sortby]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.stockSortBy = btn.dataset.stkSortby;
        renderStock();
      });
    });

    sec.querySelectorAll('[data-stk-dir]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.stockSortDir = btn.dataset.stkDir;
        renderStock();
      });
    });

    sec.querySelectorAll('[data-stk-inc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = state.stock.find(s => String(s.id) === String(btn.dataset.stkInc));
        if (!item) return;
        item.qty = Number(item.qty || 0) + 1;
        item.updatedAt = todayStr(0);
        persistState();
        renderStock();
      });
    });

    sec.querySelectorAll('[data-stk-dec]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = state.stock.find(s => String(s.id) === String(btn.dataset.stkDec));
        if (!item) return;
        item.qty = Math.max(0, Number(item.qty || 0) - 1);
        item.updatedAt = todayStr(0);
        persistState();
        renderStock();
      });
    });

    sec.querySelectorAll('[data-stk-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = state.stock.find(s => String(s.id) === String(btn.dataset.stkDel));
        if (!item) return;
        if (confirm(`¿Quitar "${item.name}" (${item.color || 'sin color'}) del stock?`)) {
          state.stock = state.stock.filter(s => String(s.id) !== String(item.id));
          persistState();
          renderStock();
          showToast('Producto eliminado del stock');
        }
      });
    });
  }

  // ==========================
  // SECCION: PEDIDOS (ADELANTO 0%, 20%, 30%, 50%, 70% + VINCULACION CALENDARIO INTERNO)
  // ==========================
  function computeDraftTotals(d) {
    const sub = (d.items || []).reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.unitPrice || 0), 0);
    const total = sub + Number(d.envio || 0);
    const adelanto = Math.max(0, Number(d.adelanto || 0));
    const saldo = Math.max(0, total - adelanto);
    const insumosEst = calcOrderInsumosCost(d);
    return { sub, total, adelanto, saldo, insumosEst };
  }

  function buildWhatsAppText(d) {
    const t = computeDraftTotals(d);
    const lines = [
      `Hola ${d.cliente ? d.cliente : ''}! Te pasamos el resumen de tu pedido en *Quewar Outdoors*:`.trim(),
      ''
    ];
    for (const it of (d.items || [])) {
      const sub = Number(it.qty || 0) * Number(it.unitPrice || 0);
      const note = it.colorNota ? ` (${it.colorNota})` : '';
      lines.push(`• ${it.qty} x ${it.name}${note}: ${fmtMoney(sub)}`);
    }
    if (Number(d.envio || 0) > 0) {
      lines.push(`• Envío: ${fmtMoney(d.envio)}`);
    }
    lines.push('');
    lines.push(`*Total: ${fmtMoney(t.total)}*`);
    if (t.adelanto > 0) {
      lines.push(`Adelanto abonado: ${fmtMoney(t.adelanto)}`);
      lines.push(`Saldo restante: ${fmtMoney(t.saldo)}`);
    } else if (t.total > 0) {
      lines.push(`Seña sugerida (50%): ${fmtMoney(Math.round(t.total * 0.5))}`);
    }
    lines.push(`📅 Fecha estimada de entrega: *${fmtDateAr(d.fechaEntrega)}*`);
    if (d.notas) lines.push(`Notas: ${d.notas}`);
    lines.push('¡Gracias por elegir Quewar Outdoors! 🏔️');
    return lines.join('\n');
  }

  function renderPedidos() {
    const sec = document.getElementById('tab-pedidos');
    const d = ui.draftOrder;
    const totals = computeDraftTotals(d);
    const waPreview = buildWhatsAppText(d);

    sec.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>Nuevo Pedido</h2>
          <p class="sub">Registrá cliente, productos, adelanto y fecha de entrega (se sincroniza con el Calendario interno y Mis Pedidos)</p>
        </div>
      </div>

      ${ui.editingOrderId ? `
        <div class="edit-banner">
          <span>✏️ Editando pedido guardado (${escHtml(ui.editingOrderId)})</span>
          <button type="button" class="btn sec sm" id="btnCancelOrdEdit">Cancelar edición</button>
        </div>
      ` : ''}

      <div class="card">
        <div class="grid-3">
          <div>
            <label class="lbl">Cliente</label>
            <input type="text" id="oCliente" placeholder="Nombre y apellido" value="${escHtml(d.cliente)}">
          </div>
          <div>
            <label class="lbl">WhatsApp (opcional)</label>
            <input type="tel" id="oWhatsapp" inputmode="tel" placeholder="549387..." value="${escHtml(d.whatsapp)}">
          </div>
          <div>
            <label class="lbl">📅 Fecha de entrega </label>
            <input type="date" id="oFechaEntrega" value="${escHtml(d.fechaEntrega)}">
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center;">
          <span style="font-size:11px;color:var(--muted);font-weight:700;">Plazo rápido Quewar:</span>
          <button type="button" class="btn outline sm" data-date-offset="7">+7 días</button>
          <button type="button" class="btn outline sm" data-date-offset="14">+14 días (2 sem.)</button>
          <button type="button" class="btn outline sm" data-date-offset="21">+21 días (3 sem.)</button>
        </div>

        <div style="margin-top:12px;">
          <label class="lbl">Productos del pedido</label>
          <div id="oItemsWrap">
            ${d.items.map((it, idx) => renderDraftOrderItem(it, idx)).join('')}
          </div>
          <button type="button" class="btn sec sm" id="btnAddOrdItem">+ Agregar otro producto</button>
        </div>

        <div class="grid-3" style="margin-top:12px;">
          <div>
            <label class="lbl">Envío ($ ARS)</label>
            <input type="number" min="0" step="100" id="oEnvio" value="${d.envio}">
          </div>
          <div>
            <label class="lbl">Adelanto en $ (Seña recibida)</label>
            <input type="number" min="0" step="100" id="oAdelanto" value="${d.adelanto}">
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;">
              <button type="button" class="btn outline sm" data-dep-pct="0">0%</button>
              <button type="button" class="btn outline sm" data-dep-pct="0.2">20%</button>
              <button type="button" class="btn outline sm" data-dep-pct="0.3">30%</button>
              <button type="button" class="btn outline sm" data-dep-pct="0.5">50%</button>
              <button type="button" class="btn outline sm" data-dep-pct="0.7">70%</button>
            </div>
          </div>


          
          <div>
            <label class="lbl">Notas / Color / Tiras mochila</label>
            <input type="text" id="oNotas" placeholder="Ej: Combinación rojo/negro" value="${escHtml(d.notas)}">
          </div>
        </div>

        <div class="card dark" style="margin-top:12px;">
          <div class="${currentUser.role === 'admin' ? 'grid-4' : 'grid-3'}">
            <div>
              <small class="muted">Total pedido</small>
              <div style="font-size:18px;font-weight:800;" class="num" id="oTotVal">${fmtMoney(totals.total)}</div>
            </div>
            <div>
              <small class="muted">Adelanto ($)</small>
              <div style="font-size:18px;font-weight:800;color:#6ee7b7;" class="num" id="oDepVal">${fmtMoney(totals.adelanto)}</div>
            </div>
            <div>
              <small class="muted">Saldo pendiente</small>
              <div style="font-size:18px;font-weight:800;color:#fca5a5;" class="num" id="oBalVal">${fmtMoney(totals.saldo)}</div>
            </div>
            ${currentUser.role === 'admin' ? `<div>
              <small class="muted">Costo insumos est.</small>
              <div style="font-size:16px;font-weight:700;" class="num" id="oCostVal">${fmtMoney(totals.insumosEst)}</div>
            </div>` : ''}
          </div>
        </div>

        <div style="margin-top:10px;">
          <label class="lbl">Mensaje listo para WhatsApp</label>
          <textarea id="oWaMsg" rows="5">${escHtml(waPreview)}</textarea>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;">
          <button type="button" class="btn red" id="btnSaveOrder">${ui.editingOrderId ? '💾 Guardar cambios' : '💾 Guardar pedido'}</button>
          <button type="button" class="btn wa" id="btnSendWa">📲 Enviar por WhatsApp</button>
          <button type="button" class="btn sec" id="btnCopyWa">📋 Copiar mensaje</button>
          <button type="button" class="btn outline" id="btnResetOrder">🔄 Limpiar</button>
        </div>
      </div>
    `;

    bindPedidosEvents(sec);
  }

 function renderDraftOrderItem(it, idx) {
    const isCustom = it.productId === '__custom__';
    const currentColor = it.color || 'Negro';
    const currentDetalle = it.detalle !== undefined ? it.detalle : (it.colorNota || '');
    return `
      <div class="card" style="padding:10px;margin-bottom:8px;background:#fafafa;" data-oitem="${idx}">
        <div class="ord-item-row" style="margin-bottom:8px;padding-bottom:8px;">
          <div class="col-prod">
            <label class="lbl">Producto</label>
            <select class="oi-sel">
              ${state.products.map(p => `
                <option value="${escHtml(p.id)}" ${it.productId === p.id ? 'selected' : ''}>
                  ${escHtml(p.name)} (${p.isQuote ? 'A cotizar' : fmtMoney(p.salePrice)})
                </option>
              `).join('')}
              <option value="__custom__" ${isCustom ? 'selected' : ''}>Otro / Trabajo especial...</option>
            </select>
            ${isCustom ? `<input type="text" class="oi-cname" placeholder="Nombre del trabajo especial" value="${escHtml(it.name)}" style="margin-top:4px;">` : ''}
          </div>
          <div>
            <label class="lbl">Cant.</label>
            <input type="number" min="1" step="1" class="oi-qty" value="${it.qty}" title="Cantidad">
          </div>
          <div>
            <label class="lbl">Precio u.</label>
            <input type="number" min="0" step="100" class="oi-price" value="${it.unitPrice}" title="Precio unitario">
          </div>
          <div class="col-note" style="display:flex;align-items:flex-end;justify-content:center;">
            <button type="button" class="btn del sm oi-del" aria-label="Quitar fila">✕</button>
          </div>
          <div></div>
        </div>

        <div class="grid-2">
          <div>
            <label class="lbl">Color (muestrario Quewar)</label>
            <select class="oi-color-sel">
              ${STOCK_COLORS.map(c => `<option value="${escHtml(c.name)}" ${currentColor.toLowerCase() === c.name.toLowerCase() ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="lbl">Detalles</label>
            <input type="text" class="oi-detalle" placeholder="Ej: Tiras mochila, cierre negro, bordado..." value="${escHtml(currentDetalle)}">
          </div>
        </div>
      </div>
    `;
  }

  function refreshOrderTotalsUI() {
    const t = computeDraftTotals(ui.draftOrder);
    document.getElementById('oTotVal').textContent = fmtMoney(t.total);
    document.getElementById('oDepVal').textContent = fmtMoney(t.adelanto);
    document.getElementById('oBalVal').textContent = fmtMoney(t.saldo);
    const costValue = document.getElementById('oCostVal');
    if (costValue) costValue.textContent = fmtMoney(t.insumosEst);
    document.getElementById('oWaMsg').value = buildWhatsAppText(ui.draftOrder);
  }

  function bindPedidosEvents(sec) {
    const d = ui.draftOrder;
    document.getElementById('oCliente').addEventListener('input', e => { d.cliente = e.target.value; refreshOrderTotalsUI(); });
    document.getElementById('oWhatsapp').addEventListener('input', e => { d.whatsapp = e.target.value; });
    document.getElementById('oFechaEntrega').addEventListener('change', e => { d.fechaEntrega = e.target.value; refreshOrderTotalsUI(); });
    document.getElementById('oEnvio').addEventListener('input', e => { d.envio = Math.max(0, Number(e.target.value || 0)); refreshOrderTotalsUI(); });
    document.getElementById('oAdelanto').addEventListener('input', e => { d.adelanto = Math.max(0, Number(e.target.value || 0)); refreshOrderTotalsUI(); });
    document.getElementById('oNotas').addEventListener('input', e => { d.notas = e.target.value; refreshOrderTotalsUI(); });

    sec.querySelectorAll('[data-date-offset]').forEach(btn => {
      btn.addEventListener('click', () => {
        d.fechaEntrega = todayStr(Number(btn.dataset.dateOffset));
        document.getElementById('oFechaEntrega').value = d.fechaEntrega;
        refreshOrderTotalsUI();
      });
    });

    sec.querySelectorAll('[data-dep-pct]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pct = Number(btn.dataset.depPct);
        const t = computeDraftTotals(d);
        d.adelanto = Math.round(t.total * pct);
        document.getElementById('oAdelanto').value = d.adelanto;
        refreshOrderTotalsUI();
      });
    });

    document.getElementById('btnAddOrdItem').addEventListener('click', () => {
      d.items.push(createEmptyOrderItem());
      renderPedidos();
    });

    sec.querySelectorAll('[data-oitem]').forEach(row => {
      const idx = Number(row.dataset.oitem);
      const it = d.items[idx];
      row.querySelector('.oi-sel').addEventListener('change', e => {
        const val = e.target.value;
        it.productId = val;
        if (val === '__custom__') {
          it.name = '';
          it.unitPrice = 0;
        } else {
          const p = state.products.find(x => x.id === val);
          if (p) {
            it.name = p.name;
            it.unitPrice = p.isQuote ? 0 : p.salePrice;
          }
        }
        renderPedidos();
      });
      const cname = row.querySelector('.oi-cname');
      if (cname) cname.addEventListener('input', e => { it.name = e.target.value; refreshOrderTotalsUI(); });
      row.querySelector('.oi-qty').addEventListener('input', e => { it.qty = Math.max(1, Number(e.target.value || 1)); refreshOrderTotalsUI(); });
      row.querySelector('.oi-price').addEventListener('input', e => { it.unitPrice = Math.max(0, Number(e.target.value || 0)); refreshOrderTotalsUI(); });
      row.querySelector('.oi-color-sel').addEventListener('change', e => { it.color = e.target.value; });
      row.querySelector('.oi-detalle').addEventListener('input', e => {
        it.detalle = e.target.value;
        it.colorNota = e.target.value;
        refreshOrderTotalsUI();
      });
      row.querySelector('.oi-del').addEventListener('click', () => {
        if (d.items.length > 1) {
          d.items.splice(idx, 1);
          renderPedidos();
        } else {
          showToast('El pedido debe tener al menos 1 ítem');
        }
      });
    });

    const cancelEditBtn = document.getElementById('btnCancelOrdEdit');
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', () => {
        ui.editingOrderId = null;
        ui.draftOrder = createEmptyDraft();
        renderPedidos();
      });
    }

    document.getElementById('btnCopyWa').addEventListener('click', async () => {
      const txt = document.getElementById('oWaMsg').value;
      await navigator.clipboard.writeText(txt);
      showToast('Mensaje copiado al portapapeles ✓');
    });

    document.getElementById('btnSendWa').addEventListener('click', () => {
      const txt = document.getElementById('oWaMsg').value;
      const phone = (d.whatsapp || '').replace(/\D/g, '');
      const url = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(txt)}` : `https://wa.me/?text=${encodeURIComponent(txt)}`;
      window.open(url, '_blank', 'noopener');
    });

    document.getElementById('btnResetOrder').addEventListener('click', () => {
      if (confirm('¿Limpiar el formulario de pedido actual?')) {
        ui.editingOrderId = null;
        ui.draftOrder = createEmptyDraft();
        renderPedidos();
      }
    });

    document.getElementById('btnSaveOrder').addEventListener('click', () => {
      if (!d.cliente.trim()) {
        showToast('Ingresá el nombre del cliente');
        document.getElementById('oCliente').focus();
        return;
      }
      if (!d.fechaEntrega) {
        showToast('Elegí una fecha de entrega');
        document.getElementById('oFechaEntrega').focus();
        return;
      }
      const totals = computeDraftTotals(d);
      let savedOrder;

      if (ui.editingOrderId) {
        savedOrder = state.orders.find(o => o.id === ui.editingOrderId);
        if (savedOrder) {
          savedOrder.cliente = d.cliente.trim();
          savedOrder.whatsapp = d.whatsapp.trim();
          savedOrder.fechaEntrega = d.fechaEntrega;
          savedOrder.notas = d.notas.trim();
          savedOrder.envio = Number(d.envio || 0);
          savedOrder.adelanto = totals.adelanto;
          savedOrder.total = totals.total;
          savedOrder.items = structuredClone(d.items);
        }
      } else {
        savedOrder = {
          id: 'PED-' + String(Date.now()).slice(-6),
          createdAt: todayStr(0),
          cliente: d.cliente.trim(),
          whatsapp: d.whatsapp.trim(),
          fechaEntrega: d.fechaEntrega,
          notas: d.notas.trim(),
          envio: Number(d.envio || 0),
          adelanto: totals.adelanto,
          total: totals.total,
          status: 'pendiente',
          items: structuredClone(d.items)
        };
        state.orders.unshift(savedOrder);
      }

      if (savedOrder && savedOrder.fechaEntrega) {
        const parts = savedOrder.fechaEntrega.split('-');
        if (parts.length === 3) {
          ui.calYear = Number(parts[0]);
          ui.calMonth = Number(parts[1]) - 1;
          ui.calSelectedDate = savedOrder.fechaEntrega;
        }
      }

      ui.editingOrderId = null;
      ui.draftOrder = createEmptyDraft();
      syncCheckedPending();
      persistState(true);
      showToast('¡Pedido guardado y agendado en el Calendario! ✓');
      switchTab('mis-pedidos');
    });
  }

  // ==========================
  // SECCION: CALENDARIO INTERNO (ROJO: PENDIENTE, NARANJA: EN PROCESO, VERDE: ENTREGADO)
  // ==========================
  function normalizeOrderStatus(status) {
    if (status === 'entregado') return 'entregado';
    if (status === 'en_proceso') return 'en_proceso';
    return 'pendiente';
  }

  function renderCalendario() {
    const sec = document.getElementById('tab-calendario');
    const y = ui.calYear;
    const m = ui.calMonth;
    const firstWeekday = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const monthTitle = new Date(y, m, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
    const today = todayStr(0);

    const ordersByDate = {};
    for (const o of state.orders) {
      if (!o.fechaEntrega) continue;
      if (!ordersByDate[o.fechaEntrega]) ordersByDate[o.fechaEntrega] = [];
      ordersByDate[o.fechaEntrega].push(o);
    }

    let gridHtml = '';
    for (let i = 0; i < firstWeekday; i++) {
      gridHtml += `<div class="cal-cell empty"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayOrders = ordersByDate[iso] || [];
      const isToday = iso === today;
      const isSel = ui.calSelectedDate === iso;

      const pillsHtml = dayOrders.map(o => {
        const st = normalizeOrderStatus(o.status);
        const stLabel = st === 'entregado' ? 'Entregado' : st === 'en_proceso' ? 'En proceso' : 'Pendiente';
        return `<div class="cal-pill st-${st}" title="${escHtml(o.cliente)} · ${stLabel}">${escHtml(o.cliente || o.id)}</div>`;
      }).join('');

      gridHtml += `
        <div class="cal-cell ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''}" data-cal-date="${iso}">
          <span class="cal-day-num">${day}</span>
          ${pillsHtml}
        </div>
      `;
    }

    const selectedOrders = ui.calSelectedDate ? (ordersByDate[ui.calSelectedDate] || []) : [];

    sec.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>Calendario de Entregas</h2>
          <p class="sub">Calendario interno del taller sincronizado con tus pedidos</p>
        </div>
      </div>

      <div class="card">
        <div class="cal-head">
          <div class="cal-nav">
            <button type="button" class="btn sec sm" id="btnCalPrev">◀</button>
            <div class="cal-month-title">${escHtml(monthTitle)}</div>
            <button type="button" class="btn sec sm" id="btnCalNext">▶</button>
            <button type="button" class="btn outline sm" id="btnCalToday">Hoy</button>
          </div>
          <div class="cal-legend">
            <span><i class="cal-dot" style="background:#dc2626;"></i>Pendiente</span>
            <span><i class="cal-dot" style="background:#ea580c;"></i>En proceso</span>
            <span><i class="cal-dot" style="background:#16a34a;"></i>Entregado</span>
          </div>
        </div>

        <div class="cal-weekdays">
          <span>Dom</span><span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span>
        </div>
        <div class="cal-grid">${gridHtml}</div>
      </div>

      ${ui.calSelectedDate ? `
        <div class="card">
          <div class="item-head" style="margin-bottom:8px;">
            <h3 class="item-title">📅 Entregas del ${fmtDateAr(ui.calSelectedDate)} (${selectedOrders.length})</h3>
            <button type="button" class="btn sec sm" id="btnClearCalDay">Cerrar detalle</button>
          </div>
          ${selectedOrders.length === 0 ? `
            <p style="margin:0;color:var(--muted);">No hay entregas programadas para esta fecha.</p>
          ` : selectedOrders.map(renderSavedOrderCard).join('')}
        </div>
      ` : `
        <div class="help-box" style="margin-bottom:0;">
          Tocá cualquier día del calendario para ver el detalle de los pedidos de esa fecha y cambiar su estado.
        </div>
      `}
    `;

    document.getElementById('btnCalPrev').addEventListener('click', () => {
      if (ui.calMonth === 0) { ui.calMonth = 11; ui.calYear -= 1; }
      else { ui.calMonth -= 1; }
      renderCalendario();
    });

    document.getElementById('btnCalNext').addEventListener('click', () => {
      if (ui.calMonth === 11) { ui.calMonth = 0; ui.calYear += 1; }
      else { ui.calMonth += 1; }
      renderCalendario();
    });

    document.getElementById('btnCalToday').addEventListener('click', () => {
      const now = new Date();
      ui.calYear = now.getFullYear();
      ui.calMonth = now.getMonth();
      ui.calSelectedDate = todayStr(0);
      renderCalendario();
    });

    sec.querySelectorAll('[data-cal-date]').forEach(cell => {
      cell.addEventListener('click', () => {
        ui.calSelectedDate = cell.dataset.calDate;
        renderCalendario();
      });
    });

    const clearDayBtn = document.getElementById('btnClearCalDay');
    if (clearDayBtn) {
      clearDayBtn.addEventListener('click', () => {
        ui.calSelectedDate = null;
        renderCalendario();
      });
    }

    bindSavedOrderActions(sec, () => renderCalendario());
  }

  // ==========================
  // SECCION: MIS PEDIDOS (INDEPENDIENTE EN BARRA INFERIOR)
  // ==========================
  function renderSavedOrderCard(o) {
    const st = normalizeOrderStatus(o.status);
    const isDone = st === 'entregado';
    const isInProgress = st === 'en_proceso';
    const saldo = Math.max(0, Number(o.total || 0) - Number(o.adelanto || 0));
    const isOverdue = !isDone && o.fechaEntrega && o.fechaEntrega < todayStr(0);
    const itemsDesc = (o.items || []).map(i => `${i.qty}× ${i.name}${i.colorNota ? ` (${i.colorNota})` : ''}`).join(' · ');

    const statusBadge = isDone
      ? `<span class="badge forest">🟢 Entregado</span>`
      : isInProgress
        ? `<span class="badge orange">🟠 En proceso</span>`
        : `<span class="badge red">🔴 Pendiente</span>`;

    return `
      <div class="card">
        <div class="item-head">
          <div>
            <h3 class="item-title">${escHtml(o.cliente || 'Sin nombre')} <small style="color:var(--muted)">(${escHtml(o.id)})</small></h3>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
              <span class="badge ${isOverdue ? 'red' : 'dark'}">📅 Entrega: ${fmtDateAr(o.fechaEntrega)}</span>
              ${statusBadge}
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <select data-status-ord="${escHtml(o.id)}" aria-label="Cambiar estado" style="width:auto;padding:6px 8px;font-size:12px;font-weight:700;">
              <option value="pendiente" ${st === 'pendiente' ? 'selected' : ''}>🔴 Pendiente</option>
              <option value="en_proceso" ${st === 'en_proceso' ? 'selected' : ''}>🟠 En proceso</option>
              <option value="entregado" ${st === 'entregado' ? 'selected' : ''}>🟢 Entregado</option>
            </select>
          </div>
        </div>

        <p style="margin:8px 0 0;font-size:13px;">${escHtml(itemsDesc)}</p>
        ${o.notas ? `<p style="margin:4px 0 0;font-size:12px;color:var(--muted);">Nota: ${escHtml(o.notas)}</p>` : ''}

        <div class="kv-row">
          <div class="kv-cell"><small>Total</small><b>${fmtMoney(o.total)}</b></div>
          <div class="kv-cell"><small>Adelanto ($)</small><b class="ok-text">${fmtMoney(o.adelanto)}</b></div>
          <div class="kv-cell"><small>Saldo pendiente</small><b class="${saldo > 0 ? 'warn-text' : 'ok-text'}">${fmtMoney(saldo)}</b></div>
          <div class="kv-cell"><small>Creado</small><b>${fmtDateAr(o.createdAt)}</b></div>
        </div>

        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button type="button" class="btn outline sm" data-edit-ord="${escHtml(o.id)}">✏️ Editar</button>
          <button type="button" class="btn del sm" data-del-ord="${escHtml(o.id)}">🗑️ Borrar</button>
        </div>
      </div>
    `;
  }

  function bindSavedOrderActions(container, rerenderFn) {
    container.querySelectorAll('[data-status-ord]').forEach(sel => {
      sel.addEventListener('change', () => {
        const o = state.orders.find(x => x.id === sel.dataset.statusOrd);
        if (!o) return;
        o.status = sel.value;
        syncCheckedPending();
        persistState();
        rerenderFn();
        const label = o.status === 'entregado' ? 'Entregado 🟢' : o.status === 'en_proceso' ? 'En proceso 🟠' : 'Pendiente 🔴';
        showToast('Estado actualizado: ' + label);
      });
    });

    container.querySelectorAll('[data-edit-ord]').forEach(btn => {
      btn.addEventListener('click', () => {
        const o = state.orders.find(x => x.id === btn.dataset.editOrd);
        if (!o) return;
        ui.editingOrderId = o.id;
        ui.draftOrder = {
          cliente: o.cliente || '',
          whatsapp: o.whatsapp || '',
          fechaEntrega: o.fechaEntrega || todayStr(14),
          notas: o.notas || '',
          envio: Number(o.envio || 0),
          adelanto: Number(o.adelanto || 0),
          items: structuredClone(o.items || [createEmptyOrderItem()])
        };
        switchTab('pedidos');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    container.querySelectorAll('[data-del-ord]').forEach(btn => {
      btn.addEventListener('click', () => {
        const o = state.orders.find(x => x.id === btn.dataset.delOrd);
        if (!o) return;
        if (confirm(`¿Borrar el pedido de "${o.cliente}"?`)) {
          state.orders = state.orders.filter(x => x.id !== o.id);
          syncCheckedPending();
          persistState();
          rerenderFn();
          showToast('Pedido eliminado');
        }
      });
    });
  }

  function renderMisPedidos() {
    const sec = document.getElementById('tab-mis-pedidos');
    const oq = ui.ordQuery.toLowerCase().trim();

    const filteredOrders = state.orders
      .filter(o => {
        const st = normalizeOrderStatus(o.status);
        const stOk =
          ui.ordFilter === 'Todos' ||
          (ui.ordFilter === 'Pendientes' && st === 'pendiente') ||
          (ui.ordFilter === 'En proceso' && st === 'en_proceso') ||
          (ui.ordFilter === 'Entregados' && st === 'entregado');

        const qOk = !oq ||
          (o.cliente || '').toLowerCase().includes(oq) ||
          (o.id || '').toLowerCase().includes(oq) ||
          (o.items || []).some(it => (it.name || '').toLowerCase().includes(oq));

        return stOk && qOk;
      })
      .sort((a, b) => (a.fechaEntrega || '9999').localeCompare(b.fechaEntrega || '9999'));

    sec.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>Mis Pedidos (${state.orders.length})</h2>
          <p class="sub">Historial completo de pedidos registrados y control de estados de entrega</p>
        </div>
      // <button type="button" class="btn red sm" id="btnGoNewOrder">+ Nuevo pedido</button>
      </div>

      <div class="bar">
        <input type="search" id="ordSearch" placeholder="🔍 Buscar por cliente, pedido o modelo..." value="${escHtml(ui.ordQuery)}">
      </div>
      <div class="chips" id="ordChips">
        ${['Todos', 'Pendientes', 'En proceso', 'Entregados'].map(c => `<button type="button" class="chip ${ui.ordFilter === c ? 'on' : ''}" data-ofilt="${c}">${c}</button>`).join('')}
      </div>

      <div id="ordersList">
        ${filteredOrders.length === 0 ? `<div class="card"><p style="margin:0;color:var(--muted)">Todavía no hay pedidos registrados con ese filtro.</p></div>` : filteredOrders.map(renderSavedOrderCard).join('')}
      </div>
    `;

    document.getElementById('btnGoNewOrder').addEventListener('click', () => {
      switchTab('pedidos');
    });

    const ordSearch = document.getElementById('ordSearch');
    ordSearch.addEventListener('input', e => {
      ui.ordQuery = e.target.value;
      const pos = ordSearch.selectionStart;
      renderMisPedidos();
      const el = document.getElementById('ordSearch');
      el.focus();
      el.setSelectionRange(pos, pos);
    });

    sec.querySelectorAll('#ordChips .chip').forEach(ch => {
      ch.addEventListener('click', () => {
        ui.ordFilter = ch.dataset.ofilt;
        renderMisPedidos();
      });
    });

    bindSavedOrderActions(sec, () => renderMisPedidos());
  }

  // ==========================
  // SECCION: PRODUCCION
  // ==========================
  function renderProduccion() {
    const sec = document.getElementById('tab-produccion');
    const pending = state.orders
      .filter(o => o.status !== 'entregado')
      .sort((a, b) => (a.fechaEntrega || '9999').localeCompare(b.fechaEntrega || '9999'));

    const selectedOrders = pending.filter(o => ui.checkedPendingIds.has(o.id));
    const prodMap = new Map(state.products.map(p => [p.id, p]));
    const insMap = getInsumoMap();

    const modelTotals = new Map();
    const customItems = [];
    const insumoTotals = new Map();

    for (const o of selectedOrders) {
      for (const it of (o.items || [])) {
        const p = prodMap.get(it.productId);
        const qty = Number(it.qty || 0);
        if (!p) {
          customItems.push({ name: it.name || 'Trabajo especial', qty, cliente: o.cliente, colorNota: it.colorNota });
          continue;
        }
        const cur = modelTotals.get(p.id) || { product: p, qty: 0, notes: [] };
        cur.qty += qty;
        if (it.colorNota) cur.notes.push(`${o.cliente}: ${qty}× ${it.colorNota}`);
        modelTotals.set(p.id, cur);

        for (const rItem of (p.items || [])) {
          const prev = insumoTotals.get(rItem.insumoId) || 0;
          insumoTotals.set(rItem.insumoId, prev + Number(rItem.qty || 0) * qty);
        }
      }
    }

    let totalEstInsumos = 0;
    const shoppingRows = [];
    for (const [iid, totalQty] of insumoTotals.entries()) {
      const ins = insMap.get(iid);
      if (!ins) continue;
      const unitCost = getInsumoUnitCost(ins);
      const estCost = unitCost * totalQty;
      totalEstInsumos += estCost;
      shoppingRows.push({ ins, totalQty, estCost });
    }
    shoppingRows.sort((a, b) => b.estCost - a.estCost);

    sec.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>Producción y Lista de Compras</h2>
          <p class="sub">Seleccioná los pedidos pendientes para calcular qué confeccionar y qué insumos comprar</p>
        </div>
      </div>

      <div class="card">
        <strong style="font-size:13px;">Pedidos pendientes / en proceso (${pending.length})</strong>
        ${pending.length === 0 ? `<p style="color:var(--muted);margin:8px 0 0;">No hay pedidos pendientes en este momento.</p>` : pending.map(o => `
          <label class="check-row">
            <input type="checkbox" data-prod-chk="${escHtml(o.id)}" ${ui.checkedPendingIds.has(o.id) ? 'checked' : ''}>
            <div style="flex:1;">
              <strong>${escHtml(o.cliente)}</strong> · <span class="badge dark">Entrega: ${fmtDateAr(o.fechaEntrega)}</span>
              <div style="font-size:12px;color:var(--muted);">${escHtml((o.items || []).map(i => `${i.qty}× ${i.name}`).join(', '))}</div>
            </div>
          </label>
        `).join('')}
      </div>

      ${selectedOrders.length === 0 ? `
        <div class="card"><p style="margin:0;color:var(--muted);">Elegí al menos un pedido pendiente para ver el plan de producción.</p></div>
      ` : `
        <div class="card">
          <h3 class="item-title" style="margin-bottom:8px;">🎒 A confeccionar</h3>
          ${[...modelTotals.values()].map(m => `
            <div style="padding:6px 0;border-bottom:1px dashed var(--border);">
              <strong>${m.qty} × ${escHtml(m.product.name)}</strong>
              ${m.notes.length ? `<div style="font-size:12px;color:var(--muted);">${m.notes.map(n => escHtml(n)).join(' · ')}</div>` : ''}
            </div>
          `).join('')}
          ${customItems.length ? `
            <div class="help-box" style="margin-top:10px;margin-bottom:0;background:var(--amber-soft);border-color:#f59e0b;">
              <strong>Trabajos sin receta fija (no entran en insumos):</strong>
              ${customItems.map(c => `<div>• ${c.qty}× ${escHtml(c.name)} (${escHtml(c.cliente)})</div>`).join('')}
            </div>
          ` : ''}
        </div>

        <div class="card">
          <div class="item-head" style="margin-bottom:8px;">
            <h3 class="item-title">🛒 Lista de insumos necesarios</h3>
            <button type="button" class="btn sec sm" id="btnCopyShopList">📋 Copiar lista</button>
          </div>
          <div class="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Insumo</th>
                  <th class="r">Necesitás</th>
                  <th class="r">Costo est.</th>
                </tr>
              </thead>
              <tbody>
                ${shoppingRows.length === 0 ? `<tr><td colspan="3" style="color:var(--muted)">Los productos seleccionados no tienen insumos cargados.</td></tr>` : shoppingRows.map(r => `
                  <tr>
                    <td>${escHtml(r.ins.name)} <small style="color:var(--muted)">(${escHtml(r.ins.cat)})</small></td>
                    <td class="r">${r.totalQty.toLocaleString('es-AR', { maximumFractionDigits: 2 })} ${escHtml(r.ins.unit)}</td>
                    <td class="r">${fmtMoney(r.estCost)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div class="card dark" style="margin-top:12px;margin-bottom:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="muted">Costo estimado total de insumos</span>
              <strong style="font-size:18px;" class="num">${fmtMoney(totalEstInsumos)}</strong>
            </div>
          </div>
        </div>
      `}
    `;

    sec.querySelectorAll('[data-prod-chk]').forEach(chk => {
      chk.addEventListener('change', () => {
        if (chk.checked) ui.checkedPendingIds.add(chk.dataset.prodChk);
        else ui.checkedPendingIds.delete(chk.dataset.prodChk);
        renderProduccion();
      });
    });

    const copyBtn = document.getElementById('btnCopyShopList');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const lines = ['LISTA DE INSUMOS QUEWAR OUTDOORS:', ''];
        for (const r of shoppingRows) {
          lines.push(`• ${r.ins.name}: ${r.totalQty.toFixed(2)} ${r.ins.unit} (${fmtMoney(r.estCost)})`);
        }
        lines.push('', `Total estimado: ${fmtMoney(totalEstInsumos)}`);
        await navigator.clipboard.writeText(lines.join('\n'));
        showToast('Lista de compras copiada ✓');
      });
    }
  }

  // ==========================
  // SECCION: FINANZAS
  // ==========================
  function renderFinanzas() {
    const sec = document.getElementById('tab-finanzas');
    const monthsSet = new Set([currentMonthStr()]);
    for (const o of state.orders) {
      const m = (o.createdAt || o.fechaEntrega || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) monthsSet.add(m);
    }
    for (const ex of state.expenses) {
      const m = (ex.date || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) monthsSet.add(m);
    }
    const months = [...monthsSet].sort().reverse();
    if (!monthsSet.has(ui.finMonth)) ui.finMonth = months[0];

    const monthOrders = state.orders.filter(o => (o.createdAt || o.fechaEntrega || '').slice(0, 7) === ui.finMonth);
    const monthExpenses = state.expenses.filter(ex => (ex.date || '').slice(0, 7) === ui.finMonth);

    let totalSales = 0;
    let totalCollected = 0;
    let totalShipping = 0;
    let totalInsumosCost = 0;
    const productSalesRank = new Map();

    for (const o of monthOrders) {
      const tot = Number(o.total || 0);
      totalSales += tot;
      totalShipping += Number(o.envio || 0);
      totalInsumosCost += calcOrderInsumosCost(o);
      totalCollected += o.status === 'entregado' ? tot : Math.min(tot, Number(o.adelanto || 0));

      for (const it of (o.items || [])) {
        const key = it.name || 'Producto';
        const cur = productSalesRank.get(key) || { name: key, qty: 0, revenue: 0 };
        cur.qty += Number(it.qty || 0);
        cur.revenue += Number(it.qty || 0) * Number(it.unitPrice || 0);
        productSalesRank.set(key, cur);
      }
    }

    const totalExpenses = monthExpenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
    const pendingToCollect = Math.max(0, totalSales - totalCollected);
    const netProfit = totalSales - totalInsumosCost - totalShipping - totalExpenses;
    const avgTicket = monthOrders.length > 0 ? totalSales / monthOrders.length : 0;

    const topProducts = [...productSalesRank.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);
    const bestSeller = topProducts[0] || null;
    const maxQty = bestSeller ? Math.max(1, bestSeller.qty) : 1;

    const fixedPerUnit = getFixedPerUnit();

    sec.innerHTML = `
      <div class="sec-head">
        <div>
          <h2>Finanzas y Rentabilidad</h2>
          <p class="sub">Resumen de ventas, lo más vendido y costos operativos del mes</p>
        </div>
      </div>

      <div class="chips" id="finMonthChips">
        ${months.map(m => `<button type="button" class="chip red ${ui.finMonth === m ? 'on' : ''}" data-fmonth="${m}">${escHtml(fmtMonthLabel(m))}</button>`).join('')}
      </div>

      <div class="grid-3">
        <div class="card">
          <div class="kv-cell"><small>Ventas del mes (${monthOrders.length} ped.)</small><b style="font-size:18px;">${fmtMoney(totalSales)}</b></div>
        </div>
        <div class="card">
          <div class="kv-cell"><small>Cobrado (Adelantos + Entregados)</small><b class="ok-text" style="font-size:18px;">${fmtMoney(totalCollected)}</b></div>
        </div>
        <div class="card">
          <div class="kv-cell"><small>Saldo por cobrar</small><b class="${pendingToCollect > 0 ? 'warn-text' : ''}" style="font-size:18px;">${fmtMoney(pendingToCollect)}</b></div>
        </div>
        <div class="card">
          <div class="kv-cell"><small>Costo de insumos</small><b style="font-size:18px;">${fmtMoney(totalInsumosCost)}</b></div>
        </div>
        <div class="card">
          <div class="kv-cell"><small>Costos nuevos del mes</small><b class="warn-text" style="font-size:18px;">${fmtMoney(totalExpenses)}</b></div>
        </div>
        <div class="card">
          <div class="kv-cell"><small>Ticket promedio</small><b style="font-size:18px;">${fmtMoney(avgTicket)}</b></div>
        </div>
      </div>

      <div class="card dark">
        <div class="grid-2" style="align-items:center;">
          <div>
            <small class="muted">Ganancia neta del mes</small>
            <div style="font-size:26px;font-weight:800;color:${netProfit >= 0 ? '#6ee7b7' : '#fca5a5'};" class="num">${fmtMoney(netProfit)}</div>
            <div style="font-size:11.5px;color:#b8c0c8;margin-top:4px;">
              Ventas − Insumos − Envíos (${fmtMoney(totalShipping)}) − Costos del mes
            </div>
          </div>
          <div>
            <small class="muted">⭐ Lo más vendido del mes</small>
            <div style="font-size:17px;font-weight:800;margin-top:2px;">
              ${bestSeller ? `${escHtml(bestSeller.name)} (${bestSeller.qty} u.)` : 'Sin ventas registradas este mes'}
            </div>
            ${bestSeller ? `<div style="font-size:12px;color:#b8c0c8;">Facturado en ese modelo: ${fmtMoney(bestSeller.revenue)}</div>` : ''}
          </div>
        </div>

        ${topProducts.length > 0 ? `
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.14);">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#b8c0c8;margin-bottom:8px;">Ranking de productos vendidos</div>
            ${topProducts.slice(0, 6).map((tp, idx) => `
              <div class="rank-row">
                <div class="rank-top">
                  <span>#${idx + 1} ${escHtml(tp.name)}</span>
                  <span class="num">${tp.qty} u. · ${fmtMoney(tp.revenue)}</span>
                </div>
                <div class="rank-track"><div class="rank-fill" style="width:${Math.round((tp.qty / maxQty) * 100)}%"></div></div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <div class="card">
        <h3 class="item-title">➕ Agregar costos nuevos del mes (${escHtml(fmtMonthLabel(ui.finMonth))})</h3>
        <p class="sub" style="margin-bottom:10px;">Registrá alquiler, servicios, hilos, publicidad o cualquier gasto operativo.</p>
        <form id="frmAddExpense" class="grid-4" style="align-items:end;">
          <div>
            <label class="lbl">Concepto</label>
            <input type="text" id="exConcept" required placeholder="Ej: Alquiler taller / Hilo Nylon">
          </div>
          <div>
            <label class="lbl">Categoría</label>
            <select id="exCat">
              ${EXPENSE_CATS.map(c => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="lbl">Monto ($)</label>
            <input type="number" id="exAmount" min="1" step="any" required placeholder="0">
          </div>
          <div>
            <label class="lbl">Fecha</label>
            <input type="date" id="exDate" value="${ui.finMonth === currentMonthStr() ? todayStr(0) : ui.finMonth + '-01'}" required>
          </div>
          <div style="grid-column:1 / -1;">
            <button type="submit" class="btn red">+ Agregar costo del mes</button>
          </div>
        </form>

        <div class="tbl-wrap" style="margin-top:12px;">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th>Categoría</th>
                <th class="r">Monto</th>
                <th style="width:36px;"></th>
              </tr>
            </thead>
            <tbody>
              ${monthExpenses.length === 0 ? `<tr><td colspan="5" style="color:var(--muted)">No cargaste costos este mes todavía.</td></tr>` : monthExpenses.map(ex => `
                <tr>
                  <td>${fmtDateAr(ex.date)}</td>
                  <td><strong>${escHtml(ex.concept)}</strong></td>
                  <td><span class="badge">${escHtml(ex.cat)}</span></td>
                  <td class="r">${fmtMoney(ex.amount)}</td>
                  <td><button type="button" class="btn del sm" data-del-exp="${escHtml(ex.id)}" aria-label="Eliminar costo">✕</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 class="item-title">⚙️ Gastos fijos (para prorratear en Productos)</h3>
        <p class="sub" style="margin-bottom:10px;">Se divide el gasto fijo mensual por tu volumen de confección y se suma automáticamente en cada modelo de la sección <strong>Productos</strong>.</p>
        <div class="grid-3" style="align-items:end;">
          <div>
            <label class="lbl">Gastos fijos por mes ($)</label>
            <input type="number" min="0" step="100" id="fxMonthly" value="${state.fixedConfig.monthlyFixed || 0}">
          </div>
          <div>
            <label class="lbl">Unidades estimadas / mes</label>
            <input type="number" min="1" step="1" id="fxUnits" value="${state.fixedConfig.monthlyUnits || 20}">
          </div>
          <div>
            <div class="kv-cell"><small>Parte por producto</small><b class="ok-text">${fmtMoney(fixedPerUnit)} / u.</b></div>
          </div>
        </div>
        ${totalExpenses > 0 ? `
          <button type="button" class="btn sec sm" id="btnUseMonthExp" style="margin-top:10px;">
            Usar los costos cargados este mes (${fmtMoney(totalExpenses)})
          </button>
        ` : ''}
      </div>
    `;

    sec.querySelectorAll('#finMonthChips .chip').forEach(ch => {
      ch.addEventListener('click', () => {
        ui.finMonth = ch.dataset.fmonth;
        renderFinanzas();
      });
    });

    document.getElementById('frmAddExpense').addEventListener('submit', e => {
      e.preventDefault();
      const concept = document.getElementById('exConcept').value.trim();
      const amount = Number(document.getElementById('exAmount').value || 0);
      const date = document.getElementById('exDate').value || todayStr(0);
      if (!concept || amount <= 0) return;
      state.expenses.unshift({
        id: 'GAS-' + Date.now(),
        concept,
        cat: document.getElementById('exCat').value,
        amount,
        date
      });
      ui.finMonth = date.slice(0, 7);
      persistState();
      renderFinanzas();
      showToast('Costo mensual registrado ✓');
    });

    sec.querySelectorAll('[data-del-exp]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.expenses = state.expenses.filter(x => x.id !== btn.dataset.delExp);
        persistState();
        renderFinanzas();
        showToast('Costo eliminado');
      });
    });

    document.getElementById('fxMonthly').addEventListener('change', e => {
      state.fixedConfig.monthlyFixed = Math.max(0, Number(e.target.value || 0));
      persistState();
      renderFinanzas();
    });

    document.getElementById('fxUnits').addEventListener('change', e => {
      state.fixedConfig.monthlyUnits = Math.max(1, Number(e.target.value || 1));
      persistState();
      renderFinanzas();
    });

    const useExpBtn = document.getElementById('btnUseMonthExp');
    if (useExpBtn) {
      useExpBtn.addEventListener('click', () => {
        state.fixedConfig.monthlyFixed = totalExpenses;
        persistState();
        renderFinanzas();
        showToast('Gastos fijos actualizados con los costos del mes ✓');
      });
    }
  }

  // ==========================
  function openUsersModal() {
    if (!currentUser || currentUser.role !== 'admin') return;
    document.getElementById('dlgUsers').showModal();
    renderUsersList();
  }

  async function renderUsersList() {
    const list = document.getElementById('usersList');
    list.textContent = 'Cargando usuarios...';
    try {
      const response = await callAppsScript('listUsers');
      const users = response.users || [];
      list.innerHTML = users.map(user => `
        <div class="user-list-item">
          <div><strong>${escHtml(user.firstName)} ${escHtml(user.lastName)}</strong><small>${escHtml(user.email)}</small></div>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
            <span class="badge ${user.active ? 'forest' : 'red'}">${user.role === 'admin' ? 'Administrador' : 'Gestión de pedidos'} · ${user.active ? 'Activo' : 'Inactivo'}</span>
            <button type="button" class="btn sec sm" data-user-id="${escHtml(user.id)}" data-user-active="${user.active ? 'true' : 'false'}" ${user.id === currentUser.id && user.active ? 'disabled title="No puedes desactivar tu propia cuenta"' : ''}>
              ${user.active ? 'Desactivar' : 'Activar'}
            </button>
          </div>
        </div>
      `).join('') || '<p>No hay usuarios registrados.</p>';

      list.querySelectorAll('[data-user-id]').forEach(button => {
        button.addEventListener('click', async () => {
          const user = users.find(item => item.id === button.dataset.userId);
          if (!user) return;
          const active = button.dataset.userActive !== 'true';
          const action = active ? 'activar' : 'desactivar';
          if (!confirm(`¿Quieres ${action} la cuenta de ${user.firstName} ${user.lastName}?`)) return;

          button.disabled = true;
          try {
            await callAppsScript('setUserActive', user.id, active);
            await renderUsersList();
            showToast(`Cuenta ${active ? 'activada' : 'desactivada'} correctamente.`);
          } catch (error) {
            console.error('Error al actualizar el estado del usuario:', error);
            showToast(error.message || 'No se pudo actualizar el usuario.');
            button.disabled = false;
          }
        });
      });
    } catch (error) {
      console.error('Error al cargar usuarios:', error);
      list.textContent = error.message || 'No se pudo cargar la lista de usuarios.';
    }
  }

  // MODAL: DRIVE & RESPALDO
  // ==========================
  function openDriveModal() {
    const dlg = document.getElementById('dlgDrive');
    const body = document.getElementById('dlgDriveBody');
    const pricedInsumos = state.insumos.filter(i => Number(i.pkgPrice) > 0).length;
    const totalStockUnits = (state.stock || []).reduce((acc, s) => acc + Number(s.qty || 0), 0);

    body.innerHTML = `
      <div class="help-box">
        <strong>Carpeta de Google Drive vinculada:</strong><br>
        ${ui.driveFolderUrl ? `<a href="${escHtml(ui.driveFolderUrl)}" target="_blank" rel="noopener" style="color:var(--forest);font-weight:700;word-break:break-all;">
          Abrir carpeta en Google Drive ↗
        </a>` : '<span>Configura el backend para consultar la carpeta.</span>'}
      </div>

      <div class="kv-row" style="margin-top:0;padding-top:0;border-top:0;margin-bottom:12px;">
        <div class="kv-cell"><small>Insumos c/ precio</small><b>${pricedInsumos} / ${state.insumos.length}</b></div>
        <div class="kv-cell"><small>Productos</small><b>${state.products.length}</b></div>
        <div class="kv-cell"><small>En Stock</small><b>${totalStockUnits} u.</b></div>
        <div class="kv-cell"><small>Pedidos</small><b>${state.orders.length}</b></div>
        <div class="kv-cell"><small>Costos mes</small><b>${state.expenses.length}</b></div>
      </div>

      <div style="display:grid;gap:8px;margin-bottom:14px;">
        ${HAS_REMOTE_BACKEND ? `
          <button type="button" class="btn forest" id="btnForceSaveDrive">☁️ Guardar base de datos en Drive ahora</button>
          <button type="button" class="btn cal" id="btnBackupToDrive">📤 Exportar respaldo .txt a la carpeta de Drive</button>
          <button type="button" class="btn outline" id="btnCsvToDrive">📊 Exportar resumen de Pedidos (.csv) a Drive</button>
        ` : `
          <div style="background:var(--amber-soft);border:1px solid #f59e0b;border-radius:10px;padding:10px;font-size:12.5px;">
            El guardado en Google Drive no está configurado. Configura la URL de la aplicación web de Apps Script en <code>js/config.js</code>.
          </div>
        `}
      </div>

      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0;">
      <strong style="font-size:13px;">Copia portable (${BACKUP_PREFIX}...)</strong>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;">
        <button type="button" class="btn sec sm" id="btnDlTxt">⬇️ Descargar .txt</button>
        <button type="button" class="btn sec sm" id="btnCpTxt">📋 Copiar código</button>
        <label class="btn sec sm" style="cursor:pointer;">
          📂 Cargar .txt <input type="file" id="inpFileTxt" accept=".txt" hidden>
        </label>
      </div>

      <textarea id="txtBackupArea" rows="3" placeholder="Pegá aquí un código ${BACKUP_PREFIX}... para restaurar"></textarea>
      <div style="display:flex;gap:8px;margin-top:8px;">
        <button type="button" class="btn red sm" id="btnRestoreTxt">Restaurar desde código</button>
        <button type="button" class="btn del sm" id="btnResetFactory" style="margin-left:auto;">↺ Restablecer catálogo inicial</button>
      </div>
    `;

    dlg.showModal();

    if (HAS_REMOTE_BACKEND) {
      document.getElementById('btnForceSaveDrive').addEventListener('click', () => {
        persistState(true);
        showToast('Guardando en Google Drive...');
      });

      document.getElementById('btnBackupToDrive').addEventListener('click', () => {
        const txt = encodeBackup(state);
        showToast('Exportando respaldo a Drive...');
        callAppsScript('exportBackupToDrive', authToken, txt)
          .then(r => {
            if (r && r.ok) showToast(`✓ Guardado: ${r.fileName}`);
            else {
              console.error('Error al exportar respaldo:', r && r.error);
              showToast(r && r.error ? r.error : 'Error al exportar a Drive');
            }
          })
          .catch(error => {
            console.error('Error al exportar respaldo:', error);
            showToast(error.message || 'Error al exportar a Drive');
          });
      });

      document.getElementById('btnCsvToDrive').addEventListener('click', () => {
        const rows = [['ID', 'Fecha_Creacion', 'Fecha_Entrega', 'Cliente', 'WhatsApp', 'Estado', 'Total_ARS', 'Adelanto_ARS', 'Saldo_ARS', 'Envio_ARS', 'Detalle']];
        for (const o of state.orders) {
          const saldo = Math.max(0, Number(o.total || 0) - Number(o.adelanto || 0));
          const det = (o.items || []).map(i => `${i.qty}x ${i.name}${i.colorNota ? ' [' + i.colorNota + ']' : ''}`).join(' | ');
          rows.push([o.id, o.createdAt, o.fechaEntrega, o.cliente, o.whatsapp, o.status, o.total, o.adelanto, saldo, o.envio, det]);
        }
        const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        showToast('Exportando CSV a Drive...');
        callAppsScript('exportCsvToDrive', authToken, csv)
          .then(r => {
            if (r && r.ok) showToast(`✓ CSV guardado: ${r.fileName}`);
            else {
              console.error('Error al exportar CSV:', r && r.error);
              showToast(r && r.error ? r.error : 'Error al guardar CSV');
            }
          })
          .catch(error => {
            console.error('Error al exportar CSV:', error);
            showToast(error.message || 'Error al guardar CSV');
          });
      });
    }

    document.getElementById('btnDlTxt').addEventListener('click', () => {
      const blob = new Blob([encodeBackup(state)], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `respaldo-quewar-${todayStr(0)}.txt`;
      a.click();
      URL.revokeObjectURL(a.href);
    });

    document.getElementById('btnCpTxt').addEventListener('click', async () => {
      await navigator.clipboard.writeText(encodeBackup(state));
      showToast('Respaldo copiado al portapapeles ✓');
    });

    document.getElementById('inpFileTxt').addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      document.getElementById('txtBackupArea').value = await f.text();
    });

    document.getElementById('btnRestoreTxt').addEventListener('click', () => {
      try {
        const parsed = decodeBackup(document.getElementById('txtBackupArea').value);
        state = mergeDefaults(parsed);
        syncCheckedPending();
        persistState(true);
        dlg.close();
        renderAll();
        showToast('Datos restaurados correctamente ✓');
      } catch (err) {
        showToast('Error: ' + err.message);
      }
    });

    document.getElementById('btnResetFactory').addEventListener('click', () => {
      if (confirm('¿Restablecer insumos y productos a los valores originales del Excel? (Se borrarán pedidos, stock y costos cargados)')) {
        state = createDefaultState();
        ui.editingOrderId = null;
        ui.draftOrder = createEmptyDraft();
        syncCheckedPending();
        persistState(true);
        dlg.close();
        renderAll();
        showToast('Catálogo inicial restablecido');
      }
    });
  }

  // Modal generic light-dismiss & close buttons
  document.querySelectorAll('dialog.qmodal').forEach(dlg => {
    dlg.addEventListener('click', e => {
      if (e.target === dlg) dlg.close();
    });
  });
  document.addEventListener('click', e => {
    const closeId = e.target.closest('[data-close]')?.dataset.close;
    if (closeId) document.getElementById(closeId)?.close();
  });

  document.getElementById('btnHelp').addEventListener('click', () => document.getElementById('dlgHelp').showModal());
  document.getElementById('btnDrive').addEventListener('click', openDriveModal);

  // Boot
  if (DEMO_MODE) {
    enterDemoApp();
  } else {
    currentUser = { firstName: 'Quewar', lastName: '', role: 'admin', id: 'public' };
    document.getElementById('userProfile')?.setAttribute('hidden', '');
    document.getElementById('btnManageUsers')?.setAttribute('hidden', '');
    document.getElementById('authScreen')?.setAttribute('hidden', '');
    document.body.classList.remove('auth-locked');
    loadInitialState().catch(error => {
      console.error('No se pudo cargar el estado:', error);
      showToast(error.message || 'No se pudo cargar los datos.');
    });
  }
})();
