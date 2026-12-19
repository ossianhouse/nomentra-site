(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const put = (id,text) => { if ($(id).textContent!==text) $(id).textContent = text; };
  const dayWord = n => n===1 ? 'day' : 'days';
  const display = iso => new Date(iso+'T00:00:00Z').toLocaleDateString('en-US',
    {month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const {tax,taxPeriod,admission,todayISO,fraction} = USDays;

  function taxTool() {
    const fields = [0,1,2].map(i=>$('days-'+i));
    const year = $('year'), basis = $('basis');
    let period;
    function clear() {
      fields.forEach(field=>field.value='');
      basis.value='actual';
    }
    function check(name,label,value,target,met) {
      put(name+'-name',label);
      put(name+'-value', (value===null?'—':fraction(value))+' / '+target+
        (met===null?'':met?' · Met':' · Below'));
      $(name+'-bar').style.width=Math.min(100,100*(value||0)/(6*target))+'%';
    }
    function render() {
      const today = todayISO();
      period = taxPeriod(today,Number(year.value),period);
      if (period.rollover) {
        year.replaceChildren(...period.options.map(y=>new Option(String(y),String(y))));
        year.disabled=false;
        $('tax-body').hidden=false;
      }
      if (period.clear) clear();
      const y = period.year;
      const current = y===period.options[0];
      $('basis-label').hidden=!current;
      if (!current) basis.value='actual';
      const result = tax(y,fields.map(field=>field.value),basis.value==='estimate',today);
      result.parts.forEach(({year,days,sixths,error},i)=>{
        put('year-'+i,String(year));
        put('part-'+i,days===null?'—':fraction(sixths));
        put('err-'+i,error);
        $('err-'+i).hidden=!error;
        fields[i].setAttribute('aria-invalid',String(Boolean(error)));
        fields[i].setAttribute('aria-label',year+' countable US days');
      });
      const {minimum,weighted,sixths,estimate} = result;
      const first=result.parts[0].days;
      put('tax-label',estimate ? y+' · Full-year estimate' : current ? 'Through '+display(today) : y+' · Full year');
      check('minimum',y+' days',first===null?null:6*first,31,minimum);
      check('weighted','Weighted days',sixths,183,weighted);
      if (sixths===null) {
        const invalid=result.parts.some(p=>p.error);
        put('total',invalid?'Check your entries':'Your weighted total');
        put('outcome',invalid?'Correct the highlighted year to see the result.':'Enter all three years to see your total.');
        return;
      }
      put('total',fraction(sixths)+' weighted '+dayWord(sixths/6));
      const summary = minimum && weighted ? 'Both numerical thresholds are met.'
        : !minimum && !weighted ? 'Both totals are below their thresholds.'
        : minimum ? 'The 31-day minimum is met. The weighted total is below 183.'
        : 'The weighted total reaches 183 or more. The year itself has fewer than 31 days.';
      put('outcome',(estimate?'Using your estimate, ':'')+(estimate?summary[0].toLowerCase()+summary.slice(1):summary));
    }
    fields.forEach(field=>field.addEventListener('input',render));
    year.onchange=render;
    basis.onchange=render;
    $('sample').onclick=()=>{
      const today=todayISO();
      const selected=period.year;
      if (fields.some(field=>field.value) && !confirm('Replace the three totals with the example?')) return;
      fields.forEach(field=>field.value='120');
      basis.value=selected===Number(today.slice(0,4)) && DayCounts.day(today)-DayCounts.day(selected+'-01-01')+1<120
        ? 'estimate':'actual';
      render();
    };
    $('reset').onclick=()=>{clear();render();fields[0].focus();};
    return render;
  }

  function historyTool() {
    const mode=$('mode'),end=$('end'),flight=$('flight');
    function render() {
      const today=todayISO();
      const fixed=mode.value==='date';
      $('date-fields').hidden=!fixed;
      if (!fixed) {
        end.value=flight.value='';
        put('today','No fixed date');
        put('balance',mode.value==='ds'?'Duration of status':'Check your record first');
        put('comparison',mode.value==='ds'?'D/S does not give a calendar deadline. See the guidance below.':
          'Look up your most recent I-94 and check for any later official changes.');
        return;
      }
      put('today','Today · '+display(today));
      if (end.validity.rangeUnderflow || flight.validity.rangeUnderflow) {
        put('balance','Check the year');
        put('comparison','Enter the full year. This tool accepts dates from January 1, 2000.');
        return;
      }
      const result=end.validity.valid && flight.validity.valid && admission('date',end.value,flight.value,today);
      if(!result) {
        put('balance',end.validity.valid && !end.value ? 'Enter your Admit Until Date' : 'Check the dates');
        put('comparison','Use the fixed date on your current record.');
        return;
      }
      const {remaining,offset}=result;
      const n=Math.abs(remaining);
      put('balance',remaining===0 ? 'The recorded date is today' :
        n+' '+dayWord(n)+(remaining>0?' remaining':' past the recorded date'));
      const diff=Math.abs(offset);
      const line=offset===null ? 'Add a departure date to compare your trip.' :
        offset===0?'Your departure is on the date on your record.' :
        'Your departure is '+diff+' '+dayWord(diff)+(offset<0?' before':' after')+' the date on your record.';
      put('comparison','Admit Until Date · '+display(end.value)+'. '+line);
    }
    mode.onchange=render;
    for(const control of [end,flight]) {
      control.oninput=control.onchange=render;
    }
    $('reset').onclick=()=>{
      end.value=flight.value='';
      mode.value='date';
      render();
      end.focus();
    };
    $('history-body').hidden=false;
    return render;
  }

  const refresh=$('tax') ? taxTool() : historyTool();
  let timer;
  function update() {
    clearTimeout(timer);
    refresh();
    const now=new Date();
    const next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    timer=setTimeout(update,next-now+100);
  }
  window.addEventListener('pageshow',update);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) update();});
  update();
})();
