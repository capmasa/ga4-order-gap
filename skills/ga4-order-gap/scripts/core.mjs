function parse(t){t=String(t||'').replace(/^\uFEFF/,'').split(/\r?\n/).filter(function(l){return !/^\s*#( |-|$)/.test(l)}).join('\n').trim();if(!t)return {head:[],rows:[]};
 var l=t.split('\n')[0],d=['\t',';',','].map(function(c){return [l.split(c).length,c]}).sort(function(a,b){return b[0]-a[0]})[0];d=d[0]>1?d[1]:',';
 var R=[],r=[],c='',q=false;for(var i=0;i<t.length;i++){var x=t[i];if(q){if(x==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=x}else if(x==='"'&&c==='')q=true;else if(x===d){r.push(c);c=''}else if(x==='\n'){r.push(c);R.push(r);r=[];c=''}else c+=x}
 r.push(c);R.push(r);R=R.map(function(z){return z.map(function(s){return s.trim()})}).filter(function(z){return z.some(Boolean)});
 if(!R.length)return {head:[],rows:[]};var hh=R[0].join('|');R=R.filter(function(z,i){return !i||z.join('|')!==hh});var h=R[0],has=h.some(function(s){return /[a-z\u3040-\u9fff]{3}/i.test(s)})&&!(h.length===1&&/\d/.test(h[0]));return has?{head:h,rows:R.slice(1)}:{head:h.map(function(_,i){return 'column '+(i+1)}),rows:R}}
function guess(h){function f(){for(var k=0;k<arguments.length;k++){for(var i=0;i<h.length;i++)if(arguments[k].test(h[i]))return i}return -1}
 var id=f(/^transaction[ _]?id$/i,/^order[ _]?(number|no\.?|name|#)$/i,/^order[ _]?id$/i,/^(注文番号|受注番号|注文ID|取引 ?ID)$/i,/^order$/i,/^name$/i,/order|transaction|注文|取引/i);
 return {id:id<0?0:id,date:f(/^created at$/i,/^(order date|date created|注文日時?|受注日時?)$/i,/^(date|paid at)$/i,/date|created|日時|日付/i),pay:f(/^(payment method|payment method title|payment|支払い?方法|決済方法)$/i,/payment.*(method|title)|支払|決済/i),status:f(/^(financial status|order status|status|ステータス)$/i)}}
function nid(s){return String(s||'').trim().replace(/^#/,'').replace(/^(\d+)\.0$/,'$1').toLowerCase()}
// 11/05/2026 のような日付は、列のどこかに13以上の数があるときだけ月日の順が分かる
function order(L){var a=0,b=0;L.forEach(function(s){var m=String(s||'').match(/^\s*(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{4}/);if(m){if(+m[1]>12)a++;else if(+m[2]>12)b++}});return a&&!b?'dmy':b&&!a?'mdy':''}
function day(s,k){s=String(s||'');var u=s.match(/^\s*(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);if(u){if(!k)return '';var M=k==='dmy'?u[2]:u[1],Q=k==='dmy'?u[1]:u[2];return u[3]+'-'+('0'+M).slice(-2)+'-'+('0'+Q).slice(-2)}var m=s.match(/(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})/);if(m)return m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2);var d=/[a-z]{3}/i.test(s)?new Date(s):null;return d&&!isNaN(d)?d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2):''}
function zed(a,n,b,m){var p=(a+b)/(n+m),s=Math.sqrt(p*(1-p)*(1/n+1/m));return s?(a/n-b/m)/s:0}
function compare(A,B,c){var o={},skip=0,seen={},off={},dl=c.date>=0?A.rows.map(function(r){return r[c.date]}):[],k=order(dl),amb=dl.some(function(s){return s&&!day(s,k)&&/\d[-\/.]\d/.test(s)});
 // Shopifyは商品ごとに1行で、状態は1行目だけ。同じ注文のどれかの行が取消なら、注文ごと除く
 if(c.status>=0)A.rows.forEach(function(r){if(/cancel|void|fail|pending|draft|キャンセル|未払/i.test(r[c.status]||''))off[nid(r[c.id])]=1});
 A.rows.forEach(function(r){var i=nid(r[c.id]);if(!i)return;if(off[i]){if(!seen[i])skip++;seen[i]=1;return}
  var x=o[i]||(o[i]={day:'',pay:''});if(c.date>=0&&!x.day)x.day=day(r[c.date],k);if(c.pay>=0&&!x.pay)x.pay=r[c.pay]||''});
 var t={},ex=0,dup=0,qi=-1;B.head.forEach(function(h,i){if(i!==c.tid&&qi<0&&/^(e-?commerce purchases|purchases|event count|e ?コマース購入数?|イベント数)$/i.test(h))qi=i});if(qi<0)B.head.forEach(function(h,i){if(i!==c.tid&&/purchase|event count|購入/i.test(h)&&!/revenue|item|purchaser|user|rate|収益|アイテム|商品|購入者|ユーザー|率/i.test(h)&&qi<0)qi=i});
 B.rows.forEach(function(r){var i=nid(r[c.tid]);if(!i||/^(\(not set\)|\(other\)|totals?|grand total|合計)$/.test(i))return;t[i]=(t[i]||0)+(qi>=0?parseFloat(String(r[qi]).replace(/,/g,''))||0:1)});
 Object.keys(t).forEach(function(i){if(!o[i]&&!seen[i])ex++;else if(t[i]>1)dup++});
 var K=Object.keys(o),miss=K.filter(function(i){return !t[i]}),G={},D={};
 K.forEach(function(i){var h=t[i]?1:0,p=o[i].pay,d=o[i].day;if(p){G[p]=G[p]||[0,0];G[p][0]+=h;G[p][1]++}if(d){D[d]=D[d]||[0,0];D[d][0]+=h;D[d][1]++}});
 var hit=K.length-miss.length,pays=Object.keys(G).map(function(p){var a=G[p],n=a[1],m=pn-n;return {name:p,hit:a[0],n:n}}),pn=pays.reduce(function(s,x){return s+x.n},0),ph=pays.reduce(function(s,x){return s+x.hit},0);
 pays.forEach(function(x){var m=pn-x.n;x.bad=x.n>=10&&m>=10&&x.hit/x.n<(ph-x.hit)/m-.2&&zed(x.hit,x.n,ph-x.hit,m)<-3});pays.sort(function(a,b){return a.hit/a.n-b.hit/b.n});
 var ds=Object.keys(D).sort(),best=null,ah=0,an=0,th=0,tn=0;ds.forEach(function(d){th+=D[d][0];tn+=D[d][1]});
 ds.forEach(function(d,i){if(i){var bh=th-ah,bn=tn-an;if(an>=10&&bn>=10&&ah/an-bh/bn>=.2){var z=zed(ah,an,bh,bn);if(z>=3.5&&(!best||z>best.z))best={day:d,z:z,ah:ah,an:an,bh:bh,bn:bn}}}ah+=D[d][0];an+=D[d][1]});
 return {rows:B.rows.length,total:K.length,hit:hit,miss:miss,pays:pays,drop:best,skip:skip,extra:ex,dup:dup,ga:Object.keys(t).length,days:ds,amb:amb}}
function pc(a,n){return n?Math.round(100*a/n)+'%':'n/a'}
function report(r){if(!r.total)return 'No order numbers found. Check the order number column.';
 if(!r.hit)return 'None of the '+r.total+' order numbers match a GA4 transaction ID ('+r.ga+' in GA4).\nThis usually means the two files use different numbers, for example the order name in one and an internal ID in the other. Pick another column and compare again. If the numbers do look the same, GA4 has none of these purchases.';
 var L=['GA4 has '+r.hit+' of '+r.total+' orders ('+pc(r.hit,r.total)+'). '+r.miss.length+' missing.'];if(r.days.length)L.push('Orders from '+r.days[0]+' to '+r.days[r.days.length-1]+'.');
 if([10,25,50,100,250,500].indexOf(r.ga)>=0||[10,25,50,100,250,500].indexOf(r.rows)>=0)L.push('Check this first: the GA4 file has exactly '+([10,25,50,100,250,500].indexOf(r.ga)>=0?r.ga:r.rows)+' rows, so it may have been cut off. Set "Show rows" to 500, or export shorter date ranges.');
 L.push('');if(r.drop)L.push('Started around '+r.drop.day+': '+r.drop.ah+' of '+r.drop.an+' ('+pc(r.drop.ah,r.drop.an)+') before, '+r.drop.bh+' of '+r.drop.bn+' ('+pc(r.drop.bh,r.drop.bn)+') from that day on.');else if(r.days.length>1)L.push('No clear start day found.');if(r.amb)L.push((r.days.length?'Some dates were left out':'Start day not checked')+': dates like 11/05/2026 or 11/05/26 could be day first or month first. Use dates like 2026-11-05.');
 if(r.pays.length>1){L.push('By payment method:');r.pays.forEach(function(p){L.push('- '+p.name+': '+p.hit+' of '+p.n+' in GA4 ('+pc(p.hit,p.n)+')'+(p.bad?'  <- much lower than the others':p.n<10?'  (too few to judge)':''))})}
 if(r.dup)L.push('Counted more than once in GA4: '+r.dup+' orders.');if(r.extra)L.push('In GA4 but not in the order file: '+r.extra+'. Check that the dates match.');if(r.skip)L.push('Left out (cancelled, failed, pending or draft): '+r.skip+'.');
 if(r.miss.length)L.push('','Missing order numbers'+(r.miss.length>30?' (first 30)':'')+': '+r.miss.slice(0,30).join(', '));return L.join('\n')}
function sample(){var a=['Name,Created at,Payment Method,Financial Status'],b=['# ----------------------------------------','# Sample','# ----------------------------------------','Transaction ID,Ecommerce purchases'],x=7;function R(){x=(x*16807)%2147483647;return x/2147483647}
 for(var i=0;i<140;i++){var d=1+Math.floor(i/5),p=['Card','PayPal','Klarna'][Math.floor(R()*3)],n=1001+i;a.push('#'+n+',2026-11-'+('0'+d).slice(-2)+' 10:00:00,'+p+','+(i%47===5?'voided':'paid'));var miss=d>=15&&p==='Klarna'?R()<.95:R()<.08;if(!miss&&i%47!==5)b.push('#'+n+','+(i===20?2:1))}return [a.join('\n'),b.join('\n')]}
export {parse,guess,nid,order,day,compare,report,sample}
