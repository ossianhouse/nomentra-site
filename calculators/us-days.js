// Local civil dates only. Keep numerical tests separate from legal conclusions.
const USDays = (({day}) => {
  function todayISO(now = new Date()) {
    const two = n => String(n).padStart(2, '0');
    return now.getFullYear()+'-'+two(now.getMonth()+1)+'-'+two(now.getDate());
  }
  // IRS substantial presence uses the assessment year and two preceding years.
  function years(today) {
    const now = Number(today.slice(0,4));
    return [now, now-1];
  }
  // A draft belongs to both the chosen assessment year and the calendar year
  // in which it was entered. An estimate cannot become a completed year's data.
  function taxPeriod(today, requested, previous) {
    const options=years(today);
    const rollover=previous?.options[0]!==options[0];
    const year=rollover || !options.includes(requested) ? options[0] : requested;
    return {options,year,rollover,clear:rollover || previous.year!==year};
  }
  function tax(year, totals, estimate, today) {
    if (!years(today).includes(year) || day(today)===null || totals.length!==3)
      throw new Error('Check the assessment year and dates.');
    const current = year===Number(today.slice(0,4));
    estimate = current && Boolean(estimate);
    const parts = totals.map((raw,i)=>{
      const y = year-i;
      const jan = day(y+'-01-01');
      const annual = day((y+1)+'-01-01')-jan;
      const max = i===0 && current && !estimate ? day(today)-jan+1 : annual;
      const text = String(raw).trim();
      const value = /^\d+$/.test(text) ? Number(text) : null;
      let error = '';
      if (text && (value===null || value>annual)) error = 'Enter 0 to '+annual+' whole days for '+y+'.';
      else if (value>max) error = 'Only '+max+' calendar '+(max===1?'day has':'days have')+
        ' elapsed including today. Choose a full-year estimate to include future days.';
      const days = error ? null : value;
      return {year:y,days,error,sixths:days===null ? null : days*[6,2,1][i]};
    });
    const sixths = parts.some(p=>p.sixths===null) ? null : parts.reduce((n,p)=>n+p.sixths,0);
    const first = parts[0].days;
    return {estimate,parts,sixths,minimum:first===null ? null : first>=31,
      weighted:sixths===null ? null : sixths>=183*6};
  }
  function fraction(sixths) {
    const whole = Math.floor(sixths/6);
    const tail = ['','⅙','⅓','½','⅔','⅚'][sixths%6];
    return (whole || !tail ? String(whole) : '')+tail;
  }
  function admission(mode, end, departure, today) {
    const valid = s=>day(s)!==null && s>='2000-01-01' && s<='9999-12-31';
    if (mode!=='date' || !valid(end) || !valid(today) || (departure && !valid(departure))) return null;
    return {remaining:day(end)-day(today),offset:departure ? day(departure)-day(end) : null};
  }
  return {years,taxPeriod,tax,fraction,admission,todayISO};
})(typeof module==='undefined' ? DayCounts : require('./day-counts.js'));
if (typeof module!=='undefined') module.exports = USDays;
