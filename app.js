(() => {
"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const CENTRAL_ENDPOINT=String(window.ADH_DHIYAA_CONFIG?.endpoint||"").trim();
const DEFAULT_API=CENTRAL_ENDPOINT;
const readSaved=(key,fallback="")=>{try{return localStorage.getItem(key)??fallback}catch(_){return fallback}};
const state={page:"Dashboard",month:new Date().getMonth()+1,year:new Date().getFullYear(),data:null,tx:[],cash:[],cats:[],requests:[],receipts:[],selectedReceipt:null,loading:false,status:"checking",error:"",search:"",modal:"",busy:false,toast:"",refreshTimer:null,syncing:false,lastSyncAt:null,lastSyncServerTime:null,apiMode:readSaved("adhdhiyaa_api_mode","auto"),manualApi:readSaved("adhdhiyaa_manual_api","")};
const apiUrl=()=>String(state.apiMode==="manual"?state.manualApi:(window.ADH_DHIYAA_CONFIG?.endpoint||DEFAULT_API||"")).trim();
const isDebit=d=>["IN","DEBIT"].includes(String(d||"").toUpperCase());
const directionLabel=d=>isDebit(d)?"Debit · Uang Masuk":"Kredit · Uang Keluar";
const lastSyncLabel=()=>state.lastSyncAt?new Date(state.lastSyncAt).toLocaleString("id-ID",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"}):"Belum pernah berhasil sinkronisasi";
const money=n=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n||0));
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};
const fmt=d=>{if(!d)return "—";const x=new Date(String(d).slice(0,10)+"T00:00:00");return isNaN(x)?"—":x.toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric"})};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nav=[["OVERVIEW",["Dashboard"]],["KEUANGAN",["Kas Masjid","Kotak Amal","Transaksi"]],["ADMINISTRASI",["Pengajuan Dana","Kuitansi"]],["PELAPORAN",["Laporan Keuangan"]],["PENGATURAN",["Pengaturan"]]];
function jsonp(params){
 return new Promise((resolve,reject)=>{
  const cb="adhdhiyaa_cb_"+Date.now()+"_"+Math.floor(Math.random()*9999);
  const script=document.createElement("script");
  const timer=setTimeout(()=>{cleanup();reject(new Error("Waktu koneksi habis. Periksa URL Apps Script dan akses deployment."))},25000);
  function cleanup(){clearTimeout(timer);delete window[cb];script.remove()}
  window[cb]=data=>{cleanup();if(data&&data.ok===false)reject(new Error(data.error||"Permintaan gagal"));else resolve(data)};
  const url=apiUrl();
  if(!url){cleanup();reject(new Error("URL Web App belum diatur pada config.js."));return}
  const query={...params,callback:cb};
  script.src=url+(url.includes("?")?"&":"?")+new URLSearchParams(query).toString();
  script.onerror=()=>{cleanup();reject(new Error("Tidak dapat menghubungi Apps Script. Pastikan URL deployment benar dan akses disetel Anyone."))};
  document.body.appendChild(script);
 });
}
function gasCall(action,payload={}){return jsonp({action,payload:JSON.stringify(payload)});}
const api={
 dashboard:(m,y)=>gasCall("dashboard",{month:m,year:y}),transactions:(m,y)=>gasCall("listTransactions",{month:m,year:y}),
 cashbox:(m,y)=>gasCall("listCashbox",{month:m,year:y}),categories:()=>gasCall("listCategories"),
 requests:()=>gasCall("listFundRequests"),receipts:()=>gasCall("listReceipts"),
 createTransaction:d=>gasCall("createTransaction",d),updateTransaction:d=>gasCall("updateTransaction",d),voidTransaction:d=>gasCall("voidTransaction",d),createCashbox:d=>gasCall("createCashboxReceipt",d),
 createRequest:d=>gasCall("createFundRequest",d),createReceipt:d=>gasCall("createReceipt",d),updateReceipt:d=>gasCall("updateReceipt",d),voidReceipt:d=>gasCall("voidReceipt",d)
};
async function load(){
 if(!apiUrl()){state.status="error";state.error="URL Web App belum diatur. Periksa config.js.";render();return}
 state.loading=true;state.error="";render();
 try{
  const response=await gasCall("bootstrap",{month:state.month,year:state.year});
  const data=response.data||{};
  state.data=data.dashboard||{};state.tx=data.transactions||[];state.cash=data.cashbox||[];
  state.cats=data.categories||[];state.requests=data.requests||[];state.receipts=data.receipts||[];
  state.status="connected";state.lastSyncAt=Date.now();state.lastSyncServerTime=response.serverTime||null;
 }catch(e){state.error=e.message;state.status="error"}finally{state.loading=false;render()}
}
async function refreshDashboardOnly(){
 try{
  const response=await gasCall("dashboard",{month:state.month,year:state.year});
  state.data=response.data||{};
 }catch(err){state.error="Data transaksi tersimpan, tetapi ringkasan dashboard gagal diperbarui: "+err.message}
}
async function syncInBackground(){
 if(state.syncing||state.loading||state.busy||state.modal||!apiUrl()||document.visibilityState!=="visible")return;
 state.syncing=true;
 try{
  const response=await gasCall("bootstrap",{month:state.month,year:state.year});
  const data=response.data||{};
  state.data=data.dashboard||{};
  state.tx=data.transactions||[];
  state.cash=data.cashbox||[];
  state.cats=data.categories||[];
  state.requests=data.requests||[];
  state.receipts=data.receipts||[];
  state.status="connected";state.error="";state.lastSyncAt=Date.now();state.lastSyncServerTime=response.serverTime||null;
  render();
 }catch(e){state.status="error";state.error=e.message;render()}
 finally{state.syncing=false}
}
function startRealtimeSync(){
 if(state.refreshTimer)clearInterval(state.refreshTimer);
 state.refreshTimer=setInterval(syncInBackground,10000);
 document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="visible")syncInBackground();
 });
}
function categoryName(id){
 const c=state.cats.find(x=>String(x.category_id)===String(id));
 return c?.name||id||"Tanpa kategori";
}
function updateLocalTransaction(id,patch){
 const index=state.tx.findIndex(x=>String(x.transaction_id)===String(id));
 if(index>=0)state.tx[index]={...state.tx[index],...patch};
}

function head(title,desc,action="",period=false){return `<div class="pageHead"><div><small class="eyebrow">ADH-DHIYAA' FINANCE / MANAGEMENT</small><h1>${title}</h1><p>${desc}</p></div><div class="headActions">${period?periodUI():""}${action}</div></div>`}
function periodUI(){return `<div class="period">◷ <select id="month">${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${state.month===i+1?"selected":""}>${new Date(2020,i).toLocaleDateString("id-ID",{month:"long"})}</option>`).join("")}</select><select id="year">${[state.year-1,state.year,state.year+1].map(y=>`<option ${state.year===y?"selected":""}>${y}</option>`).join("")}</select></div>`}
function btn(label,action,cls="primary"){return `<button class="${cls}" data-action="${action}">${label}</button>`}
function stat(title,value,tone,sub){return `<div class="stat"><div class="statIcon ${tone}">${({blue:"▣",green:"↗",red:"↘",purple:"♧"})[tone]}</div><small>${title}</small><strong>${money(value)}</strong><label>${sub||"Periode terpilih"}</label></div>`}
function table(rows,account=false){return `<div class="tableScroll"><table><thead><tr><th>TANGGAL</th><th>KETERANGAN</th>${account?'<th>AKUN</th>':""}<th>METODE</th><th class="num">NOMINAL</th><th>AKSI</th></tr></thead><tbody>${state.loading?'<tr><td colspan="6" class="empty">Memuat data…</td></tr>':rows.map(r=>`<tr><td>${fmt(r.date)}</td><td><b>${esc(categoryName(r.category_id)||r.description)}</b><small>${directionLabel(r.direction)}${r.notes? " · "+esc(r.notes):""}</small></td>${account?`<td>${r.account_id==="KOTAK_AMAL"?"Kotak Amal":"Kas DKM"}</td>`:""}<td>${esc(r.payment_method||"—")}</td><td class="num ${isDebit(r.direction)?"positive":"negative"}">${isDebit(r.direction)?"+":"−"} ${money(r.amount)}</td><td><div class="rowActions"><button class="outline smallAction" data-action="editTransaction" data-id="${esc(r.transaction_id)}">Edit</button><button class="danger smallAction" data-action="deleteTransaction" data-id="${esc(r.transaction_id)}">Hapus</button></div></td></tr>`).join("")||(!state.loading?'<tr><td colspan="6" class="empty">Belum ada data pada periode ini.</td></tr>':"")}</tbody></table></div>`}
function pageContent(){const d=state.data||{},cashTotal=state.cash.reduce((s,r)=>s+Number(r.amount||0),0);
 switch(state.page){
 case "Dashboard":return `${head("Dashboard","Pantau kondisi keuangan Masjid Adh-Dhiyaa' dalam satu tampilan.",btn("＋ Transaksi Baru","transaction"),true)}<div class="welcome"><small>ASSALAMUALAIKUM</small><h2>Selamat datang, Administrator</h2><p>Berikut ringkasan keuangan DKM untuk periode yang dipilih.</p><span class="welcomeMark">۞</span></div><div class="stats">${stat("Total Saldo Gabungan",d.total_balance,"blue","Kas DKM + Kotak Amal")}${stat("Pemasukan Bulan Ini",d.income,"green","Seluruh akun kas")}${stat("Pengeluaran Bulan Ini",d.expense,"red","Seluruh akun kas")}${stat("Saldo Kotak Amal",d.accounts?.KOTAK_AMAL,"purple","Dana terpisah")}</div><div class="twoCol"><section class="panel"><div class="panelHead"><div><h3>Ringkasan Arus Kas</h3><small>Pemasukan dan pengeluaran periode terpilih</small></div><span class="live">● LIVE DATA</span></div><div class="chart"><div class="chartBars"><div style="height:${Math.max(4,(d.income||0)/Math.max(1,d.income||0,d.expense||0)*100)}%"></div><div class="expenseBar" style="height:${Math.max(4,(d.expense||0)/Math.max(1,d.income||0,d.expense||0)*100)}%"></div></div><div class="chartLegend"><span>● Pemasukan ${money(d.income)}</span><span>● Pengeluaran ${money(d.expense)}</span></div></div></section><section class="panel"><div class="panelHead"><div><h3>Posisi Saldo</h3><small>Pemisahan akun kas</small></div></div><h2 class="balance">${money(d.total_balance)}</h2><div class="balanceLine"><span>● Kas DKM</span><b>${money(d.accounts?.DKM)}</b></div><div class="balanceLine"><span>● Kotak Amal</span><b>${money(d.accounts?.KOTAK_AMAL)}</b></div><small class="note">Saldo awal diinput manual dan dihitung bersama pergerakan transaksi.</small></section></div><section class="panel tablePanel"><div class="panelHead"><div><h3>Transaksi Terbaru</h3><small>Aktivitas keuangan terakhir</small></div><button class="linkBtn" data-page="Transaksi">Lihat semua →</button></div>${table([...state.tx].sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,6))}</section>`;
 case "Kas Masjid":case "Transaksi":{const rows=state.tx.filter(x=>[x.description,x.counterparty,x.category_id].join(" ").toLowerCase().includes(state.search.toLowerCase())&&(state.page!=="Kas Masjid"||x.account_id==="DKM"));return `${head(state.page,"Kelola dan telusuri transaksi keuangan.",btn("＋ Tambah Transaksi","transaction"))}<section class="panel tablePanel"><div class="toolbar"><div class="search">⌕ <input id="search" placeholder="Cari keterangan atau kategori…" value="${esc(state.search)}"></div></div>${table(rows,true)}</section>`}
 case "Kotak Amal":return `${head("Kotak Amal","Catat penerimaan kotak amal Jumat dan infaq lainnya.",btn("＋ Catat Penerimaan","cashbox"))}<div class="stats one">${stat("Total Penerimaan Periode Ini",cashTotal,"purple",`${state.cash.length} catatan penerimaan`)}</div><section class="panel tablePanel"><div class="panelHead"><h3>Riwayat Penerimaan</h3></div><table><thead><tr><th>TANGGAL</th><th>JENIS</th><th>PETUGAS</th><th>CATATAN</th><th>NOMINAL</th></tr></thead><tbody>${state.cash.map(r=>`<tr><td>${fmt(r.date)}</td><td>${esc(r.source_type)}</td><td>${esc(r.collector||"—")}</td><td>${esc(r.notes||"—")}</td><td class="positive">${money(r.amount)}</td></tr>`).join("")||'<tr><td colspan="5" class="empty">Belum ada data.</td></tr>'}</tbody></table></section>`;
 case "Pengajuan Dana":return `${head("Pengajuan Dana","Buat permintaan dana internal untuk diproses manual.",btn("＋ Buat Pengajuan","request"))}<section class="panel tablePanel"><div class="panelHead"><h3>Daftar Pengajuan</h3></div><table><thead><tr><th>NOMOR</th><th>TANGGAL</th><th>PERIODE</th><th>PEMOHON</th><th>TOTAL</th><th>STATUS</th><th>PDF</th></tr></thead><tbody>${state.requests.map(r=>`<tr><td>${esc(r.reference_no||r.request_id)}</td><td>${fmt(r.request_date)}</td><td>${r.period_month}/${r.period_year}</td><td>${esc(r.created_by||"—")}</td><td>${money(r.total_amount)}</td><td><span class="tag">${esc(r.status||"DRAFT")}</span></td><td><button class="outline smallAction" data-action="pdfRequest" data-id="${esc(r.request_id)}">PDF</button></td></tr>`).join("")||'<tr><td colspan="6" class="empty">Belum ada pengajuan.</td></tr>'}</tbody></table></section>`;
 case "Kuitansi":return `${head("Kuitansi","Buat dan arsipkan bukti tanda terima pembayaran.",btn("＋ Buat Kuitansi","receipt"))}<section class="panel tablePanel"><div class="panelHead"><h3>Arsip Kuitansi</h3><small>${state.receipts.length} kuitansi aktif</small></div><div class="tableScroll"><table><thead><tr><th>NOMOR</th><th>TANGGAL</th><th>PENERIMA</th><th>KEPERLUAN</th><th>JUMLAH</th><th>METODE</th><th>AKSI</th></tr></thead><tbody>${state.receipts.map(r=>`<tr><td><b>${esc(r.receipt_no)}</b></td><td>${fmt(r.receipt_date)}</td><td>${esc(r.recipient_name)}</td><td>${esc(r.purpose||((r.items||[]).map(x=>x.description).join(", ")))}</td><td>${money(r.amount)}</td><td>${esc(r.payment_method)}</td><td><div class="rowActions"><button class="outline smallAction" data-action="viewReceipt" data-id="${esc(r.receipt_id)}">Detail</button><button class="outline smallAction" data-action="editReceipt" data-id="${esc(r.receipt_id)}">Edit</button><button class="outline smallAction" data-action="pdfReceipt" data-id="${esc(r.receipt_id)}">PDF</button><button class="danger smallAction" data-action="deleteReceipt" data-id="${esc(r.receipt_id)}">Hapus</button></div></td></tr>`).join("")||'<tr><td colspan="6" class="empty">Belum ada kuitansi.</td></tr>'}</tbody></table></div></section>`;
 case "Laporan Keuangan":return `${head("Laporan Keuangan","Tinjau ringkasan dan ekspor data periode.",btn("⇩ Export Excel (CSV)","export","outline")+" "+btn("▣ Export PDF","pdfReport","primary"),true)}<div class="stats">${stat("Saldo Gabungan",d.total_balance,"blue")}${stat("Pemasukan",d.income,"green")}${stat("Pengeluaran",d.expense,"red")}${stat("Kotak Amal",cashTotal,"purple")}</div><section class="panel reportIntro"><div>▤</div><div><h3>Laporan DKM Masjid Adh-Dhiyaa'</h3><small>Data periode ${state.month}/${state.year}. Ekspor tersedia dalam CSV yang dapat dibuka di Excel.</small></div><button class="outline" data-action="print">▣ Cetak</button></section><section class="panel tablePanel">${table(state.tx,true)}</section>`;
 case "Pengaturan":return `${head("Pengaturan","Konfigurasi aplikasi dan koneksi database.")}<div class="twoCol"><section class="panel"><h3>Identitas Masjid</h3><p>Yayasan Adh Dhiyaa'</p><div class="balanceLine"><span>Unit</span><b>DKM Masjid Adh-Dhiyaa'</b></div><div class="balanceLine"><span>Alamat</span><b>Jalan Tangkas Raya</b></div><div class="balanceLine"><span>Mata uang</span><b>Rupiah (IDR)</b></div></section><section class="panel"><h3>Koneksi Google Apps Script</h3><p>Pilih sumber URL API. Mode Auto mengambil URL dari config.js Vercel, sedangkan Mode Manual menyimpan URL khusus pada perangkat ini.</p><div class="settingLabel">Mode koneksi<select id="apiMode"><option value="auto" ${state.apiMode==="auto"?"selected":""}>Auto · Dari config.js</option><option value="manual" ${state.apiMode==="manual"?"selected":""}>Manual · Input URL sendiri</option></select></div><div class="settingLabel">URL Google Apps Script ${state.apiMode==="auto"?"(otomatis dari config.js)":"(masukkan URL Web App /exec)"}<input id="manualApi" type="url" value="${esc(state.apiMode==="manual"?state.manualApi:CENTRAL_ENDPOINT)}" ${state.apiMode==="auto"?"readonly":""} placeholder="https://script.google.com/macros/s/.../exec"></div><div class="apiSettingsActions"><button type="button" class="primary" data-action="applyApi">Simpan Mode & Tes Koneksi</button><button type="button" class="outline" data-action="copyApi">Salin URL Aktif</button></div><div class="balanceLine"><span>Mode aktif</span><b>${state.apiMode==="auto"?"Auto":"Manual (perangkat ini)"}</b></div><div class="balanceLine"><span>Status API</span><b class="${state.status==="connected"?"positive":"negative"}">${state.status==="connected"?"● Terhubung":state.status==="checking"?"◌ Memeriksa":"● Terputus"}</b></div><div class="balanceLine"><span>Sinkronisasi terakhir berhasil</span><b>${esc(lastSyncLabel())}</b></div><div class="balanceLine"><span>Interval sinkronisasi otomatis</span><b>10 detik</b></div><small class="note">Mode Manual hanya tersimpan di browser/perangkat ini. Mode Auto menggunakan config.js. Waktu sinkronisasi hanya berubah setelah bootstrap berhasil diterima.</small></section></div>`;
 default:return "";
 }}
function modalTitle(t){return ({editTransaction:"Edit Transaksi",transaction:"Tambah Transaksi",cashbox:"Catat Kotak Amal",request:"Buat Pengajuan Dana",receipt:"Buat Kuitansi",editReceipt:"Edit Kuitansi",receiptDetail:"Detail Kuitansi"})[t]||""}
function field(label,key,value,type="text",required=false,options=null){return `<label>${label}${options?`<select name="${key}">${options.map(([v,l])=>`<option value="${v}" ${String(v)===String(value)?"selected":""}>${l}</option>`).join("")}</select>`:`<input name="${key}" type="${type}" value="${esc(value??"")}" ${required?"required":""} ${type==="number"?'min="0"':''}>`}</label>`}
function editTransaction(id){
 const r=state.tx.find(x=>String(x.transaction_id)===String(id));
 if(!r){state.error="Transaksi tidak ditemukan pada data frontend.";render();return}
 state.modal="editTransaction";render();
 const form=$("#dataForm");if(!form)return;
 form.innerHTML=`<div class="formGrid">
 <label>Tanggal<input name="date" type="date" required value="${esc(dateInput(r.date))}"></label>
 <label>Akun Kas<select name="account_id"><option value="DKM" ${r.account_id==="DKM"?"selected":""}>Kas DKM</option><option value="KOTAK_AMAL" ${r.account_id==="KOTAK_AMAL"?"selected":""}>Kotak Amal</option></select></label>
 <label>Kategori Transaksi (judul item)<select name="category_id" required>${state.cats.map(c=>`<option value="${esc(c.category_id)}" ${String(c.category_id)===String(r.category_id)?"selected":""}>${esc(c.name)}</option>`).join("")}</select></label>
 <label>Posisi Transaksi<select name="direction"><option value="IN" ${["IN","DEBIT"].includes(String(r.direction).toUpperCase())?"selected":""}>Debit — Uang Masuk</option><option value="OUT" ${["OUT","CREDIT"].includes(String(r.direction).toUpperCase())?"selected":""}>Kredit — Uang Keluar</option></select></label>
 <label>Nominal (Rp)<input name="amount" type="number" min="1" required value="${Number(r.amount||0)}"></label>
 <label>Sumber / Penerima<input name="counterparty" value="${esc(r.counterparty||"")}"></label>
 <label>Metode<select name="payment_method"><option ${r.payment_method==="Tunai"?"selected":""}>Tunai</option><option ${r.payment_method==="Transfer"?"selected":""}>Transfer</option></select></label>
 <label class="wide">Catatan tambahan (opsional)<textarea name="notes" placeholder="Informasi pendukung">${esc(r.notes||"")}</textarea></label>
 </div><div class="formActions"><button type="button" class="outline" data-action="closeModal">Batal</button><button type="submit" class="primary">Simpan Perubahan</button></div>`;
 form.dataset.transactionId=id;
}

function dateInput(v){
 if(v instanceof Date){return `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,"0")}-${String(v.getDate()).padStart(2,"0")}`}
 const s=String(v||"");const m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[1]}-${m[2]}-${m[3]}`:"";
}
function modalUI(){if(!state.modal)return "";let t=state.modal;let f="";if(t==="transaction")f=field("Tanggal","date",today(),"date",true)+field("Akun Kas","account_id","DKM","text",false,[["DKM","Kas DKM"],["KOTAK_AMAL","Kotak Amal"]])+field("Kategori Transaksi (judul item)","category_id","","text",true,[["","Pilih kategori"],...state.cats.map(c=>[c.category_id,c.name])])+field("Posisi Transaksi","direction","OUT","text",true,[["IN","Debit — Uang Masuk"],["OUT","Kredit — Uang Keluar"]])+field("Nominal (Rp)","amount","","number",true)+field("Penerima / sumber","counterparty")+field("Metode","payment_method","Tunai","text",false,[["Tunai","Tunai"],["Transfer","Transfer"]])+`<label class="wide">Catatan tambahan (opsional)<textarea name="notes" placeholder="Tambahkan informasi pendukung jika diperlukan"></textarea></label>`;
 if(t==="cashbox")f=field("Tanggal","date",today(),"date",true)+field("Jenis penerimaan","source_type","Kotak Amal Jumat","text",false,[["Kotak Amal Jumat","Kotak Amal Jumat"],["Infaq Jamaah","Infaq Jamaah"],["Infaq lainnya","Infaq lainnya"]])+field("Nominal (Rp)","amount","","number",true)+field("Petugas","collector")+field("Catatan","notes");
 if(t==="request")f=field("Tanggal pengajuan","request_date",today(),"date",true)+field("Bulan","period_month",state.month,"number",true)+field("Tahun","period_year",state.year,"number",true)+field("Dibuat oleh","created_by","","text",true)+field("Diketahui oleh","known_by")+field("Disetujui oleh","approved_by")+`<div class="items"><div class="itemsHead"><b>Rincian kebutuhan dana</b><button type="button" class="linkBtn" data-action="addItem">+ Tambah item</button></div><div id="requestItems"><div class="itemRow"><input name="item_description" placeholder="Keterangan"><input name="item_amount" type="number" placeholder="Nominal"><button type="button" data-action="removeItem">×</button></div></div></div>`;
 if(t==="receipt")f=field("Tanggal kuitansi","receipt_date",today(),"date",true)+field("Diterima dari","received_from","Bendahara DKM")+field("Nama penerima","recipient_name","","text",true)+field("Metode","payment_method","Tunai","text",false,[["Tunai","Tunai"],["Transfer","Transfer"]])+`<div class="items wide"><div class="itemsHead"><b>Rincian item kuitansi</b><button type="button" class="linkBtn" data-action="addReceiptItem">+ Tambah item</button></div><div id="receiptItems"><div class="receiptItemRow"><input name="item_description" placeholder="Nama item / keperluan" required><input name="item_qty" type="number" min="0.01" step="0.01" value="1" placeholder="Qty"><input name="item_unit" placeholder="Satuan" value="pcs"><input name="item_unit_price" type="number" min="0" step="1" placeholder="Harga satuan" required><button type="button" data-action="removeReceiptItem">×</button></div></div><div class="receiptTotal">Total kuitansi: <strong id="receiptTotalPreview">Rp 0</strong></div></div>`;
 
 if(t==="editReceipt"){
  const r=state.selectedReceipt||{}, items=r.items||[];
  f=field("Tanggal kuitansi","receipt_date",dateInput(r.receipt_date),"date",true)+field("Diterima dari","received_from",r.received_from||"Bendahara DKM")+field("Nama penerima","recipient_name",r.recipient_name||"","text",true)+field("Metode","payment_method",r.payment_method||"Tunai","text",false,[["Tunai","Tunai"],["Transfer","Transfer"]])+`<div class="items wide"><div class="itemsHead"><b>Rincian item kuitansi</b><button type="button" class="linkBtn" data-action="addReceiptItem">+ Tambah item</button></div><div id="receiptItems">${items.map(x=>`<div class="receiptItemRow"><input name="item_description" required value="${esc(x.description||"")}" placeholder="Nama item"><input name="item_qty" type="number" min="0.01" step="0.01" value="${Number(x.quantity||1)}"><input name="item_unit" value="${esc(x.unit||"pcs")}" placeholder="Satuan"><input name="item_unit_price" type="number" min="0" step="1" required value="${Number(x.unit_price||0)}"><button type="button" data-action="removeReceiptItem">×</button></div>`).join("")}</div><div class="receiptTotal">Total kuitansi: <strong id="receiptTotalPreview">${money(r.amount)}</strong></div></div>`;
 }
 if(t==="receiptDetail"){
  const r=state.selectedReceipt||{},items=r.items||[];
  return `<div class="backdrop" id="modalBackdrop"><div class="modal"><div class="modalHead"><div><small>ARSIP KUITANSI</small><h2>Detail Kuitansi</h2></div><button class="iconBtn" data-action="closeModal">×</button></div><div class="receiptDetail"><div class="balanceLine"><span>Nomor</span><b>${esc(r.receipt_no)}</b></div><div class="balanceLine"><span>Tanggal</span><b>${fmt(r.receipt_date)}</b></div><div class="balanceLine"><span>Penerima</span><b>${esc(r.recipient_name)}</b></div><div class="balanceLine"><span>Diterima dari</span><b>${esc(r.received_from||"—")}</b></div><div class="balanceLine"><span>Metode</span><b>${esc(r.payment_method||"—")}</b></div><h3>Rincian item</h3><div class="tableScroll"><table><thead><tr><th>Item</th><th>Qty</th><th>Satuan</th><th>Harga</th><th>Subtotal</th></tr></thead><tbody>${items.map(x=>`<tr><td>${esc(x.description)}</td><td>${Number(x.quantity||1)}</td><td>${esc(x.unit||"")}</td><td>${money(x.unit_price)}</td><td>${money(x.line_total??Number(x.quantity||1)*Number(x.unit_price||0))}</td></tr>`).join("")}</tbody></table></div><div class="receiptTotal">Total: <strong>${money(r.amount)}</strong></div><div class="formActions"><button class="outline" data-action="closeModal">Tutup</button><button class="outline" data-action="editReceipt" data-id="${esc(r.receipt_id)}">Edit</button><button class="primary" data-action="pdfReceipt" data-id="${esc(r.receipt_id)}">Export PDF</button></div></div></div></div>`;
 }
return `<div class="backdrop" id="modalBackdrop"><div class="modal"><div class="modalHead"><div><small>FORMULIR DIGITAL</small><h2>${modalTitle(t)}</h2></div><button class="iconBtn" data-action="closeModal">×</button></div><form id="dataForm" ${t==="editReceipt"?`data-receipt-id="${esc((state.selectedReceipt||{}).receipt_id||"")}"`:""}>${t==="editTransaction"?"":`<div class="formGrid">${f}</div><div class="formActions"><button type="button" class="outline" data-action="closeModal">Batal</button><button class="primary" ${state.busy?"disabled":""}>${state.busy?"Menyimpan…":"✓ Simpan Data"}</button></div>`}</form></div></div>`}
function render(){const app=$("#app");app.innerHTML=`<div class="shell"><aside class="sidebar" id="sidebar"><div class="brand"><div class="brandIcon">۞</div><div><b>ADH-DHIYAA'</b><small>FINANCE</small></div><button class="closeMobile" data-action="menu">×</button></div><nav>${nav.map(([g,items])=>`<section><label>${g}</label>${items.map(n=>`<button class="nav ${state.page===n?"active":""}" data-page="${n}"><span class="navGlyph">${({"Dashboard":"▦","Kas Masjid":"▣","Kotak Amal":"♧","Transaksi":"⇄","Pengajuan Dana":"＋","Kuitansi":"▤","Laporan Keuangan":"▥","Pengaturan":"⚙"})[n]}</span>${n}</button>`).join("")}</section>`).join("")}</nav><div class="sidebarFoot"><b>Butuh bantuan?</b><small>Hubungi administrator aplikasi.</small></div></aside><div class="scrim" id="scrim" data-action="menu"></div><main class="main"><header><button class="hamb" data-action="menu">☰</button><div class="breadcrumb">Workspace <span>/</span> <b>${state.page}</b></div><div class="topRight"><span class="apiState ${state.status}">● ${state.status==="connected"?"API Terhubung":state.status==="error"?"API Terputus":"Menghubungkan"}</span><button class="iconBtn" data-action="refresh">↻</button><div class="user"><i>A</i><span><b>Administrator</b><small>Pengelola DKM</small></span></div></div></header><div class="content">${state.error?`<div class="error">⚠ ${esc(state.error)}<button data-action="dismissError">×</button></div>`:""}${pageContent()}</div></main>${modalUI()}${state.toast?`<div class="toast">✓ ${esc(state.toast)}</div>`:""}</div>`;
}
document.addEventListener("click",async e=>{const page=e.target.closest("[data-page]");if(page){state.page=page.dataset.page;state.error="";render();if(state.page==="Dashboard"&&apiUrl()){refreshDashboardOnly().then(render)}return}
 const b=e.target.closest("[data-action]");if(!b)return;const a=b.dataset.action;
 if(a==="transaction"||a==="cashbox"||a==="request"||a==="receipt"){state.modal=a;render()}
 if(a==="editTransaction")editTransaction(b.dataset.id);
 if(a==="deleteTransaction")deleteTransaction(b.dataset.id);
 if(a==="closeModal"){state.modal="";render()}
 if(a==="refresh")load();
 if(a==="applyApi"){
  const mode=$("#apiMode")?.value||"auto";
  const manual=String($("#manualApi")?.value||"").trim();
  if(mode==="manual"&&(!/^https:\/\/script\.google\.com\/macros\/s\/[^\s]+\/exec(?:\?.*)?$/.test(manual))){state.error="URL Manual tidak valid. Gunakan URL Web App Apps Script yang berakhiran /exec.";render();return}
  state.apiMode=mode;state.manualApi=manual;
  try{localStorage.setItem("adhdhiyaa_api_mode",mode);localStorage.setItem("adhdhiyaa_manual_api",manual)}catch(_){state.error="Browser tidak mengizinkan penyimpanan pengaturan koneksi.";render();return}
  state.status="checking";state.error="";render();await load();return;
 }
 if(a==="copyApi"){try{await navigator.clipboard.writeText(apiUrl());state.toast="URL API berhasil disalin.";render()}catch(err){state.error="Browser tidak mengizinkan penyalinan otomatis. Salin URL dari kolom konfigurasi.";render()}}
 if(a==="dismissError"){state.error="";render()}
 if(a==="menu"){$("#sidebar")?.classList.toggle("open");$("#scrim")?.classList.toggle("show")}
 if(a==="print")window.print();
 if(a==="export")exportCsv();
 
 if(a==="addItem")$("#requestItems")?.insertAdjacentHTML("beforeend",'<div class="itemRow"><input name="item_description" placeholder="Keterangan"><input name="item_amount" type="number" placeholder="Nominal"><button type="button" data-action="removeItem">×</button></div>');
 if(a==="removeItem")b.closest(".itemRow")?.remove();
 if(a==="addReceiptItem")$("#receiptItems")?.insertAdjacentHTML("beforeend",'<div class="receiptItemRow"><input name="item_description" placeholder="Nama item / keperluan" required><input name="item_qty" type="number" min="0.01" step="0.01" value="1"><input name="item_unit" placeholder="Satuan" value="pcs"><input name="item_unit_price" type="number" min="0" step="1" placeholder="Harga satuan" required><button type="button" data-action="removeReceiptItem">×</button></div>');
 if(a==="removeReceiptItem"){const box=$("#receiptItems");if(box?.querySelectorAll(".receiptItemRow").length>1)b.closest(".receiptItemRow")?.remove();updateReceiptTotal()}
 if(a==="pdfReceipt")printReceipt(b.dataset.id);
 if(a==="viewReceipt")viewReceipt(b.dataset.id);
 if(a==="editReceipt")editReceipt(b.dataset.id);
 if(a==="deleteReceipt")deleteReceipt(b.dataset.id);
 if(a==="pdfRequest")printRequest(b.dataset.id);
 if(a==="pdfReport")printReport();
});
document.addEventListener("change",e=>{if(e.target.id==="month"){state.month=+e.target.value;load()}if(e.target.id==="year"){state.year=+e.target.value;load()}});
document.addEventListener("input",e=>{if(e.target.closest("#receiptItems"))updateReceiptTotal();if(e.target.id==="search"){state.search=e.target.value;const pos=e.target.selectionStart;render();const n=$("#search");n?.focus();n?.setSelectionRange(pos,pos)}});
document.addEventListener("submit",async e=>{e.preventDefault();
 if(e.target.id==="dataForm" && state.modal==="editReceipt"){
  const f=Object.fromEntries(new FormData(e.target).entries());
  const items=[...e.target.querySelectorAll(".receiptItemRow")].map(row=>({description:$('input[name="item_description"]',row).value,quantity:Number($('input[name="item_qty"]',row).value||1),unit:$('input[name="item_unit"]',row).value||"pcs",unit_price:Number($('input[name="item_unit_price"]',row).value||0)}));
  const payload={receipt_id:e.target.dataset.receiptId,receipt_date:f.receipt_date,received_from:f.received_from,recipient_name:f.recipient_name,payment_method:f.payment_method,items};
  state.busy=true;
  try{await api.updateReceipt(payload);state.modal="";state.selectedReceipt=null;state.busy=false;state.toast="Kuitansi berhasil diperbarui.";await load()}
  catch(err){state.busy=false;state.error=err.message;render()}
  return;
 }
 if(e.target.id==="dataForm" && state.modal==="editTransaction"){
  const f=Object.fromEntries(new FormData(e.target).entries());
  const id=e.target.dataset.transactionId;
  f.transaction_id=id;f.amount=Number(f.amount);f.description=categoryName(f.category_id);
  state.busy=true;
  try{
   await api.updateTransaction(f);
   updateLocalTransaction(id,{...f,updated_at:new Date().toISOString()});
   state.modal="";state.busy=false;state.toast="Transaksi berhasil diperbarui.";
   if(state.page==="Dashboard")await refreshDashboardOnly();
   render();
  }catch(err){state.busy=false;state.error=err.message;render()}
  return;
 }
 if(e.target.id==="dataForm"){
  const f=Object.fromEntries(new FormData(e.target).entries());
  const currentModal=state.modal;
  state.busy=true;
  const submitButton=e.target.querySelector('button[type="submit"],button:not([type])');
  if(submitButton){submitButton.disabled=true;submitButton.textContent="Menyimpan…"}
  try{
   if(currentModal==="transaction"){
    const category=state.cats.find(c=>String(c.category_id)===String(f.category_id));
    const payload={date:f.date,account_id:f.account_id,direction:f.direction,category_id:f.category_id,description:category?.name||"Transaksi",amount:Number(f.amount),counterparty:f.counterparty||"",payment_method:f.payment_method||"Tunai",notes:f.notes||""};
    const result=await api.createTransaction(payload);
    const id=result.transaction_id||result.data?.transaction_id;
    state.tx.unshift({transaction_id:id,date:payload.date,account_id:payload.account_id,direction:payload.direction,category_id:payload.category_id,description:payload.description,amount:payload.amount,counterparty:payload.counterparty,payment_method:payload.payment_method,notes:payload.notes,is_void:0});
    state.modal="";state.toast="Transaksi berhasil ditambahkan.";
    if(state.page==="Dashboard")await refreshDashboardOnly();
    state.busy=false;render();return;
   }
   let action,payload;
   if(currentModal==="cashbox"){action=api.createCashbox;payload={date:f.date,amount:+f.amount,source_type:f.source_type,collector:f.collector,notes:f.notes}}
   else if(currentModal==="request"){action=api.createRequest;payload={request_date:f.request_date,period_month:+f.period_month,period_year:+f.period_year,created_by:f.created_by,known_by:f.known_by,approved_by:f.approved_by,items:[...e.target.querySelectorAll(".itemRow")].map(row=>({description:$('input[name="item_description"]',row).value,amount:+$('input[name="item_amount"]',row).value}))}}
   else {action=api.createReceipt;const items=[...e.target.querySelectorAll(".receiptItemRow")].map(row=>({description:$('input[name="item_description"]',row).value,quantity:Number($('input[name="item_qty"]',row).value||1),unit:$('input[name="item_unit"]',row).value||"pcs",unit_price:Number($('input[name="item_unit_price"]',row).value||0)}));payload={receipt_date:f.receipt_date,received_from:f.received_from,recipient_name:f.recipient_name,payment_method:f.payment_method,items}}
   await action(payload);state.modal="";state.toast="Data berhasil disimpan.";state.busy=false;await load();
  }catch(err){state.busy=false;state.error=err.message;render()}
 }
});
async function deleteTransaction(id){
 const r=state.tx.find(x=>String(x.transaction_id)===String(id));
 if(!r)return;
 if(!confirm(`Hapus transaksi "${r.description}" sebesar ${money(r.amount)}? Data akan ditandai void dan tetap tersimpan dalam audit trail.`))return;
 try{await api.voidTransaction({transaction_id:id});state.tx=state.tx.filter(x=>String(x.transaction_id)!==String(id));state.toast="Transaksi berhasil dihapus dari tampilan.";if(state.page==="Dashboard")await refreshDashboardOnly();render()}
 catch(err){state.error=err.message;render()}
}

function updateReceiptTotal(){
 const rows=[...document.querySelectorAll(".receiptItemRow")];
 const total=rows.reduce((s,row)=>s+Number(row.querySelector('[name="item_qty"]')?.value||0)*Number(row.querySelector('[name="item_unit_price"]')?.value||0),0);
 const el=$("#receiptTotalPreview");if(el)el.textContent=money(total);
}
function printDocument(title,body,filename){
 const w=window.open("","_blank","width=900,height=700");
 if(!w){alert("Izinkan pop-up browser untuk membuat PDF.");return}
 const html=`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
 @page{size:A4;margin:18mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#18243a;margin:0}
 .brand{border-bottom:3px solid #234a98;padding-bottom:14px;margin-bottom:22px;display:flex;justify-content:space-between;align-items:flex-start}
 .brand h1{font-size:18px;margin:0 0 5px;color:#173b82}.brand p{margin:2px 0;color:#59677d;font-size:10px}
 h2{font-size:19px;text-align:center;margin:20px 0 5px;text-transform:uppercase;letter-spacing:1px}
 .subtitle{text-align:center;color:#68758a;margin-bottom:24px}
 .meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 25px;margin:18px 0}
 .meta div{padding:7px 0;border-bottom:1px solid #e2e7ef}.meta span{display:block;color:#66748a;font-size:10px;margin-bottom:3px}
 table{width:100%;border-collapse:collapse;margin:18px 0}th{background:#edf2fb;text-align:left;color:#27477f;font-size:10px;text-transform:uppercase}
 th,td{padding:9px 8px;border-bottom:1px solid #dfe5ee}td.num,th.num{text-align:right}
 .total{margin:16px 0 16px auto;width:48%;border-top:2px solid #173b82;padding-top:10px}
 .total div{display:flex;justify-content:space-between;padding:5px 0}.total strong{font-size:17px;color:#173b82}
 .words{padding:10px;background:#f5f7fb;border-radius:6px;font-style:italic}
 .signatures{display:flex;justify-content:space-between;gap:35px;margin-top:50px;text-align:center}
 .signatures>div{width:42%;min-height:90px}.signatures b{display:block;border-top:1px solid #27364c;padding-top:7px;margin-top:65px}
 .foot{margin-top:30px;border-top:1px solid #e1e6ee;padding-top:8px;color:#78859a;font-size:9px;text-align:center}
 .actions{margin:20px auto;text-align:center}.actions button{padding:10px 18px;background:#173b82;color:white;border:0;border-radius:5px;cursor:pointer}
 @media print{.actions{display:none}}
 </style></head><body><div class="brand"><div><h1>YAYASAN ADH-DHIYAA'</h1><p>DKM MASJID ADH-DHIYAA'</p><p>Petukangan Selatan, Jakarta Selatan</p></div><div style="text-align:right"><b>ADH-DHIYAA' FINANCE</b><p>Dokumen administrasi keuangan</p></div></div>${body}<div class="foot">Dokumen dibuat melalui Adh-Dhiyaa' Finance · ${new Date().toLocaleString("id-ID")}</div><div class="actions"><button onclick="window.print()">Cetak / Simpan sebagai PDF</button></div></body></html>`;
 w.document.open();w.document.write(html);w.document.close();w.document.title=filename||title;
}
function viewReceipt(id){const r=state.receipts.find(x=>String(x.receipt_id)===String(id));if(!r)return;state.selectedReceipt=r;state.modal="receiptDetail";render()}
function editReceipt(id){const r=state.receipts.find(x=>String(x.receipt_id)===String(id));if(!r)return;state.selectedReceipt=r;state.modal="editReceipt";render();updateReceiptTotal()}
async function deleteReceipt(id){
 const r=state.receipts.find(x=>String(x.receipt_id)===String(id));if(!r)return;
 if(!confirm(`Hapus kuitansi ${r.receipt_no} senilai ${money(r.amount)}? Data tetap disimpan untuk audit dan disembunyikan dari arsip aktif.`))return;
 try{await api.voidReceipt({receipt_id:id});state.toast="Kuitansi berhasil dihapus dari arsip aktif.";await load()}
 catch(err){state.error=err.message;render()}
}
function printReceipt(id){
 const r=state.receipts.find(x=>String(x.receipt_id)===String(id));if(!r)return;
 let items=r.items||[];
 if(!items.length)items=[{description:r.purpose||"Penerimaan",quantity:1,unit:"paket",unit_price:Number(r.amount||0),line_total:Number(r.amount||0)}];
 const total=Number(r.amount||items.reduce((s,x)=>s+Number(x.line_total != null ? x.line_total : Number(x.quantity||1)*Number(x.unit_price||0)),0));
 const rows=items.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.description)}</td><td class="num">${Number(x.quantity||1)}</td><td>${esc(x.unit||"")}</td><td class="num">${money(x.unit_price||0)}</td><td class="num">${money(x.line_total??Number(x.quantity||1)*Number(x.unit_price||0))}</td></tr>`).join("");
 const body=`<h2>Kuitansi</h2><div class="subtitle">Bukti tanda terima pembayaran</div><div class="meta"><div><span>Nomor kuitansi</span><b>${esc(r.receipt_no)}</b></div><div><span>Tanggal</span><b>${fmt(r.receipt_date)}</b></div><div><span>Telah diterima dari</span><b>${esc(r.received_from||"—")}</b></div><div><span>Nama penerima</span><b>${esc(r.recipient_name)}</b></div><div><span>Metode pembayaran</span><b>${esc(r.payment_method||"Tunai")}</b></div></div><table><thead><tr><th>No</th><th>Uraian</th><th class="num">Qty</th><th>Satuan</th><th class="num">Harga</th><th class="num">Jumlah</th></tr></thead><tbody>${rows}</tbody></table><div class="total"><div><span>Total diterima</span><strong>${money(total)}</strong></div></div><div class="words">Terbilang: ${esc(r.amount_words||"—")}</div><div class="signatures"><div><p>Penerima,</p><b>${esc(r.recipient_name)}</b></div><div><p>Bendahara DKM,</p><b>${esc(r.received_from||"Bendahara DKM")}</b></div></div>`;
 printDocument("Kuitansi "+r.receipt_no,body,"Kuitansi_"+r.receipt_no);
}
function printRequest(id){
 const r=state.requests.find(x=>String(x.request_id)===String(id));if(!r)return;
 const items=r.items||[];
 const rows=items.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.description)}</td><td class="num">${money(x.amount)}</td></tr>`).join("")||'<tr><td colspan="3">Rincian item tidak tersedia</td></tr>';
 const body=`<h2>Pengajuan Dana</h2><div class="subtitle">Formulir permohonan penggunaan dana</div><div class="meta"><div><span>Nomor pengajuan</span><b>${esc(r.reference_no||r.request_id)}</b></div><div><span>Tanggal pengajuan</span><b>${fmt(r.request_date)}</b></div><div><span>Periode</span><b>${r.period_month}/${r.period_year}</b></div><div><span>Unit / bagian</span><b>${esc(r.department||"DKM MASJID ADH-DHIYAA'")}</b></div><div><span>Pemohon</span><b>${esc(r.created_by||"—")}</b></div><div><span>Status</span><b>${esc(r.status||"DRAFT")}</b></div></div><table><thead><tr><th>No</th><th>Uraian kebutuhan</th><th class="num">Jumlah</th></tr></thead><tbody>${rows}</tbody></table><div class="total"><div><span>Total pengajuan</span><strong>${money(r.total_amount)}</strong></div></div><p>Catatan: ${esc(r.notes||"—")}</p><div class="signatures"><div><p>Diajukan oleh,</p><b>${esc(r.created_by||"Pemohon")}</b></div><div><p>Diketahui / Disetujui,</p><b>${esc(r.approved_by||r.known_by||"Pejabat berwenang")}</b></div></div>`;
 printDocument("Pengajuan Dana "+(r.reference_no||r.request_id),body,"Pengajuan_"+(r.reference_no||r.request_id));
}
function printReport(){
 const d=state.data||{},rows=state.tx.filter(r=>dateInput(r.date).slice(0,7)===`${state.year}-${String(state.month).padStart(2,"0")}`);
 const body=`<h2>Laporan Keuangan</h2><div class="subtitle">Periode ${new Date(state.year,state.month-1).toLocaleDateString("id-ID",{month:"long",year:"numeric"})}</div><div class="meta"><div><span>Saldo gabungan</span><b>${money(d.total_balance)}</b></div><div><span>Saldo Kas DKM</span><b>${money(d.accounts?.DKM)}</b></div><div><span>Pemasukan periode</span><b>${money(d.income)}</b></div><div><span>Pengeluaran periode</span><b>${money(d.expense)}</b></div><div><span>Saldo Kotak Amal</span><b>${money(d.accounts?.KOTAK_AMAL)}</b></div></div><table><thead><tr><th>Tanggal</th><th>Uraian</th><th>Akun</th><th>Jenis</th><th class="num">Nominal</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${fmt(r.date)}</td><td>${esc(r.description)}</td><td>${esc(r.account_id)}</td><td>${directionLabel(r.direction)}</td><td class="num">${money(r.amount)}</td></tr>`).join("")||'<tr><td colspan="5">Tidak ada transaksi pada periode ini.</td></tr>'}</tbody></table><div class="signatures"><div><p>Mengetahui,</p><b>Ketua DKM</b></div><div><p>Dibuat oleh,</p><b>Bendahara DKM</b></div></div>`;
 printDocument("Laporan Keuangan",body,`Laporan_DKM_${state.year}_${state.month}`);
}
function exportCsv(){const rows=state.tx;const data=[["Tanggal","Keterangan","Akun","Posisi","Kategori","Nominal","Metode"],...rows.map(r=>[r.date,r.description,r.account_id,directionLabel(r.direction),r.category_id,r.amount,r.payment_method])];const csv=data.map(r=>r.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\r\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));a.download=`Laporan_DKM_${state.year}_${state.month}.csv`;a.click();URL.revokeObjectURL(a.href)}
render();if(apiUrl())load().then(startRealtimeSync);else{state.status="error";render()}
})();