/** Damai IV Business Manager - Google Sheets API
 * Install: Extensions > Apps Script, paste this file, save, deploy as Web App.
 * JSONP endpoint for static Vercel frontend.
 */
const SHEETS = {
  transactions: ['id','date','type','description','amount','account','toAccount','channel','qty','category','note','createdAt'],
  shopping: ['id','date','name','qty','unit','cost','note','status','createdAt','category'],
  products: ['id','name','unit','stock','minStock','price','updatedAt'],
  debts: ['id','kind','name','amount','remaining','date','due','note','status','createdAt'],
  settlements: ['id','debtId','date','amount','createdAt']
};

const DATE_FIELDS = {
  transactions: ['date'],
  shopping: ['date'],
  debts: ['date','due'],
  settlements: ['date']
};

function doGet(e) {
  const p = e && e.parameter ? e.parameter : {};
  const callback = String(p.callback || '');
  let result;
  try {
    const payload = p.payload ? JSON.parse(p.payload) : {};
    result = route_(String(p.action || 'bootstrap'), payload);
  } catch (err) {
    result = { ok:false, error:String(err && err.message ? err.message : err) };
  }
  const json = JSON.stringify(result);
  if (callback && /^[A-Za-z_$][\w$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e) { return doGet(e); }

function route_(action, p) {
  ensureSheets_();
  switch (action) {
    case 'initialize': return {ok:true, message:'Database siap', data:readAll_()};
    case 'bootstrap': return {ok:true, serverTime:new Date().toISOString(), data:readAll_()};
    case 'saveTransaction': return {ok:true, row:append_('transactions', Object.assign({id:id_(),createdAt:new Date().toISOString()},p))};
    case 'bulkSaveTransactions': return bulkSaveTransactions_(p);
    case 'updateTransaction': updateById_('transactions',p.id,withoutKeys_(p,['id'])); return {ok:true};
    case 'deleteTransaction': deleteById_('transactions',p.id); return {ok:true};
    case 'saveShopping': return {ok:true, row:append_('shopping', Object.assign({id:id_(),status:'Belum dibeli',createdAt:new Date().toISOString()},p))};
    case 'updateShopping': updateById_('shopping',p.id,withoutKeys_(p,['id'])); return {ok:true};
    case 'deleteShopping': deleteById_('shopping',p.id); return {ok:true};
    case 'saveProduct': return {ok:true, row:append_('products',Object.assign({id:id_(),updatedAt:new Date().toISOString()},p))};
    case 'stockMove': return stockMove_(p);
    case 'saveDebt': return {ok:true,row:append_('debts',Object.assign({id:id_(),remaining:Number(p.amount)||0,status:'Belum lunas',createdAt:new Date().toISOString()},p))};
    case 'settleDebt': return settleDebt_(p);
    default: throw new Error('Aksi tidak dikenal: '+action);
  }
}
function ensureSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1,1,1,SHEETS[name].length).setValues([SHEETS[name]]);
      sh.setFrozenRows(1);
      sh.getRange(1,1,1,SHEETS[name].length).setFontWeight('bold').setBackground('#244d3b').setFontColor('#ffffff');
      sh.autoResizeColumns(1,SHEETS[name].length);
    } else {
      // Add newly introduced columns at the end; existing records remain untouched.
      const currentHeaders = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
      const missing = SHEETS[name].filter(h => currentHeaders.indexOf(h) === -1);
      if (missing.length) {
        const start = currentHeaders.length + 1;
        sh.getRange(1,start,1,missing.length).setValues([missing]);
        sh.getRange(1,start,1,missing.length).setFontWeight('bold').setBackground('#244d3b').setFontColor('#ffffff');
        sh.autoResizeColumns(start,missing.length);
      }
    }
  });
}

/**
 * Read date columns with getDisplayValues(), not Date objects from getValues().
 * This avoids timezone conversion shifting a date-only cell by one day.
 * Other fields continue using getValues() to preserve numbers and types.
 */
function readAll_() {
  const out = {};
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  Object.keys(SHEETS).forEach(name => {
    const sh = ss.getSheetByName(name);
    const range = sh.getDataRange();
    const values = range.getValues();
    const displayed = range.getDisplayValues();
    const headers = values.shift() || [];
    displayed.shift();

    out[name] = values
      .map((row, rowIndex) => {
        if (!row.some(v => v !== '' && v !== null)) return null;
        const o = {};
        headers.forEach((h, colIndex) => {
          const v = row[colIndex];
          if ((DATE_FIELDS[name] || []).includes(h)) {
            // Use the visible spreadsheet value to preserve its calendar date.
            o[h] = normalizeSheetDate_(displayed[rowIndex][colIndex], v);
          } else {
            o[h] = v;
          }
        });
        return o;
      })
      .filter(Boolean);
  });
  return out;
}

/**
 * Convert a displayed Sheets date into YYYY-MM-DD without timezone math.
 * Supports ISO (2026-11-26), Indonesian (26/11/2026), and Date fallback.
 */
function normalizeSheetDate_(displayValue, rawValue) {
  const s = String(displayValue || '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return m[1] + '-' + pad2_(m[2]) + '-' + pad2_(m[3]);

  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return m[3] + '-' + pad2_(m[2]) + '-' + pad2_(m[1]);

  if (rawValue instanceof Date && !isNaN(rawValue.getTime())) {
    // Last-resort fallback: use UTC calendar components, not local formatting.
    return rawValue.getUTCFullYear() + '-' +
      pad2_(rawValue.getUTCMonth() + 1) + '-' +
      pad2_(rawValue.getUTCDate());
  }

  // Date cells that are blank remain blank; do not substitute today's date.
  return s;
}
function pad2_(v) { return String(v).padStart(2, '0'); }

function bulkSaveTransactions_(p) {
  const rows = Array.isArray(p.rows) ? p.rows : [];
  if (!rows.length) throw new Error('Tidak ada baris transaksi untuk diimpor.');
  if (rows.length > 20) throw new Error('Maksimal 20 transaksi per batch.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('transactions');
    const headers = SHEETS.transactions;
    const now = new Date().toISOString();
    const values = rows.map(item => {
      if (!item.date || !item.description || !(Number(item.amount) > 0)) {
        throw new Error('Ada transaksi dengan tanggal, keterangan, atau nominal tidak valid.');
      }
      const obj = Object.assign({id:id_(),type:'expense',createdAt:now},item);
      return headers.map(h => obj[h] === undefined ? '' : obj[h]);
    });
    const startRow = sh.getLastRow() + 1;
    sh.getRange(startRow,1,values.length,headers.length).setValues(values);
    return {ok:true, imported:values.length};
  } finally {
    lock.releaseLock();
  }
}
function append_(name,obj) {
  const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  const headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  const row=headers.map(h=>obj[h]===undefined?'':obj[h]);
  sh.appendRow(row); return obj;
}
function updateById_(name,id,changes) {
  const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name), vals=sh.getDataRange().getValues(), headers=vals[0];
  const idCol=headers.indexOf('id');
  for(let r=1;r<vals.length;r++) if(String(vals[r][idCol])===String(id)) {
    Object.keys(changes).forEach(k=>{const c=headers.indexOf(k);if(c>=0)sh.getRange(r+1,c+1).setValue(changes[k]);}); return;
  }
  throw new Error('Data tidak ditemukan');
}
function withoutKeys_(obj,keys){const out={};Object.keys(obj||{}).forEach(k=>{if(keys.indexOf(k)===-1)out[k]=obj[k];});return out;}
function deleteById_(name,id) {
  const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name), vals=sh.getDataRange().getValues(), headers=vals[0]||[];
  const idCol=headers.indexOf('id');
  if(idCol<0)throw new Error('Kolom ID tidak ditemukan');
  for(let r=1;r<vals.length;r++) if(String(vals[r][idCol])===String(id)) { sh.deleteRow(r+1); return true; }
  throw new Error('Data tidak ditemukan');
}
function stockMove_(p) {
  const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('products'), vals=sh.getDataRange().getValues(), h=vals[0];
  const idCol=h.indexOf('id'),stockCol=h.indexOf('stock'),updatedCol=h.indexOf('updatedAt');
  for(let r=1;r<vals.length;r++) if(String(vals[r][idCol])===String(p.id)) {
    let current=Number(vals[r][stockCol])||0,qty=Number(p.qty)||0;
    if(p.movement==='Masuk')current+=qty; else if(p.movement==='Keluar')current-=qty; else current=qty;
    if(current<0)throw new Error('Stok tidak boleh negatif');
    sh.getRange(r+1,stockCol+1).setValue(current);sh.getRange(r+1,updatedCol+1).setValue(new Date().toISOString());
    return {ok:true,stock:current};
  }
  throw new Error('Bahan tidak ditemukan');
}
function settleDebt_(p) {
  const sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('debts'), vals=sh.getDataRange().getValues(), h=vals[0];
  const idCol=h.indexOf('id'),remainingCol=h.indexOf('remaining'),statusCol=h.indexOf('status');
  for(let r=1;r<vals.length;r++) if(String(vals[r][idCol])===String(p.id)) {
    const remaining=Number(vals[r][remainingCol])||0, amount=Number(p.amount)||0;
    if(amount<=0||amount>remaining)throw new Error('Nominal pelunasan tidak valid');
    const next=remaining-amount;sh.getRange(r+1,remainingCol+1).setValue(next);sh.getRange(r+1,statusCol+1).setValue(next===0?'Lunas':'Belum lunas');
    append_('settlements',{id:id_(),debtId:p.id,date:p.date||new Date(),amount,createdAt:new Date().toISOString()});
    return {ok:true,remaining:next};
  }
  throw new Error('Utang/piutang tidak ditemukan');
}
function id_(){return Utilities.getUuid();}
