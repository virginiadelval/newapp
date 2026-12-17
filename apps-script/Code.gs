const STORAGE_FOLDER_ID = '1FnKMEhtbeSlb6gUlEetSLKyQA-ML51me';
const SPREADSHEET_ID_PROPERTY = 'QUEWAR_SPREADSHEET_ID';
const ADMIN_SETUP_KEY_PROPERTY = 'ADMIN_SETUP_KEY';
const LEGACY_MIGRATION_PROPERTY = 'QUEWAR_LEGACY_MIGRATION';
const LEGACY_DB_FILE_NAME = 'quewar_calculadora_db.json';
const LEGACY_ORDERS_SPREADSHEET_ID = '1aU8TIU1_JBkPGUM5Ro7J9x69BKTEZpggMnbcEFpgpvk';
const APP_DATA_SHEET = 'DatosApp';
const ORDERS_SHEET = 'Pedidos';
const ORDER_DETAILS_SHEET = 'DetallePedidos';
const USERS_SHEET = 'Administrador';
const SESSION_TTL_SECONDS = 21600;
const PASSWORD_HASH_ITERATIONS = 20000;
const APP_DATA_HEADERS = ['revision', 'part', 'json', 'updatedAt'];
const ORDER_HEADERS = [
  'id', 'fechaCreacion', 'fechaEntrega', 'cliente', 'whatsapp',
  'envio', 'adelanto', 'total', 'estado', 'notas', 'creadoPor'
];
const ORDER_DETAIL_HEADERS = [
  'pedidoId', 'productoId', 'producto', 'cantidad',
  'precioUnitario', 'colorNotas', 'subtotal'
];
const ADMIN_HEADERS = [
  'id', 'nombre', 'apellido', 'email', 'salt',
  'passwordHash', 'activo', 'creado', 'rol'
];
const EXTERNAL_ORIGIN = 'https://virginiadelval.github.io';
const BRIDGE_METHODS = [
  'getAuthStatus',
  'setupFirstAdmin',
  'login',
  'getCurrentUser',
  'logout',
  'listUsers',
  'createUser',
  'setUserActive',
  'loadAppState',
  'saveAppState',
  'exportBackupToDrive',
  'exportCsvToDrive'
];

function spreadsheetText_(value) {
  const text = String(value == null ? '' : value);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function doGet(e) {
  if (!e || !e.parameter || e.parameter.bridge !== '1') {
    return HtmlService.createHtmlOutput(
      'Quewar backend activo. Este endpoint se utiliza desde GitHub Pages.'
    );
  }

  const methods = JSON.stringify(BRIDGE_METHODS);
  const html = '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
    '<script>(function(){' +
      'var parentOrigin=' + JSON.stringify(EXTERNAL_ORIGIN) + ';' +
      'var methods=new Set(' + methods + ');' +
      'function respond(event,id,ok,value){event.source.postMessage({' +
        'type:"QUEWAR_GAS_RESPONSE",id:id,ok:ok,result:ok?value:null,' +
        'error:ok?null:String(value)' +
      '},event.origin);}' +
      'window.addEventListener("message",function(event){' +
        'if(event.source!==window.top||event.origin!==parentOrigin)return;' +
        'var request=event.data;' +
        'if(!request||request.type!=="QUEWAR_GAS_CALL"||' +
          'typeof request.id!=="string"||!methods.has(request.method)||' +
          '!Array.isArray(request.args))return;' +
        'var runner=google.script.run' +
          '.withSuccessHandler(function(result){respond(event,request.id,true,result);})' +
          '.withFailureHandler(function(error){respond(event,request.id,false,' +
            'error&&error.message?error.message:error);});' +
        'try{runner[request.method].apply(runner,request.args);}' +
        'catch(error){respond(event,request.id,false,error&&error.message?error.message:error);}' +
      '});' +
      'if(window.top!==window){window.top.postMessage(' +
        '{type:"QUEWAR_GAS_BRIDGE_READY"},parentOrigin);}' +
    '})();</script></body></html>';

  return HtmlService.createHtmlOutput(html)
    .setTitle('Quewar · Conexión segura')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getAuthStatus() {
  return { setupRequired: readUsers_().length === 0 };
}

function setupFirstAdmin(setupKey, userData) {
  const adminSheet = getSheets_().admin;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('No se pudo completar la configuración. Intenta nuevamente.');

  try {
    const properties = PropertiesService.getScriptProperties();
    const configuredKey = properties.getProperty(ADMIN_SETUP_KEY_PROPERTY) || '';
    if (configuredKey.length < 32 || !constantTimeEquals_(String(setupKey || ''), configuredKey)) {
      throw new Error('Clave de configuración inválida o no configurada en Apps Script.');
    }
    if (readUsersFromSheet_(adminSheet).length) {
      throw new Error('La configuración inicial ya fue completada.');
    }

    const input = validateUserInput_(Object.assign({}, userData, { role: 'admin' }));
    const salt = Utilities.getUuid();
    const admin = {
      id: Utilities.getUuid(),
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      salt,
      passwordHash: derivePasswordHash_(input.password, salt),
      active: true,
      createdAt: new Date().toISOString(),
      role: 'admin'
    };
    appendUser_(adminSheet, admin);
    properties.deleteProperty(ADMIN_SETUP_KEY_PROPERTY);
    return createSession_(admin);
  } finally {
    lock.releaseLock();
  }
}

function login(email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !password) throw new Error('Correo o clave incorrectos.');

  const cache = CacheService.getScriptCache();
  const attemptKey = 'attempts:' + hashText_(normalizedEmail);
  const lockoutKey = 'lockout:' + hashText_(normalizedEmail);
  if (cache.get(lockoutKey)) {
    throw new Error('Demasiados intentos. Espera 15 minutos antes de volver a intentar.');
  }

  const user = readUsers_().find(function (entry) { return entry.email === normalizedEmail; });
  const salt = user ? user.salt : Utilities.getUuid();
  const passwordHash = derivePasswordHash_(String(password), salt);
  if (!user || !user.active || !constantTimeEquals_(passwordHash, user.passwordHash)) {
    const attempts = Number(cache.get(attemptKey) || 0) + 1;
    cache.put(attemptKey, String(attempts), 900);
    if (attempts >= 5) {
      cache.put(lockoutKey, '1', 900);
      cache.remove(attemptKey);
    }
    throw new Error('Correo o clave incorrectos.');
  }

  cache.remove(attemptKey);
  cache.remove(lockoutKey);
  return createSession_(user);
}

function listUsers(token) {
  requireAdmin_(token);
  return { users: readUsers_().map(publicUser_) };
}

function createUser(token, userData) {
  requireAdmin_(token);
  const input = validateUserInput_(userData);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('No se pudo crear el usuario. Intenta nuevamente.');

  try {
    const sheets = getSheets_();
    requireAdmin_(token);
    const users = readUsersFromSheet_(sheets.admin);
    if (users.some(function (user) { return user.email === input.email; })) {
      throw new Error('Ya existe una cuenta con ese correo electrónico.');
    }

    const salt = Utilities.getUuid();
    const user = {
      id: Utilities.getUuid(),
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      salt: salt,
      passwordHash: derivePasswordHash_(input.password, salt),
      active: true,
      createdAt: new Date().toISOString(),
      role: input.role
    };
    appendUser_(sheets.admin, user);
    return { user: publicUser_(user) };
  } finally {
    lock.releaseLock();
  }
}

function setUserActive(token, userId, active) {
  requireAdmin_(token);
  const id = String(userId || '').trim();
  if (!id) throw new Error('Falta el identificador del usuario.');
  if (typeof active !== 'boolean') throw new Error('El estado del usuario no es válido.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('No se pudo actualizar el usuario. Intenta nuevamente.');
  try {
    const sheet = getSheets_().admin;
    const currentRequester = requireAdmin_(token);
    const users = readUsersFromSheet_(sheet);
    const user = users.find(function (entry) { return entry.id === id; });
    if (!user) throw new Error('No se encontró el usuario solicitado.');
    if (!active && user.id === currentRequester.id) {
      throw new Error('No puedes desactivar tu propia cuenta.');
    }
    if (!active && user.role === 'admin' &&
        users.filter(function (entry) { return entry.role === 'admin' && entry.active; }).length <= 1) {
      throw new Error('No puedes desactivar al último administrador activo.');
    }

    sheet.getRange(user.rowNumber, 7).setValue(active);
    SpreadsheetApp.flush();
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function getCurrentUser(token) {
  return { user: requireUser_(token) };
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove(sessionCacheKey_(String(token)));
  return { ok: true };
}

function loadAppState(token) {
  const user = requireUser_(token);
  const sheets = getSheets_();
  const record = readAppData_(sheets.data);
  if (!record) {
    return {
      ok: true,
      exists: false,
      revision: '',
      data: null,
      folderUrl: user.role === 'admin' ? sheets.spreadsheet.getUrl() : ''
    };
  }

  const storedState = JSON.parse(record.json);
  const state = user.role === 'admin'
    ? storedState
    : { products: productsForOrderUsers_(storedState.products) };
  state.orders = readOrders_(sheets);
  return {
    ok: true,
    exists: true,
    revision: record.revision,
    data: state,
    folderUrl: user.role === 'admin' ? sheets.spreadsheet.getUrl() : ''
  };
}

function saveAppState(token, stateObj, expectedRevision) {
  requireUser_(token);
  if (!stateObj || typeof stateObj !== 'object' || Array.isArray(stateObj)) {
    throw new Error('Los datos recibidos no tienen un formato válido.');
  }

  const sheets = getSheets_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return { ok: false, error: 'La base está ocupada. Intenta guardar nuevamente.' };
  }

  try {
    const user = requireUser_(token);
    const current = readAppData_(sheets.data);
    const currentRevision = current ? current.revision : '';
    if (String(expectedRevision || '') !== currentRevision) {
      return {
        ok: false,
        error: 'La base cambió en otra sesión. Recarga la página antes de guardar nuevamente.'
      };
    }

    if (user.role !== 'admin' && !current) {
      return { ok: false, error: 'El administrador debe inicializar los datos antes de guardar pedidos.' };
    }
    if (user.role !== 'admin' && !Array.isArray(stateObj.orders)) {
      throw new Error('Los pedidos recibidos no tienen un formato válido.');
    }

    const orders = Array.isArray(stateObj.orders) ? stateObj.orders : [];
    writeOrders_(sheets, orders);

    const data = user.role === 'admin'
      ? Object.assign({}, stateObj)
      : JSON.parse(current.json);
    delete data.orders;
    const revision = Utilities.getUuid();
    writeAppData_(sheets.data, JSON.stringify(data), revision);
    SpreadsheetApp.flush();
    return { ok: true, revision: revision };
  } finally {
    lock.releaseLock();
  }
}

function exportBackupToDrive(token, content) {
  requireAdmin_(token);
  return createDriveExport_('respaldo-quewar-', '.txt', content, MimeType.PLAIN_TEXT);
}

function exportCsvToDrive(token, content) {
  requireAdmin_(token);
  return createDriveExport_('pedidos-quewar-', '.csv', content, 'text/csv');
}

function createDriveExport_(prefix, extension, content, mimeType) {
  if (typeof content !== 'string' || !content) throw new Error('El archivo está vacío.');
  const folder = DriveApp.getFolderById(STORAGE_FOLDER_ID);
  const timestamp = Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    'yyyyMMdd-HHmmss'
  );
  const fileName = prefix + timestamp + extension;
  folder.createFile(fileName, content, mimeType);
  return { ok: true, fileName: fileName };
}

function getSheets_() {
  const properties = PropertiesService.getScriptProperties();
  let spreadsheetId = properties.getProperty(SPREADSHEET_ID_PROPERTY);
  let spreadsheet;

  if (spreadsheetId) {
    spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  } else {
    const folder = DriveApp.getFolderById(STORAGE_FOLDER_ID);
    spreadsheet = SpreadsheetApp.create('Quewar · Datos de gestión');
    spreadsheet.setSpreadsheetTimeZone('America/Argentina/Salta');
    DriveApp.getFileById(spreadsheet.getId()).moveTo(folder);
    spreadsheetId = spreadsheet.getId();
    properties.setProperty(SPREADSHEET_ID_PROPERTY, spreadsheetId);
  }

  const data = ensureSheet_(spreadsheet, APP_DATA_SHEET, APP_DATA_HEADERS);
  const orders = ensureSheet_(spreadsheet, ORDERS_SHEET, ORDER_HEADERS);
  const details = ensureSheet_(spreadsheet, ORDER_DETAILS_SHEET, ORDER_DETAIL_HEADERS);
  const admin = ensureUsersSheet_(spreadsheet);
  const sheets = {
    spreadsheet: spreadsheet,
    data: data,
    orders: orders,
    details: details,
    admin: admin
  };
  return sheets;
}

function migrateLegacyData_(sheets) {
  const properties = PropertiesService.getScriptProperties();
  const migrationState = properties.getProperty(LEGACY_MIGRATION_PROPERTY);
  if (migrationState === 'done' || migrationState === 'skipped') return;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('No se pudo iniciar la migración. Intenta nuevamente.');
  try {
    const currentState = readAppData_(sheets.data);
    const hasCurrentOrders = sheets.orders.getLastRow() > 1 || sheets.details.getLastRow() > 1;
    if (migrationState !== 'in_progress' && (currentState || hasCurrentOrders)) {
      properties.setProperty(LEGACY_MIGRATION_PROPERTY, 'skipped');
      return;
    }

    properties.setProperty(LEGACY_MIGRATION_PROPERTY, 'in_progress');
    const legacy = readLegacyState_();
    const legacyOrders = readLegacyOrders_();
    const orders = legacyOrders.length
      ? legacyOrders
      : (Array.isArray(legacy && legacy.orders) ? legacy.orders : []);

    if (legacy || orders.length) {
      const state = legacy && typeof legacy === 'object' ? Object.assign({}, legacy) : {};
      delete state.orders;
      delete state.revision;
      writeOrders_(sheets, orders);
      writeAppData_(sheets.data, JSON.stringify(state), Utilities.getUuid());
      SpreadsheetApp.flush();
    }
    properties.setProperty(LEGACY_MIGRATION_PROPERTY, 'done');
  } finally {
    lock.releaseLock();
  }
}

function readLegacyState_() {
  const files = DriveApp.getFolderById(STORAGE_FOLDER_ID).getFilesByName(LEGACY_DB_FILE_NAME);
  if (!files.hasNext()) return null;
  const file = files.next();
  if (files.hasNext()) {
    throw new Error('Hay más de un archivo antiguo "' + LEGACY_DB_FILE_NAME +
      '" en la carpeta; deja solo la copia correcta antes de migrar.');
  }
  const content = file.getBlob().getDataAsString('UTF-8');
  if (!content.trim()) return null;
  const state = JSON.parse(content);
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new Error('El archivo antiguo de datos no tiene un formato válido.');
  }
  return state;
}

function readLegacyOrders_() {
  let spreadsheet;
  try {
    spreadsheet = SpreadsheetApp.openById(LEGACY_ORDERS_SPREADSHEET_ID);
  } catch (error) {
    throw new Error('No se pudo acceder a la planilla anterior de pedidos. Comparte esa planilla ' +
      'con la cuenta que ejecuta Apps Script e inténtalo nuevamente. Detalle: ' +
      (error && error.message ? error.message : String(error)));
  }

  const ordersSheet = spreadsheet.getSheetByName(ORDERS_SHEET);
  const detailsSheet = spreadsheet.getSheetByName(ORDER_DETAILS_SHEET);
  if (!ordersSheet && !detailsSheet) return [];
  if (!ordersSheet || !detailsSheet) {
    throw new Error('La planilla anterior solo contiene una de las pestañas de pedidos requeridas.');
  }

  const orderColumns = mapLegacyHeaders_(ordersSheet, {
    id: { aliases: ['id'], required: true },
    createdAt: { aliases: ['fechacreacion', 'fecha'], required: true },
    fechaEntrega: { aliases: ['fechaentrega', 'fechadeentrega'] },
    cliente: { aliases: ['cliente', 'nombrecliente'], required: true },
    whatsapp: { aliases: ['whatsapp', 'telefono', 'phone'] },
    envio: { aliases: ['envio', 'shipping'] },
    adelanto: { aliases: ['adelanto', 'anticipo'] },
    total: { aliases: ['total'], required: true },
    status: { aliases: ['estado', 'status'], required: true },
    notas: { aliases: ['notas', 'observaciones', 'nota'] },
    createdBy: { aliases: ['creadopor', 'quienlocreo', 'quiencreo', 'usuario'] }
  });
  const detailColumns = mapLegacyHeaders_(detailsSheet, {
    orderId: { aliases: ['pedidoid', 'idpedido', 'orderid'], required: true },
    productId: { aliases: ['productoid', 'idproducto', 'productid'] },
    name: { aliases: ['producto', 'product', 'nombre', 'name'], required: true },
    qty: { aliases: ['cantidad', 'qty', 'quantity'], required: true },
    unitPrice: { aliases: ['preciounitario', 'precio', 'unitprice'], required: true },
    color: { aliases: ['color', 'colornotas', 'colornota'] },
    note: { aliases: ['nota', 'notas', 'observacion', 'observaciones'] }
  });

  const itemsByOrder = {};
  if (detailsSheet.getLastRow() > 1) {
    detailsSheet.getRange(2, 1, detailsSheet.getLastRow() - 1, detailsSheet.getLastColumn())
      .getValues().forEach(function (row) {
        const orderId = String(legacyCell_(row, detailColumns.orderId) || '');
        if (!orderId) return;
        if (!itemsByOrder[orderId]) itemsByOrder[orderId] = [];
        const color = String(legacyCell_(row, detailColumns.color) || '').trim();
        const note = String(legacyCell_(row, detailColumns.note) || '').trim();
        itemsByOrder[orderId].push({
          productId: String(legacyCell_(row, detailColumns.productId) || ''),
          name: String(legacyCell_(row, detailColumns.name) || ''),
          qty: Math.max(0, Number(legacyCell_(row, detailColumns.qty) || 0)),
          unitPrice: Math.max(0, Number(legacyCell_(row, detailColumns.unitPrice) || 0)),
          colorNota: [
            color ? 'Color: ' + color : '',
            note ? 'Nota: ' + note : ''
          ].filter(Boolean).join(' / ')
        });
      });
  }

  if (ordersSheet.getLastRow() < 2) return [];
  const timezone = spreadsheet.getSpreadsheetTimeZone();
  return ordersSheet.getRange(2, 1, ordersSheet.getLastRow() - 1, ordersSheet.getLastColumn())
    .getValues().filter(function (row) {
      return String(legacyCell_(row, orderColumns.id) || '') !== '';
    })
    .map(function (row) {
      const id = String(legacyCell_(row, orderColumns.id) || '');
      return {
        id: id,
        createdAt: sheetDate_(legacyCell_(row, orderColumns.createdAt), timezone),
        fechaEntrega: sheetDate_(legacyCell_(row, orderColumns.fechaEntrega), timezone),
        cliente: String(legacyCell_(row, orderColumns.cliente) || ''),
        whatsapp: String(legacyCell_(row, orderColumns.whatsapp) || ''),
        envio: Math.max(0, Number(legacyCell_(row, orderColumns.envio) || 0)),
        adelanto: Math.max(0, Number(legacyCell_(row, orderColumns.adelanto) || 0)),
        total: Math.max(0, Number(legacyCell_(row, orderColumns.total) || 0)),
        status: normalizeStatus_(legacyCell_(row, orderColumns.status)),
        notas: String(legacyCell_(row, orderColumns.notas) || ''),
        createdBy: String(legacyCell_(row, orderColumns.createdBy) || ''),
        items: itemsByOrder[id] || []
      };
    });
}

function mapLegacyHeaders_(sheet, fields) {
  const columnCount = sheet.getLastColumn();
  if (sheet.getLastRow() < 1 || columnCount < 1) {
    throw new Error('La pestaña antigua "' + sheet.getName() + '" no contiene encabezados.');
  }

  const headers = sheet.getRange(1, 1, 1, columnCount).getValues()[0];
  const normalizedHeaders = headers.map(normalizeHeader_);
  const indexes = {};
  const missing = [];
  Object.keys(fields).forEach(function (fieldName) {
    const definition = fields[fieldName];
    indexes[fieldName] = null;
    for (let i = 0; i < definition.aliases.length; i += 1) {
      const index = normalizedHeaders.indexOf(normalizeHeader_(definition.aliases[i]));
      if (index !== -1) {
        indexes[fieldName] = index;
        break;
      }
    }
    if (definition.required && indexes[fieldName] === null) missing.push(fieldName);
  });

  if (missing.length) {
    throw new Error('No se pudieron reconocer las columnas ' + missing.join(', ') +
      ' en "' + sheet.getName() + '". Encabezados encontrados: ' + headers.join(' | '));
  }
  return indexes;
}

function normalizeHeader_(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]/g, '');
}

function legacyCell_(row, index) {
  return index === null || index === undefined ? '' : row[index];
}

function ensureSheet_(spreadsheet, name, headers) {
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }

  const actual = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  if (headers.some(function (header, index) { return actual[index] !== header; })) {
    throw new Error('Los encabezados de "' + name + '" no coinciden; no se modificaron sus datos.');
  }
  return sheet;
}

function ensureUsersSheet_(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(USERS_SHEET);
  if (!sheet) sheet = spreadsheet.insertSheet(USERS_SHEET);
  if (sheet.getLastRow() === 0) return ensureSheet_(spreadsheet, USERS_SHEET, ADMIN_HEADERS);

  const legacyHeaders = ADMIN_HEADERS.slice(0, -1);
  const columnCount = sheet.getLastColumn();
  if (columnCount === legacyHeaders.length) {
    const actualHeaders = sheet.getRange(1, 1, 1, columnCount).getValues()[0];
    if (legacyHeaders.every(function (header, index) { return actualHeaders[index] === header; })) {
      sheet.getRange(1, ADMIN_HEADERS.length).setValue(ADMIN_HEADERS[ADMIN_HEADERS.length - 1]);
      const rowCount = sheet.getLastRow() - 1;
      if (rowCount > 0) {
        sheet.getRange(2, ADMIN_HEADERS.length, rowCount, 1)
          .setValues(Array.from({ length: rowCount }, function () { return ['admin']; }));
      }
    }
  }
  return ensureSheet_(spreadsheet, USERS_SHEET, ADMIN_HEADERS);
}

function readUsers_() {
  return readUsersFromSheet_(getSheets_().admin);
}

function readUsersFromSheet_(sheet) {
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, ADMIN_HEADERS.length).getValues()
    .map(function (row, index) {
      if (!row[0]) return null;
      const role = String(row[8] || 'admin');
      if (role !== 'admin' && role !== 'pedidos') {
        throw new Error('El perfil de un usuario no es válido en la hoja Administrador.');
      }
      return {
        id: String(row[0]),
        firstName: String(row[1]),
        lastName: String(row[2]),
        email: String(row[3]).trim().toLowerCase(),
        salt: String(row[4]),
        passwordHash: String(row[5]),
        active: row[6] === true || String(row[6]).toLowerCase() === 'true',
        createdAt: String(row[7]),
        role: role,
        rowNumber: index + 2
      };
    })
    .filter(function (user) { return user !== null; });
}

function appendUser_(sheet, user) {
  sheet.appendRow([
    spreadsheetText_(user.id),
    spreadsheetText_(user.firstName),
    spreadsheetText_(user.lastName),
    spreadsheetText_(user.email),
    user.salt,
    user.passwordHash,
    user.active,
    user.createdAt,
    user.role
  ]);
}

function validateUserInput_(userData) {
  const input = userData || {};
  const firstName = String(input.firstName || '').trim();
  const lastName = String(input.lastName || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  const role = String(input.role || '');
  if (!firstName || !lastName) throw new Error('Ingresa nombre y apellido.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Ingresa un correo válido.');
  if (password.length < 12) throw new Error('La clave debe tener al menos 12 caracteres.');
  if (role !== 'admin' && role !== 'pedidos') throw new Error('Selecciona un perfil válido.');
  return { firstName: firstName, lastName: lastName, email: email, password: password, role: role };
}

function createSession_(user) {
  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put(
    sessionCacheKey_(token),
    JSON.stringify(publicUser_(user)),
    SESSION_TTL_SECONDS
  );
  return { token: token, user: publicUser_(user) };
}

function requireUser_(token) {
  if (!token) throw new Error('La sesión expiró. Inicia sesión nuevamente.');
  const cache = CacheService.getScriptCache();
  const userJson = cache.get(sessionCacheKey_(String(token)));
  if (!userJson) throw new Error('La sesión expiró. Inicia sesión nuevamente.');
  const cachedUser = JSON.parse(userJson);
  const user = readUsers_().find(function (entry) { return entry.id === cachedUser.id; });
  if (!user || !user.active) {
    cache.remove(sessionCacheKey_(String(token)));
    throw new Error('La sesión ya no es válida. Inicia sesión nuevamente.');
  }
  return publicUser_(user);
}

function requireAdmin_(token) {
  const user = requireUser_(token);
  if (user.role !== 'admin') throw new Error('Esta operación requiere permisos de administrador.');
  return user;
}

function publicUser_(user) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt
  };
}

function productsForOrderUsers_(products) {
  if (!Array.isArray(products)) return [];
  return products.filter(function (product) { return product && product.id; })
    .map(function (product) {
      return {
        id: String(product.id),
        name: String(product.name || ''),
        salePrice: Number(product.salePrice || 0),
        isQuote: Boolean(product.isQuote)
      };
    });
}

function sessionCacheKey_(token) {
  return 'session:' + hashText_(token);
}

function derivePasswordHash_(password, salt) {
  let bytes = Utilities.newBlob(String(salt) + ':' + String(password)).getBytes();
  for (let i = 0; i < PASSWORD_HASH_ITERATIONS; i += 1) {
    bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  }
  return Utilities.base64Encode(bytes);
}

function hashText_(value) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value),
    Utilities.Charset.UTF_8
  );
  return Utilities.base64EncodeWebSafe(digest).replace(/=+$/g, '');
}

function constantTimeEquals_(left, right) {
  left = String(left || '');
  right = String(right || '');
  let mismatch = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    mismatch |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return mismatch === 0;
}

function readAppData_(sheet) {
  if (sheet.getLastRow() < 2) return null;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, APP_DATA_HEADERS.length).getValues();
  const parts = rows.filter(function (row) { return row[0]; });
  if (!parts.length) return null;
  parts.sort(function (a, b) { return Number(a[1]) - Number(b[1]); });
  return {
    revision: String(parts[0][0]),
    json: parts.map(function (row) { return String(row[2]); }).join('')
  };
}

function writeAppData_(sheet, json, revision) {
  clearDataRows_(sheet, APP_DATA_HEADERS.length);
  const chunkSize = 40000;
  const updatedAt = new Date().toISOString();
  const rows = [];
  for (let offset = 0, part = 0; offset < json.length; offset += chunkSize, part += 1) {
    rows.push([revision, part, spreadsheetText_(json.slice(offset, offset + chunkSize)), updatedAt]);
  }
  if (!rows.length) rows.push([revision, 0, '{}', updatedAt]);
  sheet.getRange(2, 1, rows.length, APP_DATA_HEADERS.length).setValues(rows);
  sheet.getRange(2, 3, rows.length, 1).setNumberFormat('@');
}

function readOrders_(sheets) {
  const itemMap = {};
  if (sheets.details.getLastRow() > 1) {
    sheets.details.getRange(2, 1, sheets.details.getLastRow() - 1, ORDER_DETAIL_HEADERS.length)
      .getValues().forEach(function (row) {
        const orderId = String(row[0] || '');
        if (!orderId) return;
        if (!itemMap[orderId]) itemMap[orderId] = [];
        itemMap[orderId].push({
          productId: String(row[1] || ''),
          name: String(row[2] || ''),
          qty: Number(row[3] || 0),
          unitPrice: Number(row[4] || 0),
          colorNota: String(row[5] || '')
        });
      });
  }

  if (sheets.orders.getLastRow() < 2) return [];
  const timezone = sheets.spreadsheet.getSpreadsheetTimeZone();
  return sheets.orders.getRange(2, 1, sheets.orders.getLastRow() - 1, ORDER_HEADERS.length)
    .getValues().filter(function (row) { return row[0]; }).map(function (row) {
      return {
        id: String(row[0]),
        createdAt: sheetDate_(row[1], timezone),
        fechaEntrega: sheetDate_(row[2], timezone),
        cliente: String(row[3] || ''),
        whatsapp: String(row[4] || ''),
        envio: Number(row[5] || 0),
        adelanto: Number(row[6] || 0),
        total: Number(row[7] || 0),
        status: String(row[8] || 'pendiente'),
        notas: String(row[9] || ''),
        createdBy: String(row[10] || ''),
        items: itemMap[String(row[0])] || []
      };
    });
}

function writeOrders_(sheets, orders) {
  const seen = {};
  const orderRows = [];
  const detailRows = [];

  orders.forEach(function (order) {
    if (!order || !String(order.id || '').trim()) throw new Error('Se recibió un pedido sin identificador.');
    const id = String(order.id).trim();
    if (seen[id]) throw new Error('Hay identificadores de pedido duplicados.');
    seen[id] = true;
    const items = Array.isArray(order.items) ? order.items : [];
    const total = finiteNumber_(order.total, 'total del pedido');
    const advance = finiteNumber_(order.adelanto, 'adelanto');
    const shipping = finiteNumber_(order.envio, 'envío');
    orderRows.push([
      spreadsheetText_(id),
      spreadsheetText_(String(order.createdAt || '')),
      spreadsheetText_(String(order.fechaEntrega || '')),
      spreadsheetText_(String(order.cliente || '')),
      spreadsheetText_(String(order.whatsapp || '')),
      shipping,
      advance,
      total,
      normalizeStatus_(order.status),
      spreadsheetText_(String(order.notas || '')),
      spreadsheetText_(String(order.createdBy || ''))
    ]);
    items.forEach(function (item) {
      const quantity = finiteNumber_(item.qty, 'cantidad');
      const unitPrice = finiteNumber_(item.unitPrice, 'precio unitario');
      detailRows.push([
        spreadsheetText_(id),
        spreadsheetText_(String(item.productId || '')),
        spreadsheetText_(String(item.name || '')),
        quantity,
        unitPrice,
        spreadsheetText_(String(item.colorNota || '')),
        quantity * unitPrice
      ]);
    });
  });

  clearDataRows_(sheets.orders, ORDER_HEADERS.length);
  clearDataRows_(sheets.details, ORDER_DETAIL_HEADERS.length);
  if (orderRows.length) {
    sheets.orders.getRange(2, 1, orderRows.length, ORDER_HEADERS.length).setNumberFormat('@');
    sheets.orders.getRange(2, 1, orderRows.length, ORDER_HEADERS.length).setValues(orderRows);
    sheets.orders.getRange(2, 6, orderRows.length, 3).setNumberFormat('0.00');
  }
  if (detailRows.length) {
    sheets.details.getRange(2, 1, detailRows.length, ORDER_DETAIL_HEADERS.length).setNumberFormat('@');
    sheets.details.getRange(2, 1, detailRows.length, ORDER_DETAIL_HEADERS.length).setValues(detailRows);
    sheets.details.getRange(2, 4, detailRows.length, 3).setNumberFormat('0.00');
  }
}

function finiteNumber_(value, fieldName) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new Error('El campo "' + fieldName + '" debe ser un número válido no negativo.');
  }
  return number;
}

function normalizeStatus_(status) {
  if (status === 'entregado' || status === 'en_proceso') return status;
  return 'pendiente';
}

function sheetDate_(value, timezone) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, timezone, 'yyyy-MM-dd');
  }
  return String(value || '');
}

function clearDataRows_(sheet, columnCount) {
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, columnCount).clearContent();
}
