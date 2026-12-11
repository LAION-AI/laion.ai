(() => {
  const MASK = 'laion-nonprofit-verification-v1';

  function unmaskPayload(encoded) {
    const binary = atob(encoded);
    const key = new TextEncoder().encode(MASK);
    const decoded = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      decoded[i] = binary.charCodeAt(i) ^ key[i % key.length];
    }
    return JSON.parse(new TextDecoder().decode(decoded));
  }

  function appendRow(dl, label, value) {
    if (!value) return;
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    row.appendChild(dt);
    row.appendChild(dd);
    dl.appendChild(row);
  }

  function renderQr(card, qrImage) {
    if (!qrImage || card.querySelector('.qr')) return;
    const figure = document.createElement('figure');
    figure.className = 'qr';

    const code = document.createElement('div');
    code.className = 'qr-code';
    code.setAttribute('role', 'img');
    code.setAttribute('aria-label', 'Bank transfer QR code for LAION e.V. donations');
    code.style.backgroundImage = `url("${qrImage}")`;

    const caption = document.createElement('figcaption');
    caption.appendChild(
      document.createTextNode('Scan the code in your banking app and enter your donation amount. '),
    );
    const link = document.createElement('a');
    link.href = qrImage;
    link.textContent = 'Open the full-size image';
    caption.appendChild(link);
    caption.appendChild(document.createTextNode('.'));

    figure.appendChild(code);
    figure.appendChild(caption);
    card.appendChild(figure);
  }

  function init() {
    const btn = document.getElementById('reveal-bank-btn');
    const gate = document.querySelector('[data-bank-gate]');
    const target = document.getElementById('bank-reveal-target');
    const errorEl = document.getElementById('bank-reveal-error');
    const card = document.querySelector('[data-transfer-card]');
    const heading = document.getElementById('transfer-heading');

    if (!btn || !gate || !target || !card) return;

    btn.addEventListener('click', async () => {
      btn.setAttribute('disabled', 'true');
      btn.textContent = 'Loading... / Wird geladen...';
      if (errorEl) {
        errorEl.hidden = true;
        errorEl.textContent = '';
      }

      try {
        const res = await fetch('/donations-data.json', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        if (!body || typeof body.d !== 'string') throw new Error('Invalid payload');

        const info = unmaskPayload(body.d);
        const dl = document.createElement('dl');
        dl.className = 'bank';
        appendRow(dl, 'Recipient / Empfänger', info.name);
        appendRow(dl, 'IBAN', info.iban);
        appendRow(dl, 'BIC', info.bic);
        appendRow(dl, 'Bank', info.bank);

        target.replaceChildren(dl);
        target.hidden = false;
        gate.hidden = true;
        renderQr(card, info.qrImage);
        card.classList.add('is-revealed');
        btn.setAttribute('aria-expanded', 'true');
        if (heading) heading.focus();
      } catch {
        btn.removeAttribute('disabled');
        btn.textContent = 'Show bank details / Bankverbindung anzeigen';
        if (errorEl) {
          errorEl.textContent =
            'Could not load bank details. Please reload or contact contact@laion.ai. / Bankverbindung konnte nicht geladen werden.';
          errorEl.hidden = false;
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
