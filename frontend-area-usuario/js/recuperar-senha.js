document.addEventListener('DOMContentLoaded', () => {
  const emailInput = document.getElementById('recover-email');
  const cpfInput = document.getElementById('recover-cpf');
  const recoverBtn = document.getElementById('recover-submit-btn');
  const recoverForm = document.getElementById('recover-form');
  const errorDiv = document.getElementById('recover-error');
  const resultCard = document.getElementById('recover-result-card');
  const passwordText = document.getElementById('generated-password-text');
  const copyBtn = document.getElementById('copy-password-btn');
  const recoverAnotherBtn = document.getElementById('recover-another-btn');
  const subtitle = document.getElementById('recover-subtitle');

  const btnDefaultHtml = recoverBtn.innerHTML;
  const copyDefaultHtml = copyBtn.innerHTML;
  let lastGeneratedPassword = '';

  const formatarCPF = (valor) => {
    const digitos = (valor || '').replace(/\D/g, '').slice(0, 11);
    if (digitos.length <= 3) return digitos;
    if (digitos.length <= 6) return `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
    if (digitos.length <= 9) return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9, 11)}`;
  };

  const showError = (msg) => {
    errorDiv.textContent = msg;
    errorDiv.style.display = 'block';
  };

  const clearError = () => {
    errorDiv.style.display = 'none';
    errorDiv.textContent = '';
  };

  cpfInput.addEventListener('input', () => {
    cpfInput.value = formatarCPF(cpfInput.value);
    clearError();
  });

  emailInput.addEventListener('input', () => {
    clearError();
  });

  recoverForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const email = emailInput.value.trim();
    const cpfDigitos = cpfInput.value.replace(/\D/g, '');

    if (!email || !email.includes('@')) {
      showError('Informe um endereço de e-mail válido.');
      emailInput.focus();
      return;
    }

    if (cpfDigitos.length !== 11) {
      showError('Informe um CPF válido com 11 dígitos.');
      cpfInput.focus();
      return;
    }

    recoverBtn.disabled = true;
    recoverBtn.innerHTML = '<span class="spinner"></span><span>Validando dados...</span>';

    try {
      const res = await API.request('/auth/recuperar-senha', {
        method: 'POST',
        body: JSON.stringify({
          email,
          cpf: cpfDigitos
        })
      });

      if (!res || !res.nova_senha) {
        throw new Error('Não foi possível gerar uma nova senha. Tente novamente.');
      }

      lastGeneratedPassword = res.nova_senha;
      passwordText.textContent = lastGeneratedPassword;
      recoverForm.style.display = 'none';
      resultCard.style.display = 'block';
      if (subtitle) {
        subtitle.textContent = 'Seus dados foram confirmados com sucesso';
      }
    } catch (err) {
      showError(err.message || 'Não foi possível validar seus dados. Tente novamente.');
    } finally {
      recoverBtn.disabled = false;
      recoverBtn.innerHTML = btnDefaultHtml;
    }
  });

  copyBtn.addEventListener('click', async () => {
    if (!lastGeneratedPassword) return;

    const marcarCopiada = () => {
      copyBtn.classList.add('copied');
      copyBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
        <span>Copiada</span>
      `;
      setTimeout(() => {
        copyBtn.classList.remove('copied');
        copyBtn.innerHTML = copyDefaultHtml;
      }, 2200);
    };

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(lastGeneratedPassword);
      } else {
        const tempInput = document.createElement('input');
        tempInput.value = lastGeneratedPassword;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      marcarCopiada();
    } catch (_) {
      const range = document.createRange();
      range.selectNodeContents(passwordText);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  });

  recoverAnotherBtn.addEventListener('click', () => {
    lastGeneratedPassword = '';
    passwordText.textContent = '';
    resultCard.style.display = 'none';
    recoverForm.style.display = 'block';
    emailInput.value = '';
    cpfInput.value = '';
    clearError();
    if (subtitle) {
      subtitle.textContent = 'Informe seu e-mail e CPF cadastrados para gerar uma nova senha na hora';
    }
    emailInput.focus();
  });
});
