function parse(t){t=String(t||'').replace(/^\uFEFF/,'').split(/\r?\n/).filter(function(l){return !/^\s*#( |-|$)/.test(l)}).join('\n').trim();if(!t)return {head:[],rows:[]};
 var l=t.split('\n')[0],d=['\t',';',','].map(function(c){return [l.split(c).length,c]}).sort(function(a,b){return b[0]-a[0]})[0];d=d[0]>1?d[1]:',';
 var R=[],r=[],c='',q=false,e=false,bad=false;for(var i=0;i<t.length;i++){var x=t[i];if(!q&&e){if(x===d||x==='\n')e=false;else if(x.trim())bad=true}if(q){if(x==='"'){if(t[i+1]==='"'){c+='"';i++}else{q=false;e=true}}else c+=x}else if(x==='"'&&c==='')q=true;else if(x===d){r.push(c);c=''}else if(x==='\n'){r.push(c);R.push(r);r=[];c=''}else c+=x}
 r.push(c);R.push(r);if(q)bad=true;R=R.map(function(z){return z.map(function(s){return s.trim()})}).filter(function(z){return z.some(Boolean)});
 if(!R.length)return {head:[],rows:[]};var hh=R[0].join('|');R=R.filter(function(z,i){return !i||z.join('|')!==hh});var h=R[0],has=h.some(function(s){return /[a-z\u3040-\u9fff]{3}/i.test(s)})&&!(h.length===1&&/\d/.test(h[0]));var T=has?{head:h,rows:R.slice(1)}:{head:h.map(function(_,i){return 'column '+(i+1)}),rows:R};if(bad)T.broken=true;return T}
function guess(h){function f(){for(var k=0;k<arguments.length;k++){for(var i=0;i<h.length;i++)if(arguments[k].test(h[i]))return i}return -1}
 var id=f(/^transaction[ _]?id$/i,/^order[ _]?(number|no\.?|name|#)$/i,/^order[ _]?id$/i,/^(注文番号|受注番号|注文ID|取引 ?ID)$/i,/^order$/i,/^name$/i,/order|transaction|注文|取引/i);
 return {id:id<0?0:id,date:f(/^created at$/i,/^(order date|date created|注文日時?|受注日時?)$/i,/^(date|paid at)$/i,/date|created|日時|日付/i),pay:f(/^(payment method|payment method title|payment|支払い?方法|決済方法)$/i,/payment.*(method|title)|支払|決済/i),status:f(/^(financial status|order status|status|ステータス|注文状況|決済状況|支払い状況|注文ステータス|決済ステータス)$/i)}}
function nid(s){return String(s||'').trim().replace(/^#/,'').replace(/^(\d+)\.0$/,'$1').toLowerCase()}
// The kit passes normalized rows to compare(). The free pages validate their raw CSVs here.
function prepareFree(A,B,c){
  if(A.broken||B.broken)return {error:'quotes'};
  if(JSON.stringify(A)===JSON.stringify(B))return {error:'same'};
  var metrics=[/^(e-?commerce purchases|e ?コマース購入数?)$/i,/^(purchases|購入数)$/i,
    /^(transactions|取引数|トランザクション数)$/i,/^(event count|イベント数)$/i];
  var quantity=metrics.map(function(rx){return B.head.findIndex(function(h,i){return i!==c.tid&&rx.test(h)})})
    .find(function(i){return i>=0});
  if(quantity===undefined)return {error:'metric'};
  var shop=A.head.some(function(h){return /^(financial status|lineitem name|paid at)$/i.test(h)});
  if(/^name$/i.test(A.head[c.id])&&(!shop||A.rows.some(function(r){
    var v=r[c.id];return v&&!/^#?[a-z0-9_.-]*\d[a-z0-9_.-]*$/i.test(v);
  })))return {error:'name'};
  var source=A.head.findIndex(function(h){return /^(source|order source|source name|注文元)$/i.test(h)});
  var flags=A.head.map(function(h,i){
    return /^(test|test order|is test|テスト注文|draft|is draft|pos|is pos|renewal|subscription renewal|is renewal)$/i.test(h)?i:-1;
  }).filter(function(i){return i>=0});
  var excluded=new Set();
  var orderDate=c.date>=0?c.date:guess(A.head).date;
  var a=freeScope(A,c.id,orderDate),b=freeScope(B,c.tid,guess(B.head).date);
  if(a.collision||b.collision)return {error:'collision'};
  if(a.first&&b.first&&(a.last<b.first||b.last<a.first))return {error:'period'};
  var storeFields=[/^(store|shop)[ _](id|identifier)$|^(店舗ID|ストアID)$/i,
    /^(store|shop)[ _]domain$/i,/^(store|shop)([ _]name)?$|^(店舗名?|ストア名?)$/i];
  function stores(data,pattern,id){
    var i=data.head.findIndex(function(h){return pattern.test(h)});
    return new Set(data.rows.filter(function(r){return freeId(r[id])&&r[i]}).map(function(r){return r[i]}));
  }
  if(storeFields.some(function(pattern){
    var left=stores(A,pattern,c.id),right=stores(B,pattern,c.tid);
    return left.size&&right.size&&(left.size!==right.size||Array.from(left).some(function(v){return !right.has(v)}));
  }))return {error:'store'};
  A.rows.forEach(function(r){
    var id=freeId(r[c.id]);
    if(id&&(/^(pos|point[ _-]?of[ _-]?sale|test|draft|subscription[ _-]?renewal|renewal|phone|marketplace)(?:$|[ _-])|^(店頭|下書き|定期更新)$/i.test(r[source]||'')||
      /^(pos|test|subscription[ _-]?renewal|renewal|店頭|定期更新)$/i.test(r[c.status]||'')||
      flags.some(function(i){return r[i]&&!/^(0|false|no|n|いいえ)$/i.test(r[i])})))excluded.add(id);
  });
  var ga=Object.create(null),matched=new Set(),far=new Set(),near=new Set();
  B.rows.forEach(function(r,i){
    var id=freeId(r[c.tid]),value=String(r[quantity]||'');
    if(!id||!/^\d+(?:,\d{3})*(?:\.0+)?$/.test(value))return;
    var n=Number(value.replace(/,/g,''));
    if(!Number.isSafeInteger(n)||n<=0)return;
    ga[id]=(ga[id]||0)+n;
    if(!a.ids.has(id))return;
    matched.add(id);
    var date=a.dates.get(id),other=b.rowDays[i];
    if(date&&other){
      var different=Math.abs(Date.parse(date)-Date.parse(other))>7*86400000;
      (different?far:near).add(id);
    }
  });
  near.forEach(function(id){far.delete(id)});
  if(far.size&&far.size*2>=matched.size)return {error:'dates'};
  return {id:freeId,ga:ga,excluded:excluded,unverified:!a.first||!b.first};
}
function freeId(value){
  var id=String(value||'').trim().replace(/^#/,'').replace(/^(\d+)\.0$/,'$1');
  return /^(\(not set\)|\(other\)|totals?|grand total|合計)$/i.test(id)?'':id;
}
function freeDay(value,hint){
  var v=String(value||'').trim();
  var d=/^\d{8}$/.test(v)?v.slice(0,4)+'-'+v.slice(4,6)+'-'+v.slice(6):day(v,hint);
  var stamp=new Date(d+'T00:00:00Z');
  return d&&!isNaN(stamp)&&stamp.toISOString().slice(0,10)===d?d:'';
}
function freeScope(data,idCol,dateCol){
  var hint=order(data.rows.map(function(r){return r[dateCol]}));
  var first='',last='',dates=new Map(),ids=new Set(),folded=new Map(),collision=false;
  var rowDays=data.rows.map(function(r){
    var id=freeId(r[idCol]);
    if(!id)return '';
    ids.add(id);
    var lower=id.toLowerCase(),d=freeDay(r[dateCol],hint);
    if(folded.has(lower)&&folded.get(lower)!==id||d&&dates.has(id)&&dates.get(id)!==d)collision=true;
    folded.set(lower,id);
    if(d){
      dates.set(id,d);
      if(!first||d<first)first=d;
      if(d>last)last=d;
    }
    return d;
  });
  return {first:first,last:last,dates:dates,ids:ids,rowDays:rowDays,collision:collision};
}
function compareFree(A,B,c,prepared){
  var free=prepared||prepareFree(A,B,c);
  return free.error?{error:free.error}:compare(A,B,c,undefined,free);
}
// 11/05/2026 のような日付は、列のどこかに13以上の数があるときだけ月日の順が分かる
function order(L){var a=0,b=0;L.forEach(function(s){var m=String(s||'').match(/^\s*(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{4}/);if(m){if(+m[1]>12)a++;else if(+m[2]>12)b++}});return a&&!b?'dmy':b&&!a?'mdy':''}
function day(s,k){s=String(s||'');var u=s.match(/^\s*(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);if(u){if(!k)return '';var M=k==='dmy'?u[2]:u[1],Q=k==='dmy'?u[1]:u[2];return u[3]+'-'+('0'+M).slice(-2)+'-'+('0'+Q).slice(-2)}var m=s.match(/(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})/);if(m)return m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2);var d=/[a-z]{3}/i.test(s)?new Date(s):null;return d&&!isNaN(d)?d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2):''}
function zed(a,n,b,m){var p=(a+b)/(n+m),s=Math.sqrt(p*(1-p)*(1/n+1/m));return s?(a/n-b/m)/s:0}
// 状態の分け方。DEADは売上にならない注文、WAITは支払い待ち。WAITのうちpendingと未払だけは、もとの集計でも外している
var DEAD=/cancel|void|fail|draft|キャンセル|取消|取り消|失敗|下書き|無効/i,PEND=/pending|未払/i,WAIT=/pending|未払|on[ _-]?hold|保留|入金待|支払い?待/i;
// m: 省略=もとの集計、'without'=支払い待ちをすべて外す、'with'=支払い待ちをすべて含める
function compare(A,B,c,m,free){var key=free?free.id:nid,readDay=free?freeDay:day,out=m==='without'?WAIT:m==='with'?null:PEND,o=Object.create(null),skip=0,seen=Object.create(null),off=Object.create(null),dl=c.date>=0?A.rows.map(function(r){return r[c.date]}):[],k=order(dl),amb=dl.some(function(s){return s&&!readDay(s,k)&&/\d[-\/.]\d/.test(s)});
 // Shopifyは商品ごとに1行で、状態は1行目だけ。同じ注文のどれかの行が取消なら、注文ごと除く
 if(c.status>=0)A.rows.forEach(function(r){var s=r[c.status]||'';if(DEAD.test(s)||out&&out.test(s))off[key(r[c.id])]=1});
 A.rows.forEach(function(r){var i=key(r[c.id]);if(!i)return;if(off[i]||free&&free.excluded.has(i)){if(!seen[i])skip++;seen[i]=1;return}
  var x=o[i]||(o[i]={day:'',pay:''});if(c.date>=0&&!x.day)x.day=readDay(r[c.date],k);
  var pay=r[c.pay];if(c.pay>=0&&pay){if(!x.pay)x.pay=pay;else if(free&&x.pay!==pay)x.mixed=true}});
 var t=free?free.ga:Object.create(null),ex=0,dup=0;
 // The kit supplies aggregated counts and removes duplicates for excluded orders itself.
 if(!free){var qi=-1;B.head.forEach(function(h,i){if(i!==c.tid&&qi<0&&/^(e-?commerce purchases|purchases|event count|e ?コマース購入数?|イベント数)$/i.test(h))qi=i});if(qi<0)B.head.forEach(function(h,i){if(i!==c.tid&&/purchase|event count|購入/i.test(h)&&!/revenue|item|purchaser|user|rate|収益|アイテム|商品|購入者|ユーザー|率/i.test(h)&&qi<0)qi=i});
 B.rows.forEach(function(r){var i=nid(r[c.tid]);if(!i||/^(\(not set\)|\(other\)|totals?|grand total|合計)$/.test(i))return;t[i]=(t[i]||0)+(qi>=0?parseFloat(String(r[qi]).replace(/,/g,''))||0:1)});}
 Object.keys(t).forEach(function(i){if(!o[i]&&!seen[i])ex++;else if(t[i]>1&&(o[i]||!free))dup++});
 var K=Object.keys(o),miss=K.filter(function(i){return !t[i]}),G=Object.create(null),D=Object.create(null);
 K.forEach(function(i){var h=t[i]?1:0,p=o[i].pay,d=o[i].day;if(p&&!o[i].mixed){G[p]=G[p]||[0,0];G[p][0]+=h;G[p][1]++}if(d){D[d]=D[d]||[0,0];D[d][0]+=h;D[d][1]++}});
 var hit=K.length-miss.length,pays=Object.keys(G).map(function(p){var a=G[p],n=a[1],m=pn-n;return {name:p,hit:a[0],n:n}}),pn=pays.reduce(function(s,x){return s+x.n},0),ph=pays.reduce(function(s,x){return s+x.hit},0);
 pays.forEach(function(x){var m=pn-x.n;x.bad=x.n>=10&&m>=10&&x.hit/x.n<(ph-x.hit)/m-.2&&zed(x.hit,x.n,ph-x.hit,m)<-3});pays.sort(function(a,b){return a.hit/a.n-b.hit/b.n});
 var ds=Object.keys(D).sort(),best=null,ah=0,an=0,th=0,tn=0;ds.forEach(function(d){th+=D[d][0];tn+=D[d][1]});
 ds.forEach(function(d,i){if(i){var bh=th-ah,bn=tn-an;if(an>=10&&bn>=10&&ah/an-bh/bn>=.2){var z=zed(ah,an,bh,bn);if(z>=3.5&&(!best||z>best.z))best={day:d,z:z,ah:ah,an:an,bh:bh,bn:bn}}}ah+=D[d][0];an+=D[d][1]});
 return {rows:B.rows.length,total:K.length,hit:hit,miss:miss,pays:pays,drop:best,skip:skip,extra:ex,dup:dup,ga:Object.keys(t).length,days:ds,amb:amb,unverified:free&&free.unverified,mixed:K.filter(function(i){return o[i].mixed}).length}}
function pc(a,n){return n?Math.round(100*a/n)+'%':'n/a'}
var freeErrors={
  quotes:'A quotation mark in one CSV is not closed correctly, so rows could be lost. Export the file again, or fix that row, before comparing.',
  same:'Both inputs contain the same CSV. Choose separate order and GA4 exports.',
  metric:'The GA4 CSV needs a purchase metric such as Ecommerce purchases.',
  name:'The selected Name column could contain customer names. Choose an order number column.',
  collision:'One file has IDs that differ only in letter case or repeat on different dates. Check the ID and date columns.',
  period:'The dates in the two files do not overlap. Export the same period from both sources.',
  store:'The store identifiers in the two files differ. Export data for the same store.',
  dates:'At least half of the matching IDs are more than seven days apart. Check the date range and ID columns.'
};
function report(r){
 if(r.error)return freeErrors[r.error];
 var warning=r.unverified?'\nThe two files have not been verified to cover the same period and store.':'';
 if(!r.total&&r.skip)return 'No orders to compare. Orders left out: '+r.skip+'.'+warning;
 if(!r.total)return 'No order numbers found. Check the order number column.'+warning;
 if(!r.hit)return 'None of the '+r.total+' order numbers match a GA4 transaction ID ('+r.ga+' in GA4).'+warning+
  '\nCheck the selected ID columns, date range and store.'+(r.skip?'\nOrders left out: '+r.skip+'.':'')+
  '\nUnmatched order numbers: '+r.miss.slice(0,30).join(', ');
 var L=['GA4 has '+r.hit+' of '+r.total+' orders ('+pc(r.hit,r.total)+'). '+r.miss.length+' missing.'+warning];if(r.days.length)L.push('Orders from '+r.days[0]+' to '+r.days[r.days.length-1]+'.');
 if([10,25,50,100,250,500].indexOf(r.ga)>=0||[10,25,50,100,250,500].indexOf(r.rows)>=0)L.push('Check this first: the GA4 file has exactly '+([10,25,50,100,250,500].indexOf(r.ga)>=0?r.ga:r.rows)+' rows, so it may have been cut off. Set "Show rows" to 500, or export shorter date ranges.');
 L.push('');if(r.drop)L.push('Started around '+r.drop.day+': '+r.drop.ah+' of '+r.drop.an+' ('+pc(r.drop.ah,r.drop.an)+') before, '+r.drop.bh+' of '+r.drop.bn+' ('+pc(r.drop.bh,r.drop.bn)+') from that day on.');else if(r.days.length>1)L.push('No clear start day found.');if(r.amb)L.push((r.days.length?'Some dates were left out':'Start day not checked')+': dates like 11/05/2026 or 11/05/26 could be day first or month first. Use dates like 2026-11-05.');
 if(r.pays.length>1){L.push('By payment method:');r.pays.forEach(function(p){L.push('- '+p.name+': '+p.hit+' of '+p.n+' in GA4 ('+pc(p.hit,p.n)+')'+(p.bad?'  <- much lower than the others':p.n<10?'  (too few to judge)':''))})}
 if(r.dup)L.push('Counted more than once in GA4: '+r.dup+' orders.');if(r.extra)L.push('In GA4 but not in the order file: '+r.extra+'. Check that the dates match.');if(r.skip)L.push('Orders left out: '+r.skip+'.');if(r.mixed)L.push('Orders left out of the payment breakdown because they use multiple methods: '+r.mixed+'.');
 if(r.miss.length)L.push('','Missing order numbers'+(r.miss.length>30?' (first 30)':'')+': '+r.miss.slice(0,30).join(', '));return L.join('\n')}
// 支払い待ちの注文を別に数える。どちらの集計が正しいかは店の計測の設定で決まるので、両方を出す
function waiting(A,B,c,free){
 if(c.status<0||free&&free.error)return null;
 var key=free?free.id:nid,S=Object.create(null),t=Object.create(null),g=free?free.ga:Object.create(null);
 var N=[],w=0,h=0,miss=[],all=compare(A,B,c,'with',free);
 A.rows.forEach(function(r){
  var i=key(r[c.id]),s=r[c.status]||'';if(!i||free&&free.excluded.has(i))return;
  var k=DEAD.test(s)?3:WAIT.test(s)?2:s?1:0;if(!t[i]||k>t[i].k)t[i]={k:k,s:s};
 });
 if(!free)B.rows.forEach(function(r){g[nid(r[c.tid])]=1});
 Object.keys(t).forEach(function(i){
  var x=t[i],n=x.s.toLowerCase(),e=S[n];
  if(!e){e=S[n]={name:x.s,hit:0,n:0,wait:x.k===2,counted:x.k<2||(x.k===2&&!PEND.test(x.s))};N.push(e)}
  var hit=free||x.k===3?!!g[i]:all.miss.indexOf(i)<0;e.n++;if(hit)e.hit++;if(x.k===2){w++;if(hit)h++;else miss.push(i)}
 });
 return {statuses:N,n:w,hit:h,miss:miss,without:compare(A,B,c,'without',free),withAll:all};
}
function waitText(w){if(!w||!w.n)return '';function line(l,r){if(!r.total)return '- '+l+': no orders to compare.';var b=r.pays.filter(function(p){return p.bad}).map(function(p){return p.name});
  return '- '+l+': GA4 has '+r.hit+' of '+r.total+' ('+pc(r.hit,r.total)+'), '+r.miss.length+' missing.'+(r.drop?' Started around '+r.drop.day+'.':r.days.length>1?' No clear start day.':'')+(b.length?' Much lower: '+b.join(', ')+'.':'')}
 var L=['Orders still waiting for payment: '+w.n+'.'];w.statuses.forEach(function(s){if(s.wait)L.push('- '+s.name+': '+s.hit+' of '+s.n+' in GA4 ('+pc(s.hit,s.n)+'), '+(s.counted?'counted':'left out')+' above')});
 L.push('Both ways of counting:',line('Without them',w.without),line('With all of them',w.withAll),'Which one is right depends on your store. If it sends the purchase at checkout, use the count with them. If it sends it only after payment, waiting orders are expected to be missing, so use the count without them. Check which order statuses your tracking plugin sends.');return L.join('\n')}
function sample(){var a=['Name,Created at,Payment Method,Financial Status'],b=['# ----------------------------------------','# Sample','# ----------------------------------------','Transaction ID,Ecommerce purchases'],x=7;function R(){x=(x*16807)%2147483647;return x/2147483647}
 for(var i=0;i<140;i++){var d=1+Math.floor(i/5),p=['Card','PayPal','Klarna'][Math.floor(R()*3)],n=1001+i;a.push('#'+n+',2026-11-'+('0'+d).slice(-2)+' 10:00:00,'+p+','+(i%47===5?'voided':'paid'));var miss=d>=15&&p==='Klarna'?R()<.95:R()<.08;if(!miss&&i%47!==5)b.push('#'+n+','+(i===20?2:1))}return [a.join('\n'),b.join('\n')]}
export {parse,guess,freeId as nid,order,freeDay as day,prepareFree,freeErrors,compareFree as compare,report,waitingForCsv as waiting,waitText,sample}

function waitingForCsv(A,B,c,prepared=prepareFree(A,B,c)){
  return waiting(A,B,c,prepared);
}
