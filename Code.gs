/**
 * ADH-DHIYAA FINANCE — Google Apps Script API
 * Milestone 1 foundation. Spreadsheet schema + basic API.
 *
 * Setup:
 * 1) Create/import the provided XLSX template into Google Sheets.
 * 2) Extensions > Apps Script; paste this file into Code.gs.
 * 3) Create this project from the target spreadsheet via Extensions > Apps Script.
 * 4) Run setupDatabase() once and authorize.
 * 5) Deploy > New deployment > Web app.
 *
 * NOTE: This starter API is intended for a controlled single-user pilot.
 * Do not store highly sensitive personal data. Before public production use,
 * add a proper identity/authorization layer and review deployment access.
 */

const APP = {
  NAME: "Adh-Dhiyaa Finance",
  TZ: "Asia/Jakarta",
  SHEETS: {
    Settings: ["key","value","description"],
    OpeningBalances: ["balance_id","account_id","effective_date","amount","notes","created_at"],
    Transactions: ["transaction_id","date","account_id","direction","transaction_type","category_id","description","amount","counterparty","payment_method","receipt_id","request_id","reference_no","notes","created_at","updated_at","is_void"],
    CashboxReceipts: ["cashbox_id","date","source_type","amount","collector","notes","transaction_id","created_at"],
    Categories: ["category_id","name","type","parent_category","is_active","sort_order"],
    FundRequests: ["request_id","request_date","period_month","period_year","department","reference_no","status","created_by","known_by","approved_by","total_amount","notes","created_at","updated_at"],
    FundRequestItems: ["item_id","request_id","category_id","description","amount","sort_order"],
    Receipts: ["receipt_id","receipt_no","receipt_date","received_from","recipient_name","purpose","amount","amount_words","payment_method","transaction_id","notes","created_at"],
    ReceiptItems: ["item_id","receipt_id","description","quantity","unit","unit_price","line_total","sort_order"],
    ReceiptStatus: ["receipt_id","status","updated_at","deleted_at"],
    Signatories: ["role","name","title","is_active"],
    Users: ["user_id","username","display_name","role","is_active","created_at"],
    AuditLogs: ["log_id","timestamp","username","action","entity","entity_id","details"]
  }
};

const DEFAULT_CATEGORIES = [
  ["INC-001","Kotak Amal Jumat","INCOME","Penerimaan",1,1],
  ["INC-002","Infaq Jamaah","INCOME","Penerimaan",1,2],
  ["INC-003","Sumbangan Yayasan","INCOME","Penerimaan",1,3],
  ["INC-004","Pengisian Kas DKM","INCOME","Penerimaan",1,4],
  ["INC-005","Penerimaan Lainnya","INCOME","Penerimaan",1,5],
  ["EXP-001","Honor Khatib Jumat","EXPENSE","Honorarium & SDM",1,10],
  ["EXP-002","Honor Imam","EXPENSE","Honorarium & SDM",1,11],
  ["EXP-003","Gaji Marbot","EXPENSE","Honorarium & SDM",1,12],
  ["EXP-004","Honor Pengajar Tahsin","EXPENSE","Honorarium & SDM",1,13],
  ["EXP-005","Honor Kajian","EXPENSE","Kajian & Pendidikan",1,20],
  ["EXP-006","Konsumsi Kajian","EXPENSE","Kajian & Pendidikan",1,21],
  ["EXP-007","Transport Khatib","EXPENSE","Kegiatan Jumat",1,30],
  ["EXP-008","Konsumsi Kegiatan/Rapat","EXPENSE","Konsumsi & Jamuan",1,40],
  ["EXP-009","Konsumsi Tamu","EXPENSE","Konsumsi & Jamuan",1,41],
  ["EXP-010","Kebersihan Taman & Angkat Pasir","EXPENSE","Kebersihan & Pemeliharaan",1,50],
  ["EXP-011","Perawatan AC","EXPENSE","Perawatan & Perbaikan",1,60],
  ["EXP-012","Pemasangan/Perawatan Sound System","EXPENSE","Perawatan & Perbaikan",1,61],
  ["EXP-013","Air Mineral","EXPENSE","Operasional Masjid",1,70],
  ["EXP-014","Parcel Jamaah Sakit","EXPENSE","Sosial & Kemanusiaan",1,80],
  ["EXP-015","Santunan Takziyah","EXPENSE","Sosial & Kemanusiaan",1,81],
  ["EXP-016","Spanduk & Publikasi","EXPENSE","Publikasi & Dokumentasi",1,90],
  ["EXP-017","Desain & Cetak Kupon/Edaran","EXPENSE","Publikasi & Dokumentasi",1,91],
  ["EXP-018","Kegiatan Qurban/Hari Besar Islam","EXPENSE","Kegiatan Hari Besar Islam",1,100],
  ["EXP-019","Pengeluaran Lainnya","EXPENSE","Lainnya",1,999]
];

function setupDatabase() {
  const ss = getSpreadsheet_();
  Object.keys(APP.SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = APP.SHEETS[name];
    if (sh.getLastRow() === 0) sh.appendRow(headers);
    else {
      const current = sh.getRange(1,1,1,headers.length).getValues()[0];
      if (current.join("|") !== headers.join("|")) {
        throw new Error("Header sheet " + name + " tidak sesuai template. Jangan timpa data yang sudah ada.");
      }
    }
    sh.setFrozenRows(1);
    sh.getRange(1,1,1,headers.length).setFontWeight("bold").setBackground("#173B82").setFontColor("#FFFFFF");
  });
  seedIfEmpty_("Categories", DEFAULT_CATEGORIES);
  seedIfEmpty_("Settings", [
    ["app_name","Adh-Dhiyaa Finance","Nama aplikasi"],
    ["organization","Yayasan Adh Dhiyaa","Nama yayasan"],
    ["mosque_name","DKM Masjid Adh-Dhiyaa'","Nama unit"],
    ["address","Jalan Tangkas Raya, Petukangan Selatan","Alamat"],
    ["currency","IDR","Mata uang"],
    ["timezone","Asia/Jakarta","Zona waktu"],
    ["default_cash_account","DKM","Akun kas utama"],
    ["opening_balance_mode","manual","Saldo awal diinput manual"],
    ["approval_mode","simple","Pengajuan dicetak dan diproses manual"],
    ["user_mode","single","Tahap awal satu pengguna"],
    ["pdf_style","modern","Format PDF modern"],
    ["cash_accounts","DKM,KOTAK_AMAL","Kas DKM dan kotak amal terpisah"]
  ]);
  seedIfEmpty_("OpeningBalances", [
    ["OB-DKM-001","DKM","",0,"ISI SALDO AWAL KAS DKM SAAT GO-LIVE",""],
    ["OB-KA-001","KOTAK_AMAL","",0,"ISI SALDO AWAL KOTAK AMAL SAAT GO-LIVE",""]
  ]);
  seedIfEmpty_("Signatories", [
    ["Bendahara DKM","","Bendahara DKM",1],
    ["Bendahara Yayasan","","Bendahara Yayasan",1]
  ]);
  seedIfEmpty_("Users", [["USR-001","admin","Administrator","ADMIN",1,""]]);
  return {ok:true, message:"Database siap", spreadsheetUrl:ss.getUrl()};
}

function doGet(e) {
  const query = (e && e.parameter) || {};
  try {
    // JSONP contract: action + payload (JSON string) + callback.
    // Also accepts legacy flattened query parameters for backward compatibility.
    let payload = {};
    if (query.payload) {
      try { payload = JSON.parse(query.payload); }
      catch (_) { throw new Error("Payload JSON tidak valid."); }
    }
    Object.keys(query).forEach(key => {
      if (!["action","payload","callback"].includes(key) && payload[key] === undefined) payload[key] = query[key];
    });
    const action = query.action || "health";
    const result = route_(action, payload);
    return output_(result, query.callback);
  } catch (err) {
    return output_({ok:false,error:String(err.message || err)}, query.callback);
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const body = JSON.parse(raw);
    const action = body.action || "";
    const result = route_(action, body);
    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ok:false,error:String(err.message || err)}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function route_(action, p) {
  switch (action) {
    case "health": return {ok:true, app:APP.NAME, serverTime:new Date().toISOString()};
    case "bootstrap": return bootstrap_(p);
    case "init": return setupDatabase();
    case "dashboard": return getDashboard_(p.month, p.year);
    case "listTransactions": return listRows_("Transactions", p);
    case "createTransaction": return createTransaction_(p);
    case "updateTransaction": return updateRow_("Transactions", "transaction_id", p);
    case "voidTransaction": return voidTransaction_(p);
    case "listCategories": return listRows_("Categories", p);
    case "listCashbox": return listRows_("CashboxReceipts", p);
    case "createCashboxReceipt": return createCashboxReceipt_(p);
    case "listFundRequests": return listFundRequestsWithItems_();
    case "createFundRequest": return createFundRequest_(p);
    case "listReceipts": return listReceiptsWithItems_();
    case "createReceipt": return createReceipt_(p);
    case "updateReceipt": return updateReceipt_(p);
    case "voidReceipt": return voidReceipt_(p);
    case "getSettings": return getSettings_();
    default: throw new Error("Aksi tidak dikenal: " + action);
  }
}

function bootstrap_(p) {
  const dashboard = getDashboard_(p.month, p.year);
  return {
    ok: true,
    serverTime: new Date().toISOString(),
    data: {
      dashboard: dashboard.data || {},
      // Riwayat lengkap; filter periode hanya berlaku untuk ringkasan dashboard.
      transactions: readObjects_("Transactions").filter(r => String(r.is_void) !== "1"),
      cashbox: readObjects_("CashboxReceipts"),
      categories: readObjects_("Categories").filter(r => String(r.is_active) !== "0"),
      requests: listFundRequestsWithItems_(),
      receipts: listReceiptsWithItems_()
    }
  };
}

function dateKey_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, APP.TZ, "yyyy-MM-dd");
  }
  if (typeof value === "number" && isFinite(value)) {
    const d = new Date(Date.UTC(1899, 11, 30) + value * 86400000);
    return Utilities.formatDate(d, "UTC", "yyyy-MM-dd");
  }
  const s = String(value || "").trim();
  let m = s.match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})/);
  if (m) return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
  m = s.match(/^(\\d{1,2})[\\/.-](\\d{1,2})[\\/.-](\\d{4})$/);
  if (m) return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
  return "";
}


/**
 * Aturan kas aplikasi: DEBIT = uang masuk (IN), KREDIT = uang keluar (OUT).
 * Nilai internal IN/OUT dipertahankan agar kompatibel dengan data yang sudah ada.
 */
function normalizeDirection_(value) {
  const v = String(value || "").trim().toUpperCase();
  if (["IN", "DEBIT", "MASUK", "UANG MASUK"].includes(v)) return "IN";
  if (["OUT", "CREDIT", "KREDIT", "KELUAR", "UANG KELUAR"].includes(v)) return "OUT";
  throw new Error("Posisi transaksi harus Debit (uang masuk) atau Kredit (uang keluar).");
}

function createTransaction_(p) {
  requireFields_(p, ["date","account_id","direction","description","amount"]);
  const amount = Number(p.amount);
  if (!(amount > 0)) throw new Error("Nominal harus lebih dari 0.");
  if (!["DKM","KOTAK_AMAL"].includes(p.account_id)) throw new Error("account_id harus DKM atau KOTAK_AMAL.");
  const direction = normalizeDirection_(p.direction);
  const id = uid_("TRX");
  const now = new Date().toISOString();
  append_("Transactions", [
    id,p.date,p.account_id,direction,p.transaction_type || "NORMAL",
    p.category_id || "",p.description,amount,p.counterparty || "",
    p.payment_method || "Tunai",p.receipt_id || "",p.request_id || "",
    p.reference_no || "",p.notes || "",now,now,0
  ]);
  audit_("CREATE","Transactions",id,p.description || "");
  return {ok:true,transaction_id:id};
}

function createCashboxReceipt_(p) {
  requireFields_(p, ["date","amount"]);
  const amount = Number(p.amount);
  if (!(amount > 0)) throw new Error("Nominal harus lebih dari 0.");
  const trx = createTransaction_({
    date:p.date, account_id:"KOTAK_AMAL", direction:"IN",
    transaction_type:"CASHBOX_RECEIPT", category_id:"INC-001",
    description:p.source_type || "Kotak Amal Jumat", amount:amount,
    counterparty:p.collector || "", payment_method:"Tunai", notes:p.notes || ""
  });
  const id = uid_("CBX");
  append_("CashboxReceipts",[id,p.date,p.source_type || "Kotak Amal Jumat",amount,p.collector || "",p.notes || "",trx.transaction_id,new Date().toISOString()]);
  return {ok:true,cashbox_id:id,transaction_id:trx.transaction_id};
}

function createFundRequest_(p) {
  requireFields_(p, ["request_date","period_month","period_year","items"]);
  if (!Array.isArray(p.items) || !p.items.length) throw new Error("Minimal satu item pengajuan.");
  const id = uid_("REQ");
  const total = p.items.reduce((s,x)=>s + Number(x.amount || 0),0);
  if (!(total > 0)) throw new Error("Total pengajuan harus lebih dari 0.");
  const now = new Date().toISOString();
  append_("FundRequests",[id,p.request_date,p.period_month,p.period_year,p.department || "DKM MASJID ADH-DHIYAA'",p.reference_no || id,"DRAFT",p.created_by || "",p.known_by || "",p.approved_by || "",total,p.notes || "",now,now]);
  p.items.forEach((x,i)=>append_("FundRequestItems",[uid_("ITEM"),id,x.category_id || "",x.description || "",Number(x.amount || 0),i+1]));
  audit_("CREATE","FundRequests",id,"Total " + total);
  return {ok:true,request_id:id,total_amount:total};
}

function createReceipt_(p) {
  requireFields_(p, ["receipt_date","recipient_name"]);
  const items = Array.isArray(p.items) ? p.items : [];
  if (!items.length && !(Number(p.amount) > 0)) throw new Error("Tambahkan minimal satu item kuitansi.");
  const normalized = items.map((x,i) => {
    const quantity = Number(x.quantity || 1);
    const unitPrice = Number(x.unit_price || 0);
    if (!String(x.description || "").trim()) throw new Error("Nama item kuitansi wajib diisi.");
    if (!(quantity > 0) || unitPrice < 0) throw new Error("Qty harus lebih dari 0 dan harga tidak boleh negatif.");
    return {description:String(x.description).trim(),quantity,unit:String(x.unit || "pcs"),unit_price:unitPrice,line_total:quantity*unitPrice,sort_order:i+1};
  });
  const amount = normalized.length ? normalized.reduce((s,x)=>s+x.line_total,0) : Number(p.amount);
  if (!(amount > 0)) throw new Error("Total kuitansi harus lebih dari 0.");
  const id = uid_("RCT");
  const receiptNo = p.receipt_no || ("KWT-" + Utilities.formatDate(new Date(p.receipt_date),APP.TZ,"yyyyMMdd") + "-" + id.slice(-5));
  const purpose = normalized.map(x=>x.description).join(", ") || String(p.purpose || "Penerimaan");
  append_("Receipts",[id,receiptNo,p.receipt_date,p.received_from || "Bendahara DKM",p.recipient_name,purpose,amount,p.amount_words || "",p.payment_method || "Tunai",p.transaction_id || "",p.notes || "",new Date().toISOString()]);
  normalized.forEach(x=>append_("ReceiptItems",[uid_("RIT"),id,x.description,x.quantity,x.unit,x.unit_price,x.line_total,x.sort_order]));
  append_("ReceiptStatus",[id,"ACTIVE",new Date().toISOString(),""]);
  audit_("CREATE","Receipts",id,receiptNo+"; items="+normalized.length);
  return {ok:true,receipt_id:id,receipt_no:receiptNo,total_amount:amount};
}

function listReceiptsWithItems_(includeDeleted) {
  const items = readObjects_("ReceiptItems");
  const statuses = readObjects_("ReceiptStatus");
  const statusById = {};
  statuses.forEach(s => statusById[String(s.receipt_id)] = s);
  return readObjects_("Receipts").map(r => {
    const status = statusById[String(r.receipt_id)] || {status:"ACTIVE"};
    const children = items.filter(x=>String(x.receipt_id)===String(r.receipt_id))
      .sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0));
    if (!children.length && r.purpose) children.push({description:r.purpose,quantity:1,unit:"paket",unit_price:Number(r.amount||0),line_total:Number(r.amount||0),sort_order:1});
    return Object.assign({},r,{items:children,status:status.status||"ACTIVE",deleted_at:status.deleted_at||""});
  }).filter(r => includeDeleted || String(r.status).toUpperCase() !== "DELETED");
}

function updateReceipt_(p) {
  requireFields_(p,["receipt_id","receipt_date","recipient_name"]);
  const id=String(p.receipt_id);
  const receipts=getSpreadsheet_().getSheetByName("Receipts");
  if(!receipts) throw new Error("Sheet Receipts tidak ditemukan.");
  const values=receipts.getDataRange().getValues();
  if(!values.length) throw new Error("Sheet Receipts kosong.");
  const headers=values[0], idCol=headers.indexOf("receipt_id");
  let rowNo=-1;
  for(let i=1;i<values.length;i++) if(String(values[i][idCol])===id){rowNo=i+1;break;}
  if(rowNo<0) throw new Error("Kuitansi tidak ditemukan.");
  const items=Array.isArray(p.items)?p.items:[];
  if(!items.length) throw new Error("Minimal satu item kuitansi harus tersedia.");
  const normalized=items.map((x,i)=>{
    const quantity=Number(x.quantity||1), unitPrice=Number(x.unit_price||0);
    if(!String(x.description||"").trim()) throw new Error("Uraian item wajib diisi.");
    if(!(quantity>0)||unitPrice<0) throw new Error("Qty harus lebih dari 0 dan harga tidak boleh negatif.");
    return {description:String(x.description).trim(),quantity,unit:String(x.unit||"pcs"),unit_price:unitPrice,line_total:quantity*unitPrice,sort_order:i+1};
  });
  const amount=normalized.reduce((s,x)=>s+x.line_total,0);
  if(!(amount>0)) throw new Error("Total kuitansi harus lebih dari 0.");
  const purpose=normalized.map(x=>x.description).join(", ");
  const updates={receipt_date:p.receipt_date,received_from:p.received_from||"Bendahara DKM",recipient_name:p.recipient_name,purpose,amount,amount_words:p.amount_words||"",payment_method:p.payment_method||"Tunai",notes:p.notes||""};
  headers.forEach((h,j)=>{if(Object.prototype.hasOwnProperty.call(updates,h)) receipts.getRange(rowNo,j+1).setValue(updates[h]);});
  const itemSheet=getSpreadsheet_().getSheetByName("ReceiptItems");
  if(!itemSheet) throw new Error("Sheet ReceiptItems belum tersedia. Jalankan setupDatabase() satu kali.");
  const itemValues=itemSheet.getDataRange().getValues(), itemHeaders=itemValues[0]||[], receiptCol=itemHeaders.indexOf("receipt_id");
  for(let i=itemValues.length-1;i>=1;i--) if(String(itemValues[i][receiptCol])===id) itemSheet.deleteRow(i+1);
  normalized.forEach(x=>append_("ReceiptItems",[uid_("RIT"),id,x.description,x.quantity,x.unit,x.unit_price,x.line_total,x.sort_order]));
  setReceiptStatus_(id,"ACTIVE","");
  audit_("UPDATE","Receipts",id,"Updated header and "+normalized.length+" items");
  return {ok:true,updated:true,receipt_id:id,total_amount:amount};
}

function voidReceipt_(p) {
  requireFields_(p,["receipt_id"]);
  const id=String(p.receipt_id);
  const exists=readObjects_("Receipts").some(r=>String(r.receipt_id)===id);
  if(!exists) throw new Error("Kuitansi tidak ditemukan.");
  setReceiptStatus_(id,"DELETED",new Date().toISOString());
  audit_("VOID","Receipts",id,"Soft delete; receipt and items retained");
  return {ok:true,deleted:true,receipt_id:id};
}

function setReceiptStatus_(id,status,deletedAt) {
  const sh=getSpreadsheet_().getSheetByName("ReceiptStatus");
  if(!sh) throw new Error("Sheet ReceiptStatus belum tersedia. Jalankan setupDatabase() satu kali.");
  const vals=sh.getDataRange().getValues(), headers=vals[0]||[];
  const idCol=headers.indexOf("receipt_id");
  for(let i=1;i<vals.length;i++) if(String(vals[i][idCol])===String(id)){
    sh.getRange(i+1,headers.indexOf("status")+1).setValue(status);
    sh.getRange(i+1,headers.indexOf("updated_at")+1).setValue(new Date().toISOString());
    sh.getRange(i+1,headers.indexOf("deleted_at")+1).setValue(deletedAt||"");
    return;
  }
  append_("ReceiptStatus",[id,status,new Date().toISOString(),deletedAt||""]);
}

function listFundRequestsWithItems_() {
  const items = readObjects_("FundRequestItems");
  return readObjects_("FundRequests").map(r => Object.assign({},r,{
    items:items.filter(x=>String(x.request_id)===String(r.request_id))
      .sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0))
  }));
}

function getDashboard_(month, year) {
  const now = new Date();
  const m = Number(month || Utilities.formatDate(now,APP.TZ,"M"));
  const y = Number(year || Utilities.formatDate(now,APP.TZ,"yyyy"));
  const prefix = y + "-" + ("0" + m).slice(-2);

  const allTx = readObjects_("Transactions").filter(r => String(r.is_void) !== "1");
  const monthlyTx = allTx.filter(r => dateKey_(r.date).slice(0,7) === prefix);
  const opening = readObjects_("OpeningBalances");
  const balances = {DKM:0,KOTAK_AMAL:0};

  opening.forEach(r => {
    if (balances[r.account_id] !== undefined) balances[r.account_id] += Number(r.amount || 0);
  });
  // Saldo akumulatif menghitung seluruh transaksi aktif, bukan hanya bulan terpilih.
  allTx.forEach(r => {
    const a = r.account_id, amt = Number(r.amount || 0);
    const direction = normalizeDirection_(r.direction);
    if (direction === "IN" && balances[a] !== undefined) balances[a] += amt;
    if (direction === "OUT" && balances[a] !== undefined) balances[a] -= amt;
  });

  const totals = {income:0,expense:0,accounts:balances};
  monthlyTx.forEach(r => {
    const amt = Number(r.amount || 0);
    const direction = normalizeDirection_(r.direction);
    if (direction === "IN") totals.income += amt;
    if (direction === "OUT") totals.expense += amt;
  });
  totals.total_balance = balances.DKM + balances.KOTAK_AMAL;
  totals.month = m;
  totals.year = y;
  return {ok:true,data:totals};
}

function listRows_(sheet, p) {
  let rows = readObjects_(sheet);
  if (p.account_id) rows = rows.filter(r => r.account_id === p.account_id);
  if (p.month && p.year) {
    const prefix = p.year + "-" + ("0"+p.month).slice(-2);
    rows = rows.filter(r => dateKey_(r.date || r.request_date || r.receipt_date).slice(0,7) === prefix);
  }
  return {ok:true,data:rows};
}

function updateRow_(sheet,key,p) {
  requireFields_(p,[key]);
  const sh = getSpreadsheet_().getSheetByName(sheet);
  const values = sh.getDataRange().getValues();
  const headers = values[0];
  const keyCol = headers.indexOf(key);
  for (let i=1;i<values.length;i++) {
    if (String(values[i][keyCol]) === String(p[key])) {
      headers.forEach((h,j)=>{ if (Object.prototype.hasOwnProperty.call(p,h) && h !== key) { const value = (sheet === "Transactions" && h === "direction") ? normalizeDirection_(p[h]) : p[h]; sh.getRange(i+1,j+1).setValue(value); } });
      const updatedCol = headers.indexOf("updated_at");
      if (updatedCol >= 0) sh.getRange(i+1,updatedCol+1).setValue(new Date().toISOString());
      audit_("UPDATE",sheet,p[key],"Updated fields");
      return {ok:true,updated:true};
    }
  }
  throw new Error("Data tidak ditemukan.");
}

function voidTransaction_(p) {
  requireFields_(p,["transaction_id"]);
  const sh=getSpreadsheet_().getSheetByName("Transactions");
  const vals=sh.getDataRange().getValues(), headers=vals[0], keyCol=headers.indexOf("transaction_id"), voidCol=headers.indexOf("is_void");
  for(let i=1;i<vals.length;i++) if(String(vals[i][keyCol])===String(p.transaction_id)){
    sh.getRange(i+1,voidCol+1).setValue(1);
    sh.getRange(i+1,headers.indexOf("updated_at")+1).setValue(new Date().toISOString());
    audit_("VOID","Transactions",p.transaction_id,"Soft void; record retained");
    return {ok:true,voided:true};
  }
  throw new Error("Transaksi tidak ditemukan.");
}

function getSettings_() {
  const rows=readObjects_("Settings"), result={};
  rows.forEach(r=>result[r.key]=r.value);
  return {ok:true,data:result};
}
function readObjects_(name) {
  const sh=getSpreadsheet_().getSheetByName(name);
  if(!sh || sh.getLastRow()<2) return [];
  const v=sh.getDataRange().getValues(), h=v.shift();
  return v.filter(row=>row.some(x=>x!=="")).map(row=>{const o={};h.forEach((k,i)=>o[k]=row[i]);return o;});
}
function append_(name,row) { getSpreadsheet_().getSheetByName(name).appendRow(row); }
function seedIfEmpty_(name,rows) {
  const sh=getSpreadsheet_().getSheetByName(name);
  if(sh.getLastRow()===1 && rows.length) sh.getRange(2,1,rows.length,rows[0].length).setValues(rows);
}
function requireFields_(p,fields) { fields.forEach(k=>{if(p[k]===undefined || p[k]===null || p[k]==="") throw new Error("Field wajib: "+k);}); }
function uid_(prefix) { return prefix+"-"+Utilities.getUuid().replace(/-/g,"").slice(0,12).toUpperCase(); }
function audit_(action,entity,id,details) {
  append_("AuditLogs",[uid_("LOG"),new Date().toISOString(),"admin",action,entity,id,String(details || "")]);
}
function getSpreadsheet_() {
  // Container-bound connection, mengikuti pola koneksi Damai IV.
  // Spreadsheet tujuan adalah file tempat project Apps Script ini dibuat.
  // Tidak memakai Spreadsheet ID, openById(), atau Script Properties.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      "Spreadsheet aktif tidak ditemukan. Buat project melalui Extensions > Apps Script dari Spreadsheet database yang akan digunakan."
    );
  }
  return ss;
}
function output_(obj,callback) {
  const json=JSON.stringify(obj);
  if(callback) {
    if(!/^[a-zA-Z_$][0-9a-zA-Z_$\.]*$/.test(callback)) throw new Error("Callback tidak valid.");
    return ContentService.createTextOutput(callback+"("+json+");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}


/**
 * Jalankan SATU KALI setelah deploy Code.gs baru.
 * Hanya memastikan dua sheet pendukung kuitansi tersedia; tidak menghapus data.
 */
function ensureReceiptManagementSheets_() {
  const ss = getSpreadsheet_();
  const definitions = {
    ReceiptItems: ["item_id","receipt_id","description","quantity","unit","unit_price","line_total","sort_order"],
    ReceiptStatus: ["receipt_id","status","updated_at","deleted_at"]
  };
  Object.keys(definitions).forEach(name => {
    const headers = definitions[name];
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(headers);
      sh.setFrozenRows(1);
      return;
    }
    const current = sh.getRange(1,1,1,headers.length).getValues()[0];
    if (current.join("|") !== headers.join("|")) {
      throw new Error("Header sheet " + name + " tidak sesuai. Tidak ada data yang diubah.");
    }
  });
  return "ReceiptItems dan ReceiptStatus siap digunakan.";
}
