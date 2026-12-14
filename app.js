const $ = s => document.querySelector(s);
const CENTRAL_ENDPOINT = String(window.DAMAI_CONFIG?.endpoint || '').trim();
const state = {page:'dashboard', filters:{sales:{from:'',to:'',q:'',sort:'date-desc'},expenses:{from:'',to:'',q:'',sort:'date-desc'}}, data:{transactions:[],shopping:[],products:[],debts:[],settlements:[],settings:{}}, endpoint:CENTRAL_ENDPOINT || localStorage.getItem('damai_endpoint')||'', refreshTimer:null, syncing:false, lastSnapshot:''};
const rupiah = n => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n)||0);
const today = () => new Date().toLocaleDateString('en-CA');
function normalizeDateValue(value){
  if(value===null||value===undefined||value==='') return today();
  if(value instanceof Date && !isNaN(value.getTime())){
    const y=value.getFullYear(),m=String(value.getMonth()+1).padStart(2,'0'),d=String(value.getDate()).padStart(2,'0');
    return `${y}-${m}-${d}`;
  }
  if(typeof value==='number' && Number.isFinite(value)){
    const dt=new Date(Date.UTC(1899,11,30)+value*86400000);
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth()+1).padStart(2,'0')}-${String(dt.getUTCDate()).padStart(2,'0')}`;
  }
  const s=String(value).trim();
  let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/);
  if(m) return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
  m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if(m) return `${m[3]}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;
  const parsed=new Date(s);
  if(!isNaN(parsed.getTime())){
    return `${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,'0')}-${String(parsed.getDate()).padStart(2,'0')}`;
  }
  return '';
}
const dateLabel = d => {
  const iso=normalizeDateValue(d);
  if(!iso) return '-';
  // Format date-only values as text; do not construct a JS Date,
  // because the browser's local timezone can shift the calendar day.
  const parts=iso.split('-');
  if(parts.length!==3) return '-';
  const [y,m,day]=parts;
  const months=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const monthIndex=Number(m)-1;
  if(!y || monthIndex<0 || monthIndex>11 || !day) return '-';
  return `${Number(day)} ${months[monthIndex]} ${y}`;
};
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum = (arr,fn) => arr.reduce((a,x)=>a+(Number(fn(x))||0),0);
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2800)}
function setConnected(ok,msg){$('#connDot').classList.toggle('online',ok);$('#connText').textContent=msg|| (ok?'Terhubung ke Google Sheets':'Belum terhubung')}
function jsonp(params){return new Promise((resolve,reject)=>{const cb='damai_cb_'+Date.now()+'_'+Math.floor(Math.random()*9999);const script=document.createElement('script');const timer=setTimeout(()=>{cleanup();reject(new Error('Waktu koneksi habis. Periksa URL Apps Script dan akses deployment.'))},25000);function cleanup(){clearTimeout(timer);delete window[cb];script.remove()}window[cb]=data=>{cleanup();if(data&&data.ok===false)reject(new Error(data.error||'Permintaan gagal'));else resolve(data)};params.callback=cb;script.src=state.endpoint+(state.endpoint.includes('?')?'&':'?')+new URLSearchParams(params).toString();script.onerror=()=>{cleanup();reject(new Error('Tidak dapat menghubungi Apps Script. Pastikan URL deployment benar dan akses disetel Anyone.'))};document.body.appendChild(script)})}
async function api(action,payload={}){if(!state.endpoint)throw new Error('URL Google Apps Script belum diatur. Buka Pengaturan.');return jsonp({action,payload:JSON.stringify(payload)})}
async function loadData(showToast=false){
  if(state.syncing)return;
  state.syncing=true;
  try{
    const d=await api('bootstrap');
    const next={...state.data,...(d.data||{})};
    const snapshot=JSON.stringify(next);
    const changed=snapshot!==state.lastSnapshot;
    state.data=next;
    state.lastSnapshot=snapshot;
    const stamp=new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
    setConnected(true,`Tersinkron · ${stamp}`);
    if(changed)render();
    if(showToast)toast('Data berhasil disinkronkan');
  }catch(e){
    setConnected(false,'Sinkronisasi terputus');
    if(showToast)toast(e.message);
    if(!state.endpoint)renderSettings();
  }finally{state.syncing=false}
}
function startRealtimeSync(){
  if(state.refreshTimer)clearInterval(state.refreshTimer);
  // Polling ringan setiap 10 detik: perubahan dari perangkat lain muncul tanpa refresh manual.
  state.refreshTimer=setInterval(()=>{
    if(state.endpoint && document.visibilityState==='visible' && !$('#modalBackdrop')?.classList.contains('show'))loadData(false);
  },10000);
}
function nav(page){state.page=page;$('#sidebar').classList.remove('open');document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));const titles={dashboard:'Dashboard',sales:'Penjualan',expenses:'Belanja & Pengeluaran',inventory:'Stok & Bahan Baku',debts:'Utang & Piutang',finance:'Keuangan',reports:'Laporan',settings:'Pengaturan'};$('#pageTitle').textContent=titles[page]||'Dashboard';render()}
function render(){if(!state.endpoint){renderSettings(true);return}const pages={dashboard:renderDashboard,sales:renderSales,expenses:renderExpenses,inventory:renderInventory,debts:renderDebts,finance:renderFinance,reports:renderReports,settings:renderSettings};(pages[state.page]||renderDashboard)()}
function metric(label,value,note,icon){return `<div class="card"><div class="metric-label">${label}<span class="metric-icon">${icon}</span></div><div class="metric-value">${rupiah(value)}</div><div class="metric-note">${note||''}</div></div>`}
function todayTx(type){return state.data.transactions.filter(t=>normalizeDateValue(t.date)===today()&&(!type||t.type===type))}
function balances(){const b={Grab:0,Shopee:0,Cash:0};state.data.transactions.forEach(t=>{const a=Number(t.amount)||0;if(t.type==='sale'||t.type==='income'){b[t.account||'Cash']=(b[t.account||'Cash']||0)+a}else if(t.type==='expense'||t.type==='purchase'||t.type==='withdrawal'){b[t.account||'Cash']=(b[t.account||'Cash']||0)-a}else if(t.type==='transfer'){b[t.account||'Cash']=(b[t.account||'Cash']||0)-a;b[t.toAccount||'Cash']=(b[t.toAccount||'Cash']||0)+a}});return b}
function renderDashboard(){const tx=todayTx(),sales=sum(tx.filter(t=>t.type==='sale'),t=>t.amount),expenses=sum(tx.filter(t=>['expense','purchase'].includes(t.type)),t=>t.amount),b=balances(),total=Object.values(b).reduce((a,x)=>a+x,0),receivable=sum(state.data.debts.filter(d=>d.kind==='Piutang'&&d.status!=='Lunas'),d=>d.remaining),payable=sum(state.data.debts.filter(d=>d.kind==='Utang'&&d.status!=='Lunas'),d=>d.remaining);$('#content').innerHTML=`<div class="grid cards">${metric('Total saldo tersedia',total,'Grab + Shopee + Cash','◉')}${metric('Penjualan hari ini',sales,`${todayTx('sale').length} transaksi`,'↗')}${metric('Belanja hari ini',expenses,`${todayTx().filter(t=>['expense','purchase'].includes(t.type)).length} transaksi`,'🛒')}${metric('Estimasi selisih hari ini',sales-expenses,'Penjualan dikurangi belanja tercatat','⌁')}</div><div class="section-head"><div><h2>Saldo rekening</h2><p>Ringkasan saldo berdasarkan transaksi yang dicatat</p></div><button class="btn btn-light" onclick="nav('finance')">Kelola keuangan →</button></div><div class="grid cards">${['Grab','Shopee','Cash'].map(k=>`<div class="card"><div class="metric-label">${k==='Grab'?'Grab Merchant':k==='Shopee'?'Shopee Merchant':'Cash / Tunai'}</div><div class="metric-value">${rupiah(b[k]||0)}</div><div class="metric-note">Saldo hasil pencatatan</div></div>`).join('')}<div class="card"><div class="metric-label">Piutang belum lunas</div><div class="metric-value">${rupiah(receivable)}</div><div class="metric-note">Utang customer ke toko</div></div></div><div class="grid two" style="margin-top:16px"><div class="card"><div class="section-head" style="margin:0 0 10px"><div><h2>Transaksi terbaru</h2><p>Aktivitas terakhir yang tercatat</p></div><button class="btn btn-light btn-small" onclick="nav('reports')">Lihat laporan</button></div>${tableTransactions(state.data.transactions.slice(-7).reverse())}</div><div class="card"><h2>Ringkasan kewajiban</h2><div class="balance-row"><span>Piutang customer</span><strong>${rupiah(receivable)}</strong></div><div class="balance-row"><span>Utang supplier</span><strong>${rupiah(payable)}</strong></div><div class="balance-row"><span>Daftar belanja belum dibeli</span><strong>${state.data.shopping.filter(x=>x.status!=='Dibeli').length} item</strong></div><div class="balance-row"><span>Stok perlu diperhatikan</span><strong>${state.data.products.filter(p=>Number(p.stock)<=Number(p.minStock)).length} item</strong></div><div class="quick-actions" style="margin-top:17px"><button class="btn btn-primary" onclick="openTransaction('sale')">＋ Catat penjualan</button><button class="btn btn-light" onclick="openShopping()">＋ Tambah belanja</button></div></div></div>`}
function tableTransactions(rows){if(!rows.length)return '<div class="empty">Belum ada transaksi.</div>';return `<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Detail</th><th>Kategori</th><th>Nominal</th><th>Aksi</th></tr></thead><tbody>${rows.map(t=>`<tr><td>${dateLabel(t.date)}</td><td><b>${esc(t.description||'-')}</b>${t._pending?'<span class="small muted"> · Menyimpan…</span>':''}<div class="small muted">${esc(t.account||'')}</div></td><td>${esc(t.type)}</td><td class="amount ${['sale','income'].includes(t.type)?'positive':'negative'}">${rupiah(t.amount)}</td><td><div class="toolbar"><button class="btn btn-light btn-small" onclick="editTransaction('${esc(t.id)}')">Edit</button><button class="btn btn-light btn-small" onclick="deleteTransaction('${esc(t.id)}')">Hapus</button></div></td></tr>`).join('')}</tbody></table></div>`}
const SHOPPING_CATEGORIES = [
  {value:'Ayam fresh',unit:'ekor'},
  {value:'Beras',unit:'liter'},
  {value:'Timun',unit:'kg'},
  {value:'Cabe rawit',unit:'kg'},
  {value:'Bawang putih',unit:'kg'},
  {value:'Sasa',unit:'pcs'},
  {value:'Royko',unit:'pcs'},
  {value:'Garam',unit:'pcs'},
  {value:'Sterofoam',unit:'pcs'},
  {value:'Kertas nasi',unit:'per belanja'},
  {value:'Lainnya',unit:''}
];
function dateInRange(value,from,to){const d=normalizeDateValue(value);return (!from||d>=from)&&(!to||d<=to)}
function filterByText(row,q,fields){if(!q)return true;const needle=q.toLowerCase();return fields.some(k=>String(row[k]??'').toLowerCase().includes(needle))}
function sortList(rows,sort,nameField){return rows.slice().sort((a,b)=>{if(sort==='name-asc'||sort==='name-desc'){const n=String(a[nameField]||'').localeCompare(String(b[nameField]||''),'id');return sort==='name-asc'?n:-n}const d=normalizeDateValue(a.date).localeCompare(normalizeDateValue(b.date));return sort==='date-asc'?d:-d})}
function filterBar(kind,placeholder){const f=state.filters[kind];return `<div class="card filter-card"><div class="filter-grid"><div class="field"><label>Dari tanggal</label><input type="date" value="${esc(f.from)}" onchange="setListFilter('${kind}','from',this.value)"></div><div class="field"><label>Sampai tanggal</label><input type="date" value="${esc(f.to)}" onchange="setListFilter('${kind}','to',this.value)"></div><div class="field filter-search"><label>Cari nama / keterangan</label><input type="search" placeholder="${placeholder}" value="${esc(f.q)}" onchange="setListFilter('${kind}','q',this.value)"></div><div class="field"><label>Urutkan</label><select onchange="setListFilter('${kind}','sort',this.value)"><option value="date-desc" ${f.sort==='date-desc'?'selected':''}>Tanggal terbaru</option><option value="date-asc" ${f.sort==='date-asc'?'selected':''}>Tanggal terlama</option><option value="name-asc" ${f.sort==='name-asc'?'selected':''}>Nama A–Z</option><option value="name-desc" ${f.sort==='name-desc'?'selected':''}>Nama Z–A</option></select></div><div class="filter-reset"><button class="btn btn-light" onclick="resetListFilter('${kind}')">Reset filter</button></div></div></div>`}
function setListFilter(kind,key,value){state.filters[kind][key]=value;const y=window.scrollY;if(kind==='sales')renderSales();else renderExpenses();window.scrollTo(0,y)}
function resetListFilter(kind){state.filters[kind]={from:'',to:'',q:'',sort:'date-desc'};if(kind==='sales')renderSales();else renderExpenses()}
function aggregateSales(rows){const map={};rows.forEach(t=>{const d=normalizeDateValue(t.date);if(!d)return;map[d]??={date:d,qty:0,amount:0};map[d].qty+=Number(t.qty)||0;map[d].amount+=Number(t.amount)||0});return Object.values(map).sort((a,b)=>a.date.localeCompare(b.date))}
function salesChart(rows){const data=aggregateSales(rows);if(!data.length)return '<div class="empty">Belum ada data penjualan untuk divisualisasikan.</div>';const maxQty=Math.max(1,...data.map(x=>x.qty)),maxAmount=Math.max(1,...data.map(x=>x.amount));const width= Math.max(560,data.length*58),barW=Math.min(30,Math.max(12,Math.floor(width/data.length*.48)));const chart=(key,max,color,format)=>{const H=150,top=10,bottom=28,plot=H-bottom;return `<svg class="sales-svg" viewBox="0 0 ${width} ${H}" role="img" aria-label="Grafik ${key==='qty'?'jumlah porsi':'pendapatan'}">${[0,1,2,3].map(i=>{const y=top+(plot-top)*i/3;return `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="#e8eee9" stroke-dasharray="3 4"/>`}).join('')}${data.map((x,i)=>{const val=x[key],h=(val/max)*(plot-top),xpos=i*(width/data.length)+(width/data.length-barW)/2,y=plot-h;return `<rect x="${xpos}" y="${y}" width="${barW}" height="${Math.max(1,h)}" rx="5" fill="${color}"/><text x="${xpos+barW/2}" y="${H-8}" text-anchor="middle" font-size="10" fill="#78867e">${dateLabel(x.date).replace(/ \d{4}$/,'')}</text><title>${dateLabel(x.date)}: ${format(val)}</title>`}).join('')}</svg>`};return `<div class="sales-chart-grid"><div class="chart-panel"><div class="chart-heading"><div><b>Jumlah porsi terjual</b><small>Total ${sum(data,x=>x.qty).toLocaleString('id-ID')} porsi</small></div><span class="chart-dot green"></span></div>${chart('qty',maxQty,'#4f8c67',v=>`${v} porsi`)}</div><div class="chart-panel"><div class="chart-heading"><div><b>Pendapatan penjualan</b><small>${rupiah(sum(data,x=>x.amount))}</small></div><span class="chart-dot gold"></span></div>${chart('amount',maxAmount,'#c79a42',rupiah)}</div></div>`}
function renderSales(){const f=state.filters.sales;const all=state.data.transactions.filter(t=>t.type==='sale');const rows=sortList(all.filter(t=>dateInRange(t.date,f.from,f.to)&&filterByText(t,f.q,['description','channel','note'])),f.sort,'description');$('#content').innerHTML=`<div class="notice">Catat penjualan langsung, GrabFood, atau ShopeeFood. Grafik merangkum jumlah porsi dan pendapatan berdasarkan tanggal transaksi yang tercatat.</div><div class="section-head"><div><h2>Visualisasi penjualan</h2><p>Grafik mengikuti filter tanggal dan pencarian di bawah</p></div><button class="btn btn-primary" onclick="openTransaction('sale')">＋ Catat penjualan</button></div><div class="card">${salesChart(rows)}</div><div class="section-head"><div><h2>Riwayat penjualan</h2><p>${rows.length} dari ${all.length} transaksi</p></div></div>${filterBar('sales','Cari keterangan atau jenis penjualan')}<div class="card">${tableTransactions(rows)}</div>`}
function renderShoppingRows(items){if(!items.length)return '<div class="empty">Tidak ada item belanja sesuai filter.</div>';return `<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Barang / Kategori</th><th>Qty</th><th>Perkiraan biaya</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${items.slice().reverse().map(x=>`<tr><td>${dateLabel(x.date)}</td><td><b>${esc(x.name)}</b><div class="small muted">${esc(x.category||'')}${x.note?' · '+esc(x.note):''}</div></td><td>${esc(x.qty)} ${esc(x.unit||'')}</td><td>${rupiah(x.cost)}</td><td><span class="badge ${x.status==='Dibeli'?'':'warn'}">${esc(x.status)}</span></td><td><div class="toolbar"><button class="btn btn-light btn-small" onclick="toggleShopping('${esc(x.id)}')">${x.status==='Dibeli'?'Belum dibeli':'Tandai dibeli'}</button><button class="btn btn-light btn-small" onclick="editShopping('${esc(x.id)}')">Edit</button><button class="btn btn-light btn-small" onclick="deleteShopping('${esc(x.id)}')">Hapus</button></div></td></tr>`).join('')}</tbody></table></div>`}
function renderExpenses(){const f=state.filters.expenses;const all=state.data.transactions.filter(t=>['expense','purchase'].includes(t.type));const rows=sortList(all.filter(t=>dateInRange(t.date,f.from,f.to)&&filterByText(t,f.q,['description','category','note'])),f.sort,'description');const allItems=state.data.shopping;const items=sortList(allItems.filter(x=>dateInRange(x.date,f.from,f.to)&&filterByText(x,f.q,['name','category','note'])),f.sort,'name');$('#content').innerHTML=`<div class="section-head"><div><h2>List belanja</h2><p>${items.length} dari ${allItems.length} item checklist</p></div><button class="btn btn-primary" onclick="openShopping()">＋ Tambah list belanja</button></div>${filterBar('expenses','Cari nama barang atau keterangan')}<div class="card">${renderShoppingRows(items)}</div><div class="section-head"><div><h2>Riwayat belanja & pengeluaran</h2><p>${rows.length} dari ${all.length} transaksi tercatat</p></div><div class="toolbar"><button class="btn btn-light" onclick="downloadExpenseTemplate()">↓ Template CSV</button><button class="btn btn-light" onclick="triggerBulkExpenseImport()">↑ Upload CSV</button><button class="btn btn-primary" onclick="openTransaction('expense')">＋ Catat pengeluaran</button><input id="bulkExpenseFile" type="file" accept=".csv,text/csv" hidden onchange="handleBulkExpenseFile(this.files[0])"></div></div><div class="card">${tableTransactions(rows)}</div>`}

function downloadExpenseTemplate(){
  const rows=[
    ['date','description','amount','account','category','note'],
    ['2026-11-30','Ayam ukuran 0.8 kg',415800,'Cash','Bahan baku','Pembelian ayam hari ini'],
    ['2026-11-30','Cabai hijau',100000,'Cash','Bahan baku',''],
    ['2026-11-30','Gas LPG',25000,'Cash','Operasional','']
  ];
  const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  download(csv,'template-belanja-damai-iv.csv','text/csv;charset=utf-8;');
}
function triggerBulkExpenseImport(){
  const el=$('#bulkExpenseFile');
  if(el){el.value='';el.click()}
}
function parseCSVRows(text){
  const rows=[];let row=[],cell='',quoted=false;
  const s=String(text||'').replace(/^\uFEFF/,'');
  for(let i=0;i<s.length;i++){
    const c=s[i],n=s[i+1];
    if(quoted){
      if(c==='"'&&n==='"'){cell+='"';i++}
      else if(c==='"')quoted=false;
      else cell+=c;
    }else{
      if(c==='"')quoted=true;
      else if(c===','){row.push(cell);cell=''}
      else if(c==='\n'){row.push(cell);if(row.some(v=>String(v).trim()!==''))rows.push(row);row=[];cell=''}
      else if(c!=='\r')cell+=c;
    }
  }
  row.push(cell);if(row.some(v=>String(v).trim()!==''))rows.push(row);
  return rows;
}
function csvDateToISO(value){
  const s=String(value||'').trim();
  let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if(m)return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
  m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if(m)return `${m[3]}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;
  return '';
}
function parseBulkExpenseCSV(text){
  const raw=parseCSVRows(text);
  if(raw.length<2)throw new Error('CSV belum memiliki baris transaksi.');
  const headers=raw[0].map(h=>String(h).trim().toLowerCase());
  const required=['date','description','amount','account','category','note'];
  const missing=required.filter(h=>!headers.includes(h));
  if(missing.length)throw new Error('Kolom wajib tidak ditemukan: '+missing.join(', '));
  const index=Object.fromEntries(headers.map((h,i)=>[h,i]));
  const result=[];
  raw.slice(1).forEach((r,i)=>{
    if(!r.some(v=>String(v).trim()!==''))return;
    const get=k=>String(r[index[k]]??'').trim();
    const date=csvDateToISO(get('date'));
    const description=get('description');
    const amountText=get('amount').replace(/[Rp\s.]/gi,'').replace(/,/g,'');
    const amount=Number(amountText);
    const account=get('account')||'Cash';
    const category=get('category')||'Lainnya';
    if(!date)throw new Error(`Baris ${i+2}: tanggal tidak valid. Gunakan YYYY-MM-DD atau DD/MM/YYYY.`);
    if(!description)throw new Error(`Baris ${i+2}: keterangan belum diisi.`);
    if(!Number.isFinite(amount)||amount<=0)throw new Error(`Baris ${i+2}: nominal harus angka lebih dari 0.`);
    if(!['Cash','Grab','Shopee'].includes(account))throw new Error(`Baris ${i+2}: rekening harus Cash, Grab, atau Shopee.`);
    result.push({date,type:'expense',description,amount,account,category,note:get('note')});
  });
  if(!result.length)throw new Error('Tidak ada transaksi valid untuk diimpor.');
  return result;
}
async function handleBulkExpenseFile(file){
  if(!file)return;
  try{
    const text=await file.text();
    const rows=parseBulkExpenseCSV(text);
    const total=rows.reduce((s,r)=>s+Number(r.amount),0);
    const preview=rows.slice(0,5).map((r,i)=>`${i+1}. ${r.date} · ${r.description} · ${rupiah(r.amount)}`).join('\n');
    const more=rows.length>5?`\n...dan ${rows.length-5} transaksi lainnya`:'';
    if(!confirm(`Ditemukan ${rows.length} transaksi belanja/pengeluaran.\nTotal: ${rupiah(total)}\n\n${preview}${more}\n\nImpor seluruh transaksi ke Google Sheets?`))return;
    toast(`Mengimpor ${rows.length} transaksi...`);
    let imported=0;
    // Keep JSONP request URLs small and avoid Apps Script URL length limits.
    for(let i=0;i<rows.length;i+=15){
      const batch=rows.slice(i,i+15);
      await api('bulkSaveTransactions',{rows:batch});
      imported+=batch.length;
    }
    await loadData(false);
    toast(`${imported} transaksi berhasil diimpor`);
  }catch(e){toast('Impor gagal: '+e.message)}
}
function renderInventory(){const rows=state.data.products;$('#content').innerHTML=`<div class="notice">Stok diperbarui melalui pencatatan stok masuk/keluar. Modul ini membantu memantau persediaan; pengurangan otomatis berdasarkan resep penjualan belum diaktifkan.</div><div class="section-head"><div><h2>Daftar stok bahan baku</h2><p>${rows.length} jenis barang</p></div><button class="btn btn-primary" onclick="openProduct()">＋ Tambah bahan</button></div><div class="card">${rows.length?`<div class="table-wrap"><table><thead><tr><th>Nama bahan</th><th>Stok</th><th>Stok minimum</th><th>Harga satuan</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${rows.map(p=>`<tr><td><b>${esc(p.name)}</b></td><td>${p.stock} ${esc(p.unit||'')}</td><td>${p.minStock||0}</td><td>${rupiah(p.price)}</td><td><span class="badge ${Number(p.stock)<=Number(p.minStock)?'red':''}">${Number(p.stock)<=Number(p.minStock)?'Stok menipis':'Aman'}</span></td><td><button class="btn btn-light btn-small" onclick="stockMove('${p.id}')">Update stok</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada bahan baku. Tambahkan bahan pertama.</div>'}</div>`}
function renderDebts(){const rows=state.data.debts.slice().reverse();$('#content').innerHTML=`<div class="section-head"><div><h2>Utang & piutang</h2><p>Pantau tagihan customer dan kewajiban supplier</p></div><button class="btn btn-primary" onclick="openDebt()">＋ Catat utang/piutang</button></div><div class="grid cards">${metric('Total piutang',sum(rows.filter(x=>x.kind==='Piutang'&&x.status!=='Lunas'),x=>x.remaining),'Belum diterima dari customer','↗')}${metric('Total utang',sum(rows.filter(x=>x.kind==='Utang'&&x.status!=='Lunas'),x=>x.remaining),'Belum dibayar ke supplier','↙')}</div><div class="card" style="margin-top:16px">${rows.length?`<div class="table-wrap"><table><thead><tr><th>Jenis</th><th>Nama</th><th>Keterangan</th><th>Jatuh tempo</th><th>Sisa</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${rows.map(d=>`<tr><td><span class="badge ${d.kind==='Utang'?'warn':''}">${d.kind}</span></td><td><b>${esc(d.name)}</b></td><td>${esc(d.note||'-')}</td><td>${d.due?dateLabel(d.due):'-'}</td><td class="amount">${rupiah(d.remaining)}</td><td>${d.status==='Lunas'?'<span class="badge">Lunas</span>':'<span class="badge red">Belum lunas</span>'}</td><td>${d.status!=='Lunas'?`<button class="btn btn-light btn-small" onclick="settleDebt('${d.id}')">Bayar / terima</button>`:'-'}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada catatan utang atau piutang.</div>'}</div>`}
function renderFinance(){const b=balances(),rows=state.data.transactions.slice().reverse();$('#content').innerHTML=`<div class="grid cards">${['Grab','Shopee','Cash'].map(k=>`<div class="card"><div class="metric-label">Saldo ${k==='Grab'?'Grab Merchant':k==='Shopee'?'Shopee Merchant':'Cash'}</div><div class="metric-value">${rupiah(b[k]||0)}</div></div>`).join('')}</div><div class="section-head"><div><h2>Mutasi keuangan</h2><p>Catat pemasukan, pengeluaran, dan transfer rekening</p></div><div class="toolbar"><button class="btn btn-primary" onclick="openTransaction('income')">＋ Pemasukan</button><button class="btn btn-light" onclick="openTransaction('expense')">− Pengeluaran</button><button class="btn btn-light" onclick="openTransfer()">⇄ Transfer</button></div></div><div class="card">${tableTransactions(rows)}</div>`}
function reportRowsForDate(date){
  return state.data.transactions
    .filter(t=>normalizeDateValue(t.date)===date)
    .slice()
    .sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
}
function reportTotals(rows){
  const sales=sum(rows.filter(t=>t.type==='sale'),t=>t.amount);
  const spend=sum(rows.filter(t=>['expense','purchase'].includes(t.type)),t=>t.amount);
  return {sales,spend,difference:sales-spend,count:rows.length};
}
function reportDateLong(iso){
  const p=String(iso||'').split('-');
  if(p.length!==3)return String(iso||'-');
  const months=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  return `${Number(p[2])} ${months[Number(p[1])-1]||''} ${p[0]}`;
}
function renderReports(){
  const selectedDate=$('#reportDate')?.value||today();
  const rows=reportRowsForDate(selectedDate);
  const totals=reportTotals(rows);
  $('#content').innerHTML=`
    <div class="section-head">
      <div><h2>Laporan usaha</h2><p>Rekap transaksi berdasarkan tanggal pencatatan</p></div>
      <div class="toolbar report-actions">
        <label class="report-date-label" for="reportDate">Pilih tanggal</label>
        <input type="date" id="reportDate" value="${esc(selectedDate)}">
        <button class="btn btn-primary" onclick="exportReportPDF()">↓ Ekspor PDF</button>
        <button class="btn btn-light" onclick="exportReport()">Ekspor CSV</button>
      </div>
    </div>
    <div class="grid cards report-metrics" id="reportMetrics">
      ${metric('Total penjualan',totals.sales,reportDateLong(selectedDate),'↗')}
      ${metric('Total belanja',totals.spend,reportDateLong(selectedDate),'🛒')}
      ${metric('Selisih tercatat',totals.difference,'Penjualan dikurangi belanja','⌁')}
      ${metric('Jumlah transaksi',totals.count,'Transaksi pada tanggal dipilih','▤')}
    </div>
    <div class="section-head"><div><h2>Rekap transaksi</h2><p>${reportDateLong(selectedDate)} · ${rows.length} transaksi</p></div></div>
    <div class="card" id="reportTable">${tableTransactions(rows)}</div>`;
  $('#reportDate').addEventListener('change',e=>{
    const date=e.target.value||today();
    const selectedRows=reportRowsForDate(date);
    const t=reportTotals(selectedRows);
    $('#reportMetrics').innerHTML=`
      ${metric('Total penjualan',t.sales,reportDateLong(date),'↗')}
      ${metric('Total belanja',t.spend,reportDateLong(date),'🛒')}
      ${metric('Selisih tercatat',t.difference,'Penjualan dikurangi belanja','⌁')}
      ${metric('Jumlah transaksi',t.count,'Transaksi pada tanggal dipilih','▤')}`;
    const heading=$('#reportTable')?.previousElementSibling;
    if(heading)heading.querySelector('p').textContent=`${reportDateLong(date)} · ${selectedRows.length} transaksi`;
    $('#reportTable').innerHTML=tableTransactions(selectedRows);
  });
}
function exportReportPDF(){
  const date=$('#reportDate')?.value||today();
  const rows=reportRowsForDate(date);
  const totals=reportTotals(rows);
  const safe=(v)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=(v)=>rupiah(v);
  const transactionRows=rows.length?rows.map((t,i)=>`
    <tr>
      <td class="center">${i+1}</td>
      <td>${safe(dateLabel(t.date))}</td>
      <td><strong>${safe(t.description||'-')}</strong>${t.note?`<small>${safe(t.note)}</small>`:''}</td>
      <td>${safe(t.type)}</td>
      <td>${safe(t.account||'-')}</td>
      <td class="num">${money(t.amount)}</td>
    </tr>`).join(''):`<tr><td colspan="6" class="empty">Tidak ada transaksi pada tanggal ini.</td></tr>`;
  const doc=`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan Damai IV - ${safe(date)}</title>
  <style>
    @page{size:A4;margin:16mm 14mm}
    *{box-sizing:border-box}
    body{font-family:Arial,Helvetica,sans-serif;color:#20352b;margin:0;font-size:10pt}
    .brand{border-bottom:3px solid #244d3b;padding-bottom:13px;margin-bottom:18px}
    .eyebrow{font-size:8pt;letter-spacing:2px;text-transform:uppercase;color:#668071;font-weight:700}
    h1{font-family:Georgia,serif;font-size:23pt;margin:7px 0 4px;color:#183c2c}
    .subtitle{font-size:9pt;color:#718078}
    .date{margin-top:12px;font-size:10pt;font-weight:700}
    .summary{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0 22px}
    .box{border:1px solid #dce6df;border-radius:8px;padding:12px}
    .label{font-size:8pt;color:#718078;margin-bottom:7px}
    .value{font-size:15pt;font-weight:700;color:#183c2c}
    .value.negative{color:#b64b42}
    h2{font-family:Georgia,serif;font-size:14pt;margin:0 0 10px}
    table{width:100%;border-collapse:collapse;font-size:8.5pt}
    th{background:#244d3b;color:#fff;text-align:left;padding:9px 7px}
    td{padding:8px 7px;border-bottom:1px solid #e6ece8;vertical-align:top}
    td.center{text-align:center}td.num{text-align:right;white-space:nowrap}
    small{display:block;color:#78867e;margin-top:3px}
    .empty{text-align:center;color:#78867e;padding:20px}
    .foot{margin-top:18px;padding-top:9px;border-top:1px solid #dce6df;font-size:8pt;color:#7c8982;display:flex;justify-content:space-between}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body>
    <header class="brand"><div class="eyebrow">Laporan Keuangan Harian</div><h1>Ayam Goreng Bawang Putih Damai IV</h1><div class="subtitle">Rekap penjualan, belanja, dan transaksi usaha</div><div class="date">Tanggal laporan: ${safe(reportDateLong(date))}</div></header>
    <section class="summary">
      <div class="box"><div class="label">TOTAL PENJUALAN</div><div class="value">${money(totals.sales)}</div></div>
      <div class="box"><div class="label">TOTAL BELANJA</div><div class="value">${money(totals.spend)}</div></div>
      <div class="box"><div class="label">SELISIH TERCATAT</div><div class="value ${totals.difference<0?'negative':''}">${money(totals.difference)}</div></div>
    </section>
    <h2>Rincian Transaksi</h2>
    <table><thead><tr><th style="width:5%">No.</th><th style="width:14%">Tanggal</th><th style="width:30%">Detail</th><th style="width:15%">Kategori</th><th style="width:14%">Rekening</th><th style="width:22%;text-align:right">Nominal</th></tr></thead><tbody>${transactionRows}</tbody></table>
    <footer class="foot"><span>Ayam Goreng Bawang Putih Damai IV</span><span>${rows.length} transaksi · Dicetak ${new Date().toLocaleString('id-ID')}</span></footer>
    <script>window.addEventListener('load',()=>{setTimeout(()=>{window.focus();window.print()},250)});<\/script>
  </body></html>`;
  const win=window.open('','_blank');
  if(!win){toast('Pop-up diblokir. Izinkan pop-up untuk mengunduh PDF.');return}
  win.document.open();win.document.write(doc);win.document.close();
}
function renderSettings(first=false){$('#content').innerHTML=`<div class="setup-box"><div class="card"><h2>Database terpusat Damai IV</h2><p>Semua perangkat menggunakan satu URL Google Apps Script yang ditetapkan di file <span class="code-inline">config.js</span> pada GitHub. Setelah deployment, perangkat baru tidak perlu memasukkan URL secara manual.</p><div class="notice ${CENTRAL_ENDPOINT?'':'warn'}">${CENTRAL_ENDPOINT?'<b>Konfigurasi terpusat aktif.</b> URL database dibagikan ke semua perangkat melalui deployment Vercel.':'<b>Konfigurasi terpusat belum diisi.</b> Isi URL Apps Script satu kali di config.js, lalu commit ke GitHub.'}</div><div class="field"><label>URL database yang digunakan perangkat ini</label><input value="${esc(state.endpoint)}" readonly></div><div class="form-actions"><button class="btn btn-primary" onclick="loadData(true)">↻ Sinkronkan sekarang</button></div><div class="section-head"><h2>Status sinkronisasi</h2></div><p>Sinkronisasi otomatis berjalan setiap 10 detik saat aplikasi terbuka dan tab sedang aktif. Saat perangkat kembali aktif, aplikasi langsung mengambil data terbaru.</p><div class="notice">Gunakan alamat website Vercel yang sama pada laptop dan HP. Semua perubahan tersimpan ke spreadsheet pusat.</div><div class="section-head"><h2>Inisialisasi database</h2></div><p>Gunakan hanya jika tab database belum pernah dibuat.</p><button class="btn btn-light" onclick="initializeSheets()">Buat / periksa struktur Google Sheets</button></div></div>`;if(first)$('#pageTitle').textContent='Pengaturan awal'}
function modal(title,body){$('#modal').innerHTML=`<button class="modal-close" onclick="closeModal()">✕</button><h2>${title}</h2>${body}`;$('#modalBackdrop').classList.add('show')}
function closeModal(){$('#modalBackdrop').classList.remove('show')}
function field(label,name,type='text',opts=null,required=true){return `<div class="field"><label>${label}</label>${opts?`<select name="${name}" ${required?'required':''}>${opts.map(o=>`<option value="${o.value??o}">${o.label??o}</option>`).join('')}</select>`:`<input name="${name}" type="${type}" ${required?'required':''} ${type==='number'?'min="0" step="any"':''}>`}</div>`}
async function formSubmit(action,extra={}){
  const f=$('#dataForm');if(!f.reportValidity())return;
  const p=Object.fromEntries(new FormData(f).entries());Object.assign(p,extra);
  const submit=f.querySelector('button[type="submit"],button:not([type])');
  if(submit){submit.disabled=true;submit.dataset.originalText=submit.textContent;submit.textContent='Menyimpan...'}
  const isNewTx=action==='saveTransaction',isNewShopping=action==='saveShopping';
  const isUpdateTx=action==='updateTransaction',isUpdateShopping=action==='updateShopping';
  let optimisticId=null,collection=null;
  if(isNewTx||isNewShopping){
    collection=isNewTx?'transactions':'shopping';
    optimisticId='pending-'+Date.now();
    const optimistic={...p,id:optimisticId,createdAt:new Date().toISOString(),_pending:true};
    if(isNewShopping)optimistic.status='Belum dibeli';
    state.data[collection]=[optimistic,...(state.data[collection]||[])];
    render();
  } else if(isUpdateTx||isUpdateShopping){
    collection=isUpdateTx?'transactions':'shopping';
    const idx=(state.data[collection]||[]).findIndex(x=>String(x.id)===String(p.id));
    if(idx>=0)state.data[collection][idx]={...state.data[collection][idx],...p};
    render();
  }
  try{
    const result=await api(action,p);
    if(optimisticId&&collection){
      state.data[collection]=state.data[collection].map(x=>x.id===optimisticId?{...(result.row||p),id:(result.row&&result.row.id)||optimisticId,_pending:false}:x);
    }
    closeModal();render();toast('Data berhasil disimpan'); 
  }catch(e){
    if(optimisticId&&collection)state.data[collection]=state.data[collection].filter(x=>x.id!==optimisticId);
    if((isUpdateTx||isUpdateShopping)&&collection)await loadData();
    else render();
    toast('Gagal menyimpan: '+e.message);
    if(submit){submit.disabled=false;submit.textContent=submit.dataset.originalText||'Simpan'}
  }
}
function setFormValues(values){const f=$('#dataForm');Object.entries(values||{}).forEach(([k,v])=>{const el=f.elements.namedItem(k);if(el)el.value=(k==='date'||k==='due')?normalizeDateValue(v):(v??'')})}
function editTransaction(id){const t=state.data.transactions.find(x=>String(x.id)===String(id));if(!t)return toast('Transaksi tidak ditemukan');const type=t.type;const title=type==='sale'?'Edit penjualan':(['expense','purchase'].includes(type)?'Edit belanja/pengeluaran':type==='income'?'Edit pemasukan':type==='transfer'?'Edit transfer':'Edit transaksi');modal(title,`<form id="dataForm" onsubmit="event.preventDefault();formSubmit('updateTransaction',{id:'${esc(t.id)}',type:'${esc(type)}'})"><div class="form-grid">${field('Tanggal','date','date')}${field('Keterangan','description')}${field('Nominal (Rp)','amount','number')}${field('Rekening','account','text',[{value:'Cash',label:'Cash'},{value:'Grab',label:'Grab Merchant'},{value:'Shopee',label:'Shopee Merchant'}])}${type==='transfer'?field('Ke rekening','toAccount','text',['Cash','Grab','Shopee']):''}${type==='sale'?field('Jenis penjualan','channel','text',['Ayam saja','Ayam + nasi','Menu lainnya']):''}${type==='sale'?field('Jumlah porsi','qty','number'):''}${!['sale','transfer'].includes(type)?field('Kategori','category','text',['Ayam fresh','Beras','Timun','Cabe rawit','Bawang putih','Sasa','Royko','Garam','Sterofoam','Kertas nasi','Operasional','Listrik/Air','Transportasi','Lainnya']):''}${field('Catatan (opsional)','note','text',null,false)}</div><div class="form-actions"><button type="button" class="btn btn-light" onclick="closeModal()">Batal</button><button class="btn btn-primary">Simpan perubahan</button></div></form>`);setFormValues(t)}
function deleteTransaction(id){const t=state.data.transactions.find(x=>String(x.id)===String(id));if(!t)return toast('Transaksi tidak ditemukan');if(!confirm(`Hapus transaksi "${t.description||t.type}" sebesar ${rupiah(t.amount)}? Tindakan ini tidak dapat dibatalkan.`))return;api('deleteTransaction',{id}).then(()=>{toast('Transaksi berhasil dihapus');loadData()}).catch(e=>toast(e.message))}
function shoppingCategoryFields(x={}){const opts=SHOPPING_CATEGORIES.map(c=>({value:c.value,label:c.unit?`${c.value} · ${c.unit}`:c.value}));const category=x.category|| (SHOPPING_CATEGORIES.some(c=>c.value===x.name)?x.name:'Lainnya');const unit=(SHOPPING_CATEGORIES.find(c=>c.value===category)||{}).unit||x.unit||'';return `<div class="field"><label>Kategori belanja</label><select name="category" id="shoppingCategory" onchange="syncShoppingCategory()">${opts.map(o=>`<option value="${esc(o.value)}" ${o.value===category?'selected':''}>${esc(o.label)}</option>`).join('')}</select></div><div class="field" id="shoppingCustomName" style="${category==='Lainnya'?'':'display:none'}"><label>Nama barang lainnya</label><input name="customName" value="${esc(category==='Lainnya'?x.name||'':'')}" placeholder="Isi nama barang"></div><div class="field"><label>Jumlah</label><input name="qty" type="number" min="0.01" step="any" required value="${esc(x.qty??'')}"></div><div class="field"><label>Satuan</label><input name="unit" id="shoppingUnit" value="${esc(unit)}" ${category==='Lainnya'?'placeholder="Isi satuan manual"':'readonly'}></div>`}
function syncShoppingCategory(){const cat=$('#shoppingCategory')?.value;const def=SHOPPING_CATEGORIES.find(c=>c.value===cat);const unit=$('#shoppingUnit');if(unit){unit.value=def?.unit||'';unit.readOnly=cat!=='Lainnya';unit.placeholder=cat==='Lainnya'?'Isi satuan manual':'';}const custom=$('#shoppingCustomName');if(custom)custom.style.display=cat==='Lainnya'?'':'none';}
function editShopping(id){const x=state.data.shopping.find(a=>String(a.id)===String(id));if(!x)return toast('Item belanja tidak ditemukan');modal('Edit daftar belanja',`<form id="dataForm" onsubmit="event.preventDefault();const f=this;const cat=f.elements.category.value;const name=cat==='Lainnya'?f.elements.customName.value.trim():cat;if(!name){toast('Nama barang harus diisi');return}formSubmit('updateShopping',{id:'${esc(x.id)}',name,category:cat,qty:f.elements.qty.value,unit:f.elements.unit.value})"><div class="form-grid">${field('Tanggal','date','date')}${shoppingCategoryFields(x)}${field('Perkiraan biaya (Rp)','cost','number')}${field('Status','status','text',['Belum dibeli','Dibeli'])}${field('Keterangan','note','text',null,false)}</div><div class="form-actions"><button type="button" class="btn btn-light" onclick="closeModal()">Batal</button><button class="btn btn-primary">Simpan perubahan</button></div></form>`);setFormValues(x)}
function deleteShopping(id){const x=state.data.shopping.find(a=>String(a.id)===String(id));if(!x)return toast('Item belanja tidak ditemukan');if(!confirm(`Hapus item belanja "${x.name}"? Tindakan ini tidak dapat dibatalkan.`))return;api('deleteShopping',{id}).then(()=>{toast('Item belanja berhasil dihapus');loadData()}).catch(e=>toast(e.message))}
function openTransaction(type){const title={sale:'Catat penjualan',expense:'Catat pengeluaran',income:'Catat pemasukan'}[type]||'Catat transaksi';modal(title,`<form id="dataForm" onsubmit="event.preventDefault();formSubmit('saveTransaction',{type:'${type}'})"><div class="form-grid">${field('Tanggal','date','date')}${field('Keterangan','description')}${field('Nominal (Rp)','amount','number')}${field('Rekening','account','text',[{value:'Cash',label:'Cash'},{value:'Grab',label:'Grab Merchant'},{value:'Shopee',label:'Shopee Merchant'}])}${type==='sale'?field('Jenis penjualan','channel','text',['Ayam saja','Ayam + nasi','Menu lainnya']):''}${type==='sale'?field('Jumlah porsi','qty','number'):''}${type!=='sale'?field('Kategori','category','text',['Ayam fresh','Beras','Timun','Cabe rawit','Bawang putih','Sasa','Royko','Garam','Sterofoam','Kertas nasi','Operasional','Listrik/Air','Transportasi','Lainnya']):''}${field('Catatan (opsional)','note','text',null,false)}</div><div class="form-actions"><button type="button" class="btn btn-light" onclick="closeModal()">Batal</button><button class="btn btn-primary">Simpan transaksi</button></div></form>`);$('#dataForm [name=date]').value=today()}
function openTransfer(){modal('Transfer antar rekening',`<form id="dataForm" onsubmit="event.preventDefault();formSubmit('saveTransaction',{type:'transfer'})"><div class="form-grid">${field('Tanggal','date','date')}${field('Nominal (Rp)','amount','number')}${field('Dari rekening','account','text',['Cash','Grab','Shopee'])}${field('Ke rekening','toAccount','text',['Cash','Grab','Shopee'])}${field('Catatan','description')}</div><div class="form-actions"><button type="button" class="btn btn-light" onclick="closeModal()">Batal</button><button class="btn btn-primary">Simpan transfer</button></div></form>`);$('#dataForm [name=date]').value=today()}
function openShopping(){modal('Tambah daftar belanja',`<form id="dataForm" onsubmit="event.preventDefault();const f=this;const cat=f.elements.category.value;const name=cat==='Lainnya'?f.elements.customName.value.trim():cat;if(!name){toast('Nama barang harus diisi');return}formSubmit('saveShopping',{name,category:cat,qty:f.elements.qty.value,unit:f.elements.unit.value})"><div class="form-grid">${field('Tanggal','date','date')}${shoppingCategoryFields()}${field('Perkiraan biaya (Rp)','cost','number')}${field('Keterangan','note','text',null,false)}</div><div class="form-actions"><button type="button" class="btn btn-light" onclick="closeModal()">Batal</button><button class="btn btn-primary">Simpan item</button></div></form>`);$('#dataForm [name=date]').value=today()}
function openProduct(){modal('Tambah bahan baku',`<form id="dataForm" onsubmit="event.preventDefault();formSubmit('saveProduct')"><div class="form-grid">${field('Nama bahan','name')}${field('Satuan','unit','text',['kg','gram','liter','pcs','ikat','pack','dus'])}${field('Stok awal','stock','number')}${field('Stok minimum','minStock','number')}${field('Harga per satuan (Rp)','price','number')}</div><div class="form-actions"><button type="button" class="btn btn-light" onclick="closeModal()">Batal</button><button class="btn btn-primary">Simpan bahan</button></div></form>`)}
function stockMove(id){const p=state.data.products.find(x=>x.id===id);modal('Perbarui stok: '+esc(p.name),`<form id="dataForm" onsubmit="event.preventDefault();formSubmit('stockMove',{id:'${id}'})"><div class="form-grid">${field('Jenis pergerakan','movement','text',['Masuk','Keluar','Penyesuaian'])}${field('Jumlah','qty','number')}${field('Tanggal','date','date')}${field('Catatan','note','text',null,false)}</div><div class="form-actions"><button type="button" class="btn btn-light" onclick="closeModal()">Batal</button><button class="btn btn-primary">Simpan stok</button></div></form>`);$('#dataForm [name=date]').value=today()}
function openDebt(){modal('Catat utang / piutang',`<form id="dataForm" onsubmit="event.preventDefault();formSubmit('saveDebt')"><div class="form-grid">${field('Jenis','kind','text',['Piutang','Utang'])}${field('Nama customer / supplier','name')}${field('Nominal (Rp)','amount','number')}${field('Tanggal','date','date')}${field('Jatuh tempo','due','date',null,false)}${field('Keterangan','note','text',null,false)}</div><div class="form-actions"><button type="button" class="btn btn-light" onclick="closeModal()">Batal</button><button class="btn btn-primary">Simpan catatan</button></div></form>`);$('#dataForm [name=date]').value=today()}
function settleDebt(id){const d=state.data.debts.find(x=>x.id===id);const n=prompt(`Masukkan nominal ${d.kind==='Piutang'?'penerimaan':'pembayaran'} (sisa ${rupiah(d.remaining)}):`,d.remaining);if(n===null)return;const amount=Number(n);if(!amount||amount<=0||amount>Number(d.remaining)){toast('Nominal tidak valid');return}api('settleDebt',{id,amount,date:today()}).then(()=>{toast('Pelunasan dicatat');loadData()}).catch(e=>toast(e.message))}
function toggleShopping(id){const x=state.data.shopping.find(a=>a.id===id);api('updateShopping',{id,status:x.status==='Dibeli'?'Belum dibeli':'Dibeli'}).then(()=>loadData()).catch(e=>toast(e.message))}
function saveEndpoint(){const v=$('#endpointInput').value.trim();if(!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(v)){toast('URL harus berupa Web App Google Apps Script yang berakhiran /exec');return}state.endpoint=v;localStorage.setItem('damai_endpoint',v);toast('URL tersimpan pada browser ini. Untuk semua perangkat, isi config.js di GitHub.');loadData()}
async function initializeSheets(){try{await api('initialize');toast('Database Google Sheets siap digunakan');loadData()}catch(e){toast(e.message)}}
function exportReport(){const date=$('#reportDate')?.value||today();const rows=reportRowsForDate(date);const totals=reportTotals(rows);const csv=[['LAPORAN AYAM GORENG BAWANG PUTIH DAMAI IV'],['Tanggal',reportDateLong(date)],['Total penjualan',totals.sales],['Total belanja',totals.spend],['Selisih tercatat',totals.difference],[],['Tanggal','Jenis','Keterangan','Rekening','Nominal','Catatan'],...rows.map(t=>[t.date,t.type,t.description,t.account,t.amount,t.note])].map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');download(csv,`rekap-damai-iv-${date}.csv`,'text/csv;charset=utf-8;')}
function download(content,name,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+content],{type}));a.download=name;a.click();URL.revokeObjectURL(a.href)}
document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.addEventListener('click',()=>nav(b.dataset.page)));$('#refreshBtn').addEventListener('click',()=>loadData(true));$('#menuToggle').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));$('#modalBackdrop').addEventListener('click',e=>{if(e.target.id==='modalBackdrop')closeModal()});$('#todayLabel').textContent=new Date().toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short',year:'numeric'});window.addEventListener('focus',()=>{if(state.endpoint)loadData()});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&state.endpoint)loadData()});if(state.endpoint){loadData();startRealtimeSync()}else renderSettings(true);
