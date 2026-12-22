// The code that fills Wafid's booking form (https://wafid.com/en/book-appointment/).
// One source for both ways of running it on Wafid's page:
//   - the "MediDesk Wafid" Chrome extension: runs by itself when the page opens with #medidesk=... (AUTO = true)
//   - the "MediDesk → Wafid" bookmark: the person clicks it (AUTO = false; also reads the clipboard)
// It is kept as text: the bookmark is built from it, and scripts/build-wafid-extension.mjs packs it.
// It uses Wafid's own jQuery and triggers each change the way a person would, so Wafid's scripts load
// the cities, nationality and visa types. With submit it presses "Save and continue" (Standard Appointment
// needs no email code); payment stays with the person. With a job id (saving in the background through the
// extension) it posts the result to the page, and the extension takes it back to MediDesk.

export const PAYLOAD_TAG = 'MDWAFID:';
export const HASH_TAG = '#medidesk=';

/** JSON -> base64url, for the #medidesk= part of the Wafid link (the part after # never leaves the browser) */
export const toHash = (obj) =>
  btoa(unescape(encodeURIComponent(JSON.stringify(obj))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export const FILL_SOURCE = `async function (AUTO) {
var T='${PAYLOAD_TAG}',H='${HASH_TAG}',d=null;
var w=function(ms){return new Promise(function(r){setTimeout(r,ms);});};
/* Wait until ok() (at most max ms). Checks on every change to the page, so it is quick even in a minimized
   window, where Chrome slows timers down to once a second */
var until=function(ok,max){return new Promise(function(res){var done=false,t,iv,mo;var fin=function(v){if(done)return;done=true;if(mo)mo.disconnect();clearTimeout(t);clearInterval(iv);res(v);};
 try{if(ok())return res(true);}catch(e){}
 var chk=function(){try{if(ok())fin(true);}catch(e){}};
 mo=new MutationObserver(chk);mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true});
 iv=setInterval(chk,50);t=setTimeout(function(){fin(false);},max);});};
/* No request of Wafid's own still running (cities, visa types... load after a choice) */
var idle=function(){return !window.jQuery||!window.jQuery.active;};
var note=function(msg,bad,link){var n=document.getElementById('medidesk-note');if(!n){n=document.createElement('div');n.id='medidesk-note';document.body.appendChild(n);}
n.style.cssText='position:fixed;z-index:2147483647;top:16px;left:50%;transform:translateX(-50%);max-width:92vw;padding:12px 18px;border-radius:12px;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.25);color:#fff;background:'+(bad?'#b42318':'#0e7490');
n.textContent='MediDesk: '+msg;clearTimeout(n._t);
if(link){var a=document.createElement('a');a.href=link;a.textContent=link;a.style.cssText='display:block;margin:6px 0;color:#fff;text-decoration:underline;word-break:break-all';
var c=document.createElement('button');c.type='button';c.textContent='Copy link';c.style.cssText='padding:6px 12px;border:0;border-radius:8px;background:#fff;color:#0e7490;font:700 13px system-ui,sans-serif;cursor:pointer';
c.onclick=function(){navigator.clipboard.writeText(link).then(function(){c.textContent='Copied';},function(){prompt('Copy the link:',link);});};n.appendChild(a);n.appendChild(c);}
else if(bad){n.title='Click to close';n.style.cursor='pointer';n.onclick=function(){n.remove();};}else n._t=setTimeout(function(){n.remove();},12000);};
/* After "Save and continue": Wafid's payment page gives the booking's link; back on the form means it was not saved */
var S='mdWafidSent',sent=null;try{sent=JSON.parse(sessionStorage.getItem(S)||'null');}catch(e){}
/* Saving in the background (from MediDesk, through the extension): tell it how it went */
var rep=function(job,ok,msg,link,center,paid){if(job)try{window.postMessage({mdWafidResult:{job:job,ok:!!ok,msg:msg||'',link:link||'',center:center||'',paid:!!paid}},location.origin);}catch(e){}};
/* The messages Wafid shows (red boxes, field errors), word for word, so MediDesk can show the same */
var clean=function(e){return e.textContent.split(String.fromCharCode(10)).join(' ').split(String.fromCharCode(9)).join(' ').replace(/ +/g,' ').trim();};
var errs=function(){var out=[],add=function(t){if(t&&out.indexOf(t)<0)out.push(t);};
 /* Message boxes Wafid shows (any visible one that is not a success) */
 [].forEach.call(document.querySelectorAll('.ui.message,.messages li,.field-error-message,.alert-danger,.alert-error,.alert-warning'),function(e){
  if(!(e.offsetWidth||e.offsetHeight||e.getClientRects().length)||e.closest('#generic-download-file')||/positive|success/.test(e.className))return;add(clean(e));});
 /* Wafid's own message window (hidden until it has something to say) */
 var mc=document.getElementById('message-content');if(mc&&clean(mc))add(clean(mc));
 /* The form's own errors: Semantic UI keeps .error.message hidden unless the form is marked, so read them anyway */
 [].forEach.call(document.querySelectorAll('.ui.error.message,.errorlist li,.invalid-feedback'),function(e){if(!e.closest('#generic-download-file'))add(clean(e));});
 /* A field Wafid marked in red: its label, and its message if it has one */
 [].forEach.call(document.querySelectorAll('.field.error'),function(f){var lb=f.querySelector('label'),m=f.querySelector('.ui.label,.prompt,.errorlist,.error-message,.help');
  var name=lb?clean(lb).replace(/[*:]+$/,'').trim():'';var msg=m?clean(m):'';if(name||msg)add(name&&msg?name+': '+msg:msg||name+' is not right');});
 /* Wafid writes some errors as plain red text under a field, e.g. a failed reCAPTCHA check */
 [].forEach.call(document.querySelectorAll('form p[style*=red],form span[style*=red],form div[style*=red],form .text-danger'),function(e){var t=clean(e);if(!t||e.closest('#generic-download-file,.modal')||!(e.offsetWidth||e.offsetHeight||e.getClientRects().length))return;
  var f=e.closest('.field'),lb=f&&f.querySelector('label'),name=f&&f.querySelector('.g-recaptcha,[name=captcha]')?'Captcha':lb?clean(lb).replace(/[*:]+$/,'').trim():'';add(name&&name.length<60?name+': '+t:t);});
 [].forEach.call(document.querySelectorAll('[aria-invalid=true]'),function(e){var f=e.closest('.field'),lb=f&&f.querySelector('label');if(lb)add(clean(lb).replace(/[*:]+$/,'').trim()+' is not right');});
 return out.slice(0,6);};
/* The label of a field on Wafid's form */
var lab=function(id){var e=document.getElementById('id_'+id),f=e&&e.closest('.field'),l=f&&f.querySelector('label');return l?clean(l).replace(/[*:]+$/,'').trim():id;};
/* No message on the page: find the reason in what came back (the answer's HTTP status, which page it is,
   and the form compared with what was sent) */
var why=function(sent){var out=[],nav=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0],st=nav&&nav.responseStatus||0;
 if(st>=400)out.push(st===403?'Wafid refused the request (HTTP 403, access denied).':st===429?'Wafid says there were too many requests (HTTP 429).':st>=500?'The Wafid server had an error (HTTP '+st+').':'Wafid answered with HTTP '+st+'.');
 if(!document.getElementById('id_passport')){var h=document.querySelector('h1,h2,.ui.header');out.push('Wafid opened another page: '+(document.title||location.pathname)+(h&&clean(h)?' / '+clean(h):'')+'.');return out;}
 var vals=sent.vals||{},keys=Object.keys(vals),empty=keys.filter(function(k){var e=document.getElementById('id_'+k);return e&&!e.value;});
 if(keys.length&&empty.length===keys.length)out.push('Wafid returned an empty form: it did not keep the details and gave no reason (HTTP '+(st||200)+').');
 else if(empty.length)out.push('Wafid returned the form, but these fields came back empty: '+empty.map(lab).join(', ')+'.');
 else if(!out.length)out.push('Wafid returned the form with the details as sent and no message (HTTP '+(st||200)+').');
 return out;};
/* The medical center Wafid gave the booking, as its pay page (or, once paid, its slip) shows it: a "Medical
   center" label and the text beside it (or "Medical center: name" in one line). Empty if the page has none */
var ctr=function(){var re=/^(assigned |your )?medical cent(er|re)( name)?[ :]*$/i,got='',skip='header,nav,footer,#medidesk-note';
 /* Wafid's slip (a paid booking): <td class=field_name>Medical Center Name<div class=field_value>name</div></td> */
 [].forEach.call(document.querySelectorAll('.field_name'),function(f){if(got)return;var v=f.querySelector('.field_value');if(!v)return;
  var own=[].map.call(f.childNodes,function(c){return c.nodeType===3?c.textContent:'';}).join(' ').replace(/ +/g,' ').trim();if(re.test(own)&&clean(v))got=clean(v);});
 if(got)return got.slice(0,200);
 var els=document.querySelectorAll('th,td,dt,dd,label,span,strong,b,p,div,li,h3,h4,h5,h6');
 for(var i=0;i<els.length&&!got;i++){var e=els[i];if(e.closest(skip))continue;var t=clean(e);if(!t||t.length>40||!re.test(t))continue;
  var n=e.nextElementSibling;while(n&&!clean(n))n=n.nextElementSibling;
  if(n&&clean(n).length<=200){got=clean(n);break;}
  var p=e.parentElement,v=p?clean(p).slice(t.length).replace(/^[ :]+/,''):'';if(v&&v.length<=200)got=v;}
 if(!got)for(var j=0;j<els.length;j++){var f=els[j];if(f.children.length>3||f.closest(skip))continue;var m=/medical cent(?:er|re)[ ]*:[ ]*(.{3,150})/i.exec(clean(f));if(m){got=m[1];break;}}
 return got.replace(/ +/g,' ').trim().slice(0,200);};
var PAYPAGE=new RegExp('/appointment/[^/]+/pay/?$');
/* A paid booking's link opens its slip instead; an unpaid one past its time says the session has expired */
var APPT=new RegExp('/appointment/[^/]+/'),gone=function(){return /payment session has expired/i.test(document.body?document.body.innerText||'':'');};/* only what shows: an open pay page keeps that message hidden for when its time runs out */
var again=null;
if(sent&&location.hash.indexOf(H)!==0){sessionStorage.removeItem(S);
 if(PAYPAGE.test(location.pathname)){await until(function(){return !!ctr();},6000);var cn=ctr();note(sent.name+' is saved on Wafid'+(cn?' ('+cn+')':'')+'. Payment link:',0,location.href);rep(sent.job,1,'',location.href,cn);}
 /* Filled for the person, who pressed Save: Wafid showed the form again (something to fix); wait for the next Save (3 hours at most) */
 else if(sent.manual){if(Date.now()-sent.at<10800000)sessionStorage.setItem(S,JSON.stringify(sent));return;}
 else{await until(function(){return document.readyState==='complete';},5000);await w(600);var er=errs();if(!er.length)er=why(sent);
  /* Wafid refused only its reCAPTCHA check: fill the form again and save once more (twice at most) */
  if(sent.d&&(sent.d.tries||0)<2&&er.length&&er.every(function(t){return new RegExp('captcha','i').test(t);})){again=sent.d;again.tries=(again.tries||0)+1;note('Wafid security check failed, trying again ('+again.tries+')...');}
  else{if(Date.now()-sent.at<180000)note('Wafid did not Link '+sent.name+(er.length?': '+er.join(' · '):'. Fix what the form shows in red, then press Save and continue.'),1);
  rep(sent.job,0,er.length?er.join(' · '):'Wafid did not Link '+sent.name+' and gave no reason on the page. Open “Fill on Wafid” to see the form as Wafid shows it.');}}
 if(!again)return;d=again;}
if(location.hash.indexOf(H)===0){
 try{var b=location.hash.slice(H.length).replace(/-/g,'+').replace(/_/g,'/');d=JSON.parse(decodeURIComponent(escape(atob(b))));}catch(e){}
 history.replaceState(null,'',location.pathname+location.search);
}
/* MediDesk only wants a pay link's medical center: read it and stop. A paid link opens its slip (/slip/), so that says paid */
if(d&&d.read){var lk=d.link||location.href;if(APPT.test(location.pathname)){await until(function(){return document.readyState==='complete'&&(!!ctr()||gone());},10000);var rc=ctr();rep(d.job,!!rc,rc?'':gone()?'The pay link has expired and was not paid: Wafid shows no medical center.':'No medical center on this page.',lk,rc,location.pathname.indexOf('/slip/')>=0);}else rep(d.job,0,'This pay link did not open its Wafid page.',lk);return;}
if(!d&&AUTO)return;
if(d&&d.tries)await w(1500*d.tries);
await until(function(){return window.jQuery&&document.getElementById('id_passport');},10000);
var $=window.jQuery;
if(!$||!document.getElementById('id_passport')){rep(d&&d.job,0,'Wafid did not show its Book Appointment page. Try again.');if(AUTO)note('this is not the Book Appointment page.',1);else alert('MediDesk: open the Wafid "Book Appointment" page first, then click this bookmark.');return;}
if(!d){
 var t='';try{t=await navigator.clipboard.readText();}catch(e){}
 if((t||'').indexOf(T)!==0)t=prompt('MediDesk: paste the candidate details copied from MediDesk (Ctrl+V):')||'';
 if(t.indexOf(T)!==0){alert('MediDesk: no candidate found. Press "Copy for Wafid" in MediDesk first.');return;}
 try{d=JSON.parse(t.slice(T.length));}catch(e){alert('MediDesk: the copied details are broken. Copy again.');return;}
}
var el=function(id){return $('#id_'+id);};
var has=function(id,v){return !v||el(id).find('option[value="'+v+'"]').length>0;};
if(AUTO)await until(idle,1500);
var sel=function(id,v){var e=el(id);if(!e.length||!v)return;if(!e.find('option[value="'+v+'"]').length)return;e.val(v).trigger('change');};
var byText=function(id,x){var e=el(id);if(!e.length||!x)return;var o=e.find('option').filter(function(){return $(this).text().trim().toLowerCase()===String(x).toLowerCase();}).first();if(o.length&&e.val()!==o.val())e.val(o.val()).trigger('change');};
var txt=function(id,v){var e=el(id);if(!e.length||v==null||v==='')return;e.val(v);e[0].dispatchEvent(new Event('input',{bubbles:true}));e.trigger('change');};
var tick=function(id){var e=el(id);if(!e.length||e.prop('checked'))return;try{e[0].click();}catch(x){}if(!e.prop('checked'))e.prop('checked',true).trigger('change');};
var day=function(id,v){var e=el(id),m=String(v||'').match(/^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/);if(!e.length||!m)return;var dt=new Date(+m[3],+m[2]-1,+m[1],12),c=e.closest('.calendar-js');try{if(c.length&&c.calendar)c.calendar('set date',dt);}catch(x){}e.val(dt.getDate()+'/'+(dt.getMonth()+1)+'/'+dt.getFullYear()).trigger('change');};
sel('country',d.country);await until(function(){return idle()&&has('city',d.city);},4000);
sel('city',d.city);await until(idle,2000);
sel('traveled_country',d.traveledCountry);await until(idle,2000);
tick('appointment_type_0');await until(idle,2000);
byText('nationality',d.nationality);
txt('first_name',d.firstName);txt('last_name',d.lastName);
day('dob',d.dob);
sel('gender',d.gender);sel('marital_status',d.marital);
txt('passport',d.passport);txt('confirm_passport',d.passport);
day('passport_issue_date',d.issueDate);txt('passport_issue_place',d.issuePlace);day('passport_expiry_on',d.expiryDate);
txt('email',d.email);txt('phone',d.phone);txt('national_id',d.nationalId);
await until(function(){return idle()&&has('visa_type',d.visaType)&&has('applied_position',d.profession);},4000);
sel('visa_type',d.visaType);sel('applied_position',d.profession);
tick('appointment_type_0');tick('confirm');
var who=[d.firstName,d.lastName].join(' ');
if(d.submit){
 /* Ready when Wafid has nothing loading, the form is valid and its Save button can be pressed */
 var form=function(){return document.getElementById('id_passport').form;};
 var sbtn=function(){var x=form();return x&&x.querySelector('button[type=submit],input[type=submit]');};
 tick('appointment_type_0');tick('confirm');
 await until(function(){var x=form(),b2=sbtn();return idle()&&x&&x.checkValidity()&&b2&&!b2.disabled;},4000);
 await w(150);tick('appointment_type_0');tick('confirm');
 /* Wafid's form carries a reCAPTCHA token, made when the page loaded; it is good for 2 minutes and may not be
    there yet. Ask Wafid's own reCAPTCHA for a new one right before saving, as the page does when it loads. */
 var cap=document.getElementById('id_captcha');
 /* Saved too soon after Wafid's page opened, Google's reCAPTCHA does not pass it (a person takes longer
    than that): wait until the page has been open 15 seconds, and its own reCAPTCHA has started */
 if(cap){await until(function(){return !!cap.value;},15000);var age=performance.now();if(age<15000){note('waiting for the Wafid page to settle...');await w(15000-age);}}
 if(cap&&cap.classList.contains('g-recaptcha')){
  var key=cap.getAttribute('data-sitekey');
  if(window.grecaptcha&&key){try{var tok=await Promise.race([new Promise(function(res,rej){window.grecaptcha.ready(function(){window.grecaptcha.execute(key,{action:'form'}).then(res,rej);});}),w(10000)]);if(tok)cap.value=tok;}catch(x){}}
  if(!cap.value)await until(function(){return !!cap.value;},8000);
  if(!cap.value){note('The Wafid security check (reCAPTCHA) did not load. Try again.',1);rep(d.job,0,'The Wafid security check (reCAPTCHA) did not load. Try again.');return;}
 }
 var f=form(),bad=f?[].slice.call(f.querySelectorAll(':invalid')):[],btn=f&&f.querySelector('button[type=submit],input[type=submit]');
 if(!f||bad.length||!btn||btn.disabled){
  var why=bad.length?'Wafid needs '+bad.map(function(e){return $(e).closest('.field').find('label').first().text().trim()||e.name;}).join(', '):'the Save button is not ready';
  note('filled in, but not saved: '+why+'. Fix it, then press Save and continue.',1);rep(d.job,0,'Not saved: '+why+'.');
  if(bad[0])bad[0].scrollIntoView({block:'center'});return;}
 var vals={};['first_name','last_name','dob','passport','passport_issue_date','passport_expiry_on','passport_issue_place','email','phone','national_id'].forEach(function(k){var e=document.getElementById('id_'+k);if(e&&e.value)vals[k]=e.value;});
 sessionStorage.setItem(S,JSON.stringify({name:who,src:d.src||'',job:d.job||'',at:Date.now(),vals:vals,d:d}));
 note('saving '+who+' on Wafid...');var before=errs();btn.click();
 /* Wafid may answer on this page without loading another (a message box): pass that on too */
 for(var q=0;q<60;q++){await w(500);var now=errs().filter(function(t){return before.indexOf(t)<0;});
  if(now.length){sessionStorage.removeItem(S);note('Wafid did not Link '+who+': '+now.join(' · '),1);rep(d.job,0,now.join(' · '));return;}}
 /* Still here after 30 s: what Wafid showed before saving is the reason */
 if(before.length){sessionStorage.removeItem(S);note('Wafid did not Link '+who+': '+before.join(' · '),1);rep(d.job,0,before.join(' · '));}
 return;
}
/* The person presses Save: remember the job, so the pay page Wafid then opens sends its link to MediDesk */
if(d.job)sessionStorage.setItem(S,JSON.stringify({name:who,src:d.src||'',job:d.job,at:Date.now(),manual:1}));
/* Tell MediDesk whether the form was filled (extension 1.6.3): the coin "Fill on Wafid" took comes back if not */
if(d.job){var pv=(document.getElementById('id_passport')||{}).value||'',fv=(document.getElementById('id_first_name')||{}).value||'',fok=!!pv&&pv===d.passport&&!!fv;try{window.postMessage({mdWafidResult:{job:d.job,ok:fok,filled:fok,msg:fok?'':'The form was not filled'}},location.origin);}catch(e){}}
note(who+' filled in (Standard Appointment). Check every field, then press Save and continue.');
/* Wafid's own scripts may clear these a moment later: tick them again for 8 seconds */
for(var k=0;k<20;k++){await w(400);tick('appointment_type_0');tick('confirm');}
}`;
