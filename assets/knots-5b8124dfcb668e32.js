const figure = document.querySelector('[data-knots]');
if (figure) {
  const images = [...figure.querySelectorAll('img')];
  const label = figure.querySelector('[role=status]');
  let current = 0;
  for (const button of figure.querySelectorAll('button')) {
    button.hidden = false;
    button.addEventListener('click', () => {
      images[current].hidden = true;
      current = (current + Number(button.value) + images.length) % images.length;
      images[current].hidden = false;
      label.textContent = images[current].alt;
    });
  }
}
