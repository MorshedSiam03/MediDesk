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
var rep=function(job,ok,msg,link){if(job)try{window.postMessage({mdWafidResult:{job:job,ok:!!ok,msg:msg||'',link:link||''}},location.origin);}catch(e){}};
/* The messages Wafid shows (red boxes, field errors), word for word, so MediDesk can show the same */
var errs=function(){var out=[];[].forEach.call(document.querySelectorAll('.ui.negative.message,.ui.error.message,.ui.red.message,.ui.warning.message,.errorlist li,.field-error-message,.alert-danger,.alert-error'),function(e){
 if(!(e.offsetWidth||e.offsetHeight||e.getClientRects().length)||e.closest('#generic-download-file'))return;
 var t=e.textContent.split(String.fromCharCode(10)).join(' ').split(String.fromCharCode(9)).join(' ').replace(/ +/g,' ').trim();if(t&&out.indexOf(t)<0)out.push(t);});return out.slice(0,6);};
if(sent&&location.hash.indexOf(H)!==0){sessionStorage.removeItem(S);
 if(new RegExp('/appointment/[^/]+/pay/?$').test(location.pathname)){note(sent.name+' is saved on Wafid. Payment link:',0,location.href);rep(sent.job,1,'',location.href);}
 else{await w(800);var er=errs();
  if(Date.now()-sent.at<180000)note('Wafid did not Link '+sent.name+(er.length?': '+er.join(' · '):'. Fix what the form shows in red, then press Save and continue.'),1);
  rep(sent.job,0,er.length?er.join(' · '):'Wafid did not Link '+sent.name+'.');}
 return;}
if(location.hash.indexOf(H)===0){
 try{var b=location.hash.slice(H.length).replace(/-/g,'+').replace(/_/g,'/');d=JSON.parse(decodeURIComponent(escape(atob(b))));}catch(e){}
 history.replaceState(null,'',location.pathname+location.search);
}
if(!d&&AUTO)return;
for(var i=0;i<40&&!(window.jQuery&&document.getElementById('id_passport'));i++)await w(250);
var $=window.jQuery;
if(!$||!document.getElementById('id_passport')){rep(d&&d.job,0,'Wafid did not show its Book Appointment page. Try again.');if(AUTO)note('this is not the Book Appointment page.',1);else alert('MediDesk: open the Wafid "Book Appointment" page first, then click this bookmark.');return;}
if(!d){
 var t='';try{t=await navigator.clipboard.readText();}catch(e){}
 if((t||'').indexOf(T)!==0)t=prompt('MediDesk: paste the candidate details copied from MediDesk (Ctrl+V):')||'';
 if(t.indexOf(T)!==0){alert('MediDesk: no candidate found. Press "Copy for Wafid" in MediDesk first.');return;}
 try{d=JSON.parse(t.slice(T.length));}catch(e){alert('MediDesk: the copied details are broken. Copy again.');return;}
}
if(AUTO)await w(500);
var el=function(id){return $('#id_'+id);};
var sel=function(id,v){var e=el(id);if(!e.length||!v)return;if(!e.find('option[value="'+v+'"]').length)return;e.val(v).trigger('change');};
var byText=function(id,x){var e=el(id);if(!e.length||!x)return;var o=e.find('option').filter(function(){return $(this).text().trim().toLowerCase()===String(x).toLowerCase();}).first();if(o.length&&e.val()!==o.val())e.val(o.val()).trigger('change');};
var txt=function(id,v){var e=el(id);if(!e.length||v==null||v==='')return;e.val(v);e[0].dispatchEvent(new Event('input',{bubbles:true}));e.trigger('change');};
var tick=function(id){var e=el(id);if(!e.length||e.prop('checked'))return;try{e[0].click();}catch(x){}if(!e.prop('checked'))e.prop('checked',true).trigger('change');};
var day=function(id,v){var e=el(id),m=String(v||'').match(/^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/);if(!e.length||!m)return;var dt=new Date(+m[3],+m[2]-1,+m[1],12),c=e.closest('.calendar-js');try{if(c.length&&c.calendar)c.calendar('set date',dt);}catch(x){}e.val(dt.getDate()+'/'+(dt.getMonth()+1)+'/'+dt.getFullYear()).trigger('change');};
sel('country',d.country);await w(400);
sel('city',d.city);await w(300);
sel('traveled_country',d.traveledCountry);await w(300);
tick('appointment_type_0');await w(300);
byText('nationality',d.nationality);
txt('first_name',d.firstName);txt('last_name',d.lastName);
day('dob',d.dob);
sel('gender',d.gender);sel('marital_status',d.marital);
txt('passport',d.passport);txt('confirm_passport',d.passport);
day('passport_issue_date',d.issueDate);txt('passport_issue_place',d.issuePlace);day('passport_expiry_on',d.expiryDate);
txt('email',d.email);txt('phone',d.phone);txt('national_id',d.nationalId);
await w(400);
sel('visa_type',d.visaType);sel('applied_position',d.profession);
tick('appointment_type_0');tick('confirm');
var who=[d.firstName,d.lastName].join(' ');
if(d.submit){
 await w(1200);tick('appointment_type_0');tick('confirm');
 var f=document.getElementById('id_passport').form,bad=f?[].slice.call(f.querySelectorAll(':invalid')):[],btn=f&&f.querySelector('button[type=submit],input[type=submit]');
 if(!f||bad.length||!btn||btn.disabled){
  var why=bad.length?'Wafid needs '+bad.map(function(e){return $(e).closest('.field').find('label').first().text().trim()||e.name;}).join(', '):'the Save button is not ready';
  note('filled in, but not saved: '+why+'. Fix it, then press Save and continue.',1);rep(d.job,0,'Not saved: '+why+'.');
  if(bad[0])bad[0].scrollIntoView({block:'center'});return;}
 sessionStorage.setItem(S,JSON.stringify({name:who,src:d.src||'',job:d.job||'',at:Date.now()}));
 note('saving '+who+' on Wafid...');var before=errs();btn.click();
 /* Wafid may answer on this page without loading another (a message box): pass that on too */
 for(var q=0;q<60;q++){await w(500);var now=errs().filter(function(t){return before.indexOf(t)<0;});
  if(now.length){sessionStorage.removeItem(S);note('Wafid did not Link '+who+': '+now.join(' · '),1);rep(d.job,0,now.join(' · '));return;}}
 /* Still here after 30 s: what Wafid showed before saving is the reason */
 if(before.length){sessionStorage.removeItem(S);note('Wafid did not Link '+who+': '+before.join(' · '),1);rep(d.job,0,before.join(' · '));}
 return;
}
note(who+' filled in (Standard Appointment). Check every field, then press Save and continue.');
/* Wafid's own scripts may clear these a moment later: tick them again for 8 seconds */
for(var k=0;k<20;k++){await w(400);tick('appointment_type_0');tick('confirm');}
}`;
