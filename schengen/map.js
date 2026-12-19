// The static map and list remain available without this optional country picker.
(() => {
  const map = document.getElementById('map');
  const choice = document.getElementById('choice');
  const result = map.querySelector('.sc-result');
  const link = result.querySelector('a');

  function showCountry() {
    const code = choice.value;
    const shape = map.querySelector('[data-code="' + code + '"]');
    const member = shape.classList.contains('member');
    const name = choice.selectedOptions[0].textContent;
    const subject = code === 'GB' ? 'The United Kingdom' : name;
    document.getElementById('spot').setAttribute('transform', 'translate(' + shape.dataset.point + ')');
    document.getElementById('pin').textContent = name;
    result.querySelector('strong').textContent = subject + (member ? ' is in Schengen.' : ' is outside Schengen.');
    result.querySelector('span').textContent = member
      ? 'Count your arrival and departure days.'
      : 'Whole days there don’t count.';
    link.hidden = code !== 'CY';
  }

  choice.addEventListener('change', showCountry);
  map.querySelector('svg').addEventListener('click', event => {
    const shape = event.target.closest('[data-code]');
    if (!shape) return;
    choice.value = shape.dataset.code;
    showCountry();
  });
  showCountry();
  choice.labels[0].hidden = false;
})();
