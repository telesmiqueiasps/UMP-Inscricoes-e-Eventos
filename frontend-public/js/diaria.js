let eventoAtual = null;
let diasConfig = [];
let combosConfig = [];
let comboSelecionado = null;
let diasSelecionados = [];
let diasJaInscritos = [];
let possuiInscricaoIntegral = false;
let dadosExtrasSalvos = {};
let valorTotalCalculado = 0;

function isVideoUrl(url) {
  if (!url) return false;
  const cleanUrl = url.split('?')[0].toLowerCase();
  return cleanUrl.endsWith('.mp4') || cleanUrl.endsWith('.webm') || cleanUrl.endsWith('.mov') || cleanUrl.endsWith('.avi');
}

function formatarDataIso(isoStr) {
  if (!isoStr) return '';
  const dateOnly = isoStr.split('T')[0];
  const parts = dateOnly.split('-');
  if (parts.length === 3) {
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    const diasSemana = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const diaFmt = String(parts[2]).padStart(2, '0');
    const mesFmt = String(parts[1]).padStart(2, '0');
    const anoFmt = parts[0];
    return `${diaFmt}/${mesFmt}/${anoFmt} (${diasSemana[d.getDay()]})`;
  }
  return isoStr;
}

document.addEventListener('DOMContentLoaded', async () => {
  const urlParams = new URLSearchParams(window.location.search);
  const eventoId = urlParams.get('evento_id');

  const step1 = document.getElementById('step-1');
  const step2 = document.getElementById('step-2');
  const step3 = document.getElementById('step-3');
  const step4 = document.getElementById('step-4');

  const loggedUserBanner = document.getElementById('logged-user-banner');
  const loggedUserMsg = document.getElementById('logged-user-msg');
  const eventSummary = document.getElementById('event-summary');

  // Formulários da Etapa 1
  const formEmailCheck = document.getElementById('form-email-check');
  const formAuthLogin = document.getElementById('form-auth-login');
  const formAuthRegister = document.getElementById('form-auth-register');

  // Formulário da Etapa 2
  const formDiariaDados = document.getElementById('form-diaria-dados');

  if (!eventoId) {
    showToast('Nenhum evento selecionado.', 'error');
    setTimeout(() => window.location.href = 'index.html', 2000);
    return;
  }

  let emailDigitado = '';

  // Validação imediata do estado de autenticação para evitar flash de tela
  atualizarEstadoUsuario();

  // 1. Carregar Configuração de Diárias do Evento
  try {
    const res = await API.request(`/diarias/evento/${eventoId}/config`);
    eventoAtual = res;

    if (!eventoAtual.diarias_habilitadas) {
      eventSummary.innerHTML = `
        <div style="text-align: center; padding: 2rem;">
          <h2 style="font-size: 1.5rem; font-weight: 700; color: #EF4444;">Diárias Indisponíveis</h2>
          <p style="color: var(--text-muted); margin-top: 0.5rem;">As diárias avulsas não estão habilitadas para o evento <strong>${eventoAtual.titulo}</strong>.</p>
          <a href="evento.html?id=${eventoId}" class="btn btn-outline" style="margin-top: 1.5rem; display: inline-block;">Ver Detalhes do Evento</a>
        </div>
      `;
      return;
    }

    // Configuração dos dias e combos
    const configRaw = eventoAtual.config_diarias || {};
    const config = typeof configRaw === 'string' ? JSON.parse(configRaw) : configRaw;
    diasConfig = Array.isArray(config.dias) ? config.dias : [];
    combosConfig = Array.isArray(config.combos) ? config.combos.filter(c => c.ativo !== false && Array.isArray(c.dias) && c.dias.length > 0) : [];

    if (diasConfig.length === 0) {
      eventSummary.innerHTML = `
        <div style="text-align: center; padding: 2rem;">
          <h2 style="font-size: 1.5rem; font-weight: 700; color: #EF4444;">Nenhuma data configurada</h2>
          <p style="color: var(--text-muted); margin-top: 0.5rem;">A organização do evento ainda não liberou os dias para venda de diárias.</p>
          <a href="evento.html?id=${eventoId}" class="btn btn-outline" style="margin-top: 1.5rem; display: inline-block;">Voltar para o Evento</a>
        </div>
      `;
      return;
    }

    // Verificar se as vagas do evento estão totalmente esgotadas
    const isSoldOutGeral = eventoAtual.tipo_vagas !== 'GENERO' && eventoAtual.max_participantes && eventoAtual.vagas_restantes !== null && eventoAtual.vagas_restantes <= 0;
    const isSoldOutGenero = eventoAtual.tipo_vagas === 'GENERO' && (
      (eventoAtual.vagas_restantes_masculinas !== null && eventoAtual.vagas_restantes_masculinas <= 0) &&
      (eventoAtual.vagas_restantes_femininas !== null && eventoAtual.vagas_restantes_femininas <= 0)
    );
    if (isSoldOutGeral || isSoldOutGenero) {
      if (step1) step1.style.display = 'none';
      if (step2) step2.style.display = 'none';
      if (step3) step3.style.display = 'none';
      if (step4) step4.style.display = 'none';
      eventSummary.innerHTML = `
        <div style="text-align: center; padding: 2.5rem 1.5rem;">
          <div style="display: flex; justify-content: center; margin-bottom: 1rem;">
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
          </div>
          <h2 style="font-size: 1.5rem; font-weight: 700; color: #EF4444;">Vagas Esgotadas!</h2>
          <p style="color: var(--text-muted); margin-top: 0.5rem;">Infelizmente todas as vagas para este evento já foram preenchidas.</p>
          <a href="evento.html?id=${eventoId}" class="btn btn-outline" style="margin-top: 1.5rem; display: inline-block;">Voltar para o Evento</a>
        </div>
      `;
      return;
    }

    // Renderizar resumo do evento
    const fotosList = eventoAtual.fotos ? eventoAtual.fotos.split(',').filter(f => f.trim() !== '') : [];
    const bannerUrl = fotosList.find(url => !isVideoUrl(url)) || fotosList[0];
    let imageHTML = '';
    if (bannerUrl) {
      if (isVideoUrl(bannerUrl)) {
        imageHTML = `<video src="${bannerUrl}" autoplay muted loop style="width: calc(100% + 3rem); height: 200px; object-fit: cover; border-radius: var(--radius-md) var(--radius-md) 0 0; margin: -1.5rem -1.5rem 1.5rem -1.5rem; display: block;"></video>`;
      } else {
        imageHTML = `<img src="${bannerUrl}" alt="${eventoAtual.titulo}" style="width: calc(100% + 3rem); height: 200px; object-fit: cover; border-radius: var(--radius-md) var(--radius-md) 0 0; margin: -1.5rem -1.5rem 1.5rem -1.5rem; display: block;" />`;
      }
    }

    eventSummary.innerHTML = `
      ${imageHTML}
      <div style="padding: 0 0.5rem;">
        <div style="margin-bottom: 0.5rem;">
          <span class="diaria-badge">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
            Inscrição por Diária
          </span>
        </div>
        <h2 style="font-size: 1.5rem; font-weight: 800; color: #1E293B; margin-bottom: 0.4rem;">${eventoAtual.titulo}</h2>
        <p style="color: var(--text-muted); font-size: 0.9rem; line-height: 1.4; margin-bottom: 0.5rem;">${eventoAtual.descricao || ''}</p>
        <div style="font-size: 0.85rem; color: #64748B; display: inline-flex; align-items: center; gap: 0.35rem;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
          <span>Local: <strong>${eventoAtual.local || 'A definir'}</strong></span>
        </div>
      </div>
    `;

    // Renderizar observações/orientações se configurado pelo admin
    const observacaoContainer = document.getElementById('diaria-observacao-container');
    const observacaoTexto = document.getElementById('diaria-observacao-texto');
    const observacao = config.observacao !== undefined ? config.observacao : (config.descricao || '');
    if (observacaoContainer && observacaoTexto) {
      if (observacao && observacao.trim()) {
        observacaoTexto.textContent = observacao.trim();
        observacaoContainer.style.display = 'block';
      } else {
        observacaoContainer.style.display = 'none';
      }
    }

    // Renderizar Combos Promocionais e Checklist de Dias
    renderCombosSection();
    renderChecklistDias();

  } catch (err) {
    eventSummary.innerHTML = `<p style="color:red; padding: 1rem;">Erro ao carregar detalhes das diárias do evento.</p>`;
    return;
  }

  // 2. Atualizar UI de autenticação
  atualizarEstadoUsuario();

  // --- FLUXO ETAPA 1 (Identificação) ---
  if (formEmailCheck) {
    formEmailCheck.addEventListener('submit', async (e) => {
      e.preventDefault();
      emailDigitado = document.getElementById('email-verify').value.trim();
      if (!emailDigitado) return;

      try {
        const res = await API.request(`/auth/check-email?email=${encodeURIComponent(emailDigitado)}`);
        
        formEmailCheck.style.display = 'none';
        if (res.exists) {
          formAuthLogin.style.display = 'block';
          formAuthRegister.style.display = 'none';
          document.getElementById('senha-login').focus();
        } else {
          formAuthLogin.style.display = 'none';
          formAuthRegister.style.display = 'block';
          document.getElementById('nome-reg').focus();
        }
      } catch (err) {
        showToast('Erro ao validar e-mail.', 'error');
      }
    });
  }

  if (formAuthLogin) {
    formAuthLogin.addEventListener('submit', async (e) => {
      e.preventDefault();
      const senha = document.getElementById('senha-login').value;

      try {
        const res = await API.request('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: emailDigitado, senha: senha })
        });

        API.setToken(res.access_token);
        API.setUser(res.user);

        showToast('Login efetuado com sucesso!', 'success');
        atualizarEstadoUsuario();
      } catch (err) {
        showToast('Senha incorreta ou erro ao entrar.', 'error');
      }
    });
  }

  if (formAuthRegister) {
    formAuthRegister.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nome = document.getElementById('nome-reg').value;
      const cpf = document.getElementById('cpf-reg').value;
      const telefone = document.getElementById('telefone-reg').value;
      const senha = document.getElementById('senha-reg').value;

      try {
        await API.request('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            nome,
            email: emailDigitado,
            cpf,
            telefone,
            senha
          })
        });

        const loginRes = await API.request('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: emailDigitado, senha })
        });

        API.setToken(loginRes.access_token);
        API.setUser(loginRes.user);

        showToast('Conta criada com sucesso!', 'success');
        atualizarEstadoUsuario();
      } catch (err) {
        showToast(err.message || 'Erro ao realizar cadastro.', 'error');
      }
    });
  }

  // --- SUBMETER DADOS DA ETAPA 2 ---
  if (formDiariaDados) {
    formDiariaDados.addEventListener('submit', (e) => {
      e.preventDefault();

      if (possuiInscricaoIntegral) {
        showToast('Você já possui uma inscrição integral confirmada para este evento.', 'warning');
        return;
      }

      // Filtrar apenas dias que o usuário não tem contratados
      diasSelecionados = diasSelecionados.filter(d => !diasJaInscritos.includes(d));

      if (diasSelecionados.length === 0) {
        showToast('Selecione pelo menos uma data nova para continuar.', 'error');
        return;
      }

      const hiddenIgreja = document.getElementById('dyn-hidden-igreja');
      const searchIgreja = document.getElementById('dyn-igreja-search');
      const outraIgrejaInput = document.getElementById('dyn-outra-igreja-input');
      if (hiddenIgreja && (!hiddenIgreja.value || (searchIgreja && searchIgreja.value.trim().toLowerCase() !== hiddenIgreja.value.trim().toLowerCase()))) {
        showToast('Por favor, selecione uma igreja cadastrada na lista ou a opção "Outra".', 'error');
        if (searchIgreja) {
          searchIgreja.focus();
          searchIgreja.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }

      if (hiddenIgreja && hiddenIgreja.value.trim().toLowerCase() === 'outra') {
        const nomeOutraIgreja = outraIgrejaInput ? outraIgrejaInput.value.trim() : '';
        if (!nomeOutraIgreja) {
          showToast('Por favor, digite o nome da sua igreja.', 'error');
          if (outraIgrejaInput) {
            outraIgrejaInput.focus();
            outraIgrejaInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          return;
        }
      }

      // Coletar campos dinâmicos
      dadosExtrasSalvos = {};
      document.querySelectorAll('.dyn-input').forEach(input => {
        const name = input.name.replace('dyn_', '');
        dadosExtrasSalvos[name] = input.value;
      });
      if (hiddenIgreja && hiddenIgreja.value.trim().toLowerCase() === 'outra' && outraIgrejaInput) {
        dadosExtrasSalvos.igreja = 'Outra';
        dadosExtrasSalvos.outra_igreja = outraIgrejaInput.value.trim();
      } else {
        delete dadosExtrasSalvos.outra_igreja;
      }

      // Atualizar tela da Etapa 3 (Resumo de Checkout)
      renderResumoCheckout();

      step2.style.display = 'none';
      step3.style.display = 'block';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // --- NAVEGAÇÃO DO WIZARD ---
  window.deslogarWizard = function() {
    API.removeToken();
    atualizarEstadoUsuario();
  };

  window.voltarParaIdentificacao = function() {
    window.deslogarWizard();
  };

  window.voltarParaEmail = function() {
    formEmailCheck.style.display = 'block';
    formAuthLogin.style.display = 'none';
    formAuthRegister.style.display = 'none';
  };

  window.voltarParaDados = function() {
    step3.style.display = 'none';
    step2.style.display = 'block';
  };

  async function atualizarEstadoUsuario() {
    const user = API.getUser();
    const token = API.getToken();

    // Atualizar menu caso o participante já esteja logado
    const navUser = document.getElementById('nav-user-area');
    if (navUser) {
      if (user && token) {
        const firstName = user.nome ? user.nome.split(' ')[0] : 'Minha Área';
        const userIconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
        navUser.innerHTML = `${userIconSvg}<span>Olá, ${firstName}</span>`;
        navUser.href = '/usuario/dashboard.html';
      } else {
        navUser.innerHTML = 'Área do Participante';
        navUser.href = '/usuario/login.html';
      }
    }

    if (user && token) {
      if (loggedUserBanner) {
        loggedUserBanner.style.display = 'flex';
        const userIconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
        loggedUserMsg.innerHTML = `${userIconSvg}Participante ativo: <strong>${user.nome}</strong> (${user.email})`;
      }
      step1.style.display = 'none';
      step2.style.display = 'block';
      step3.style.display = 'none';
      step4.style.display = 'none';
      
      renderDynamicFormFields();

      // Checar status de diárias já adquiridas e inscrição integral
      try {
        const statusRes = await API.request(`/diarias/evento/${eventoId}/meu-status`);
        if (statusRes) {
          diasJaInscritos = Array.isArray(statusRes.dias_inscritos) ? statusRes.dias_inscritos : [];
          possuiInscricaoIntegral = Boolean(statusRes.possui_inscricao_integral);
        }
      } catch (e) {
        diasJaInscritos = [];
        possuiInscricaoIntegral = false;
      }

      if (possuiInscricaoIntegral) {
        exibirAvisoInscricaoIntegral();
        return;
      } else {
        const integralBanner = document.getElementById('inscricao-integral-banner');
        if (integralBanner) integralBanner.remove();
      }

      if (diasJaInscritos.length > 0) {
        exibirAvisoDiasJaInscritos(diasJaInscritos);
      } else {
        const adquiridosBanner = document.getElementById('dias-adquiridos-banner');
        if (adquiridosBanner) adquiridosBanner.remove();
      }

      // Re-renderizar combos e checklist considerando dias já adquiridos
      renderCombosSection();
      renderChecklistDias();

      // Checar se possui triagem de diária pendente
      try {
        const triagem = await API.request(`/diarias/triagem/pendente?evento_id=${eventoId}`);
        if (triagem) {
          exibirAvisoTriagem(triagem);
        }
      } catch (e) {}
    } else {
      if (loggedUserBanner) {
        loggedUserBanner.style.display = 'none';
      }
      step1.style.display = 'block';
      step2.style.display = 'none';
      step3.style.display = 'none';
      step4.style.display = 'none';

      if (formEmailCheck) formEmailCheck.style.display = 'block';
      if (formAuthLogin) formAuthLogin.style.display = 'none';
      if (formAuthRegister) formAuthRegister.style.display = 'none';
    }
  }

  function exibirAvisoTriagem(triagem) {
    let banner = document.getElementById('triagem-diaria-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'triagem-diaria-banner';
      banner.style.cssText = 'background: #FAF5FF; border: 1.5px solid #C084FC; border-radius: var(--radius-md); padding: 1.25rem; margin-bottom: 1.5rem; text-align: left;';
      const step2Card = document.getElementById('step-2');
      if (step2Card) {
        step2Card.insertBefore(banner, step2Card.firstChild);
      }
    }

    const diasTexto = Array.isArray(triagem.dias_selecionados) ? triagem.dias_selecionados.map(formatarDataIso).join(', ') : triagem.dias_selecionados;
    const totalFmt = parseFloat(triagem.valor_total || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    banner.innerHTML = `
      <div style="color: #6B21A8; font-weight: 700; font-size: 1.05rem; margin-bottom: 0.25rem; display: flex; align-items: center; gap: 0.45rem;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7E22CE" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        <span>Solicitação de diária pendente de pagamento</span>
      </div>
      <p style="color: #581C87; font-size: 0.88rem; margin-bottom: 0.5rem; line-height: 1.4;">
        Você já iniciou a compra de diária para: <strong>${diasTexto}</strong> no valor de <strong>${totalFmt}</strong>.
      </p>
      <div style="display: flex; gap: 0.5rem; margin-top: 0.75rem;">
        <button type="button" class="btn btn-primary" style="background: #7E22CE; border-color: #7E22CE; font-size: 0.85rem; padding: 0.45rem 0.85rem;" onclick="retomarTriagemDiaria('${triagem.checkout_url}')">
          Ir para o Pagamento (InfinitePay) &rarr;
        </button>
        <button type="button" class="btn btn-outline" style="font-size: 0.85rem; padding: 0.45rem 0.85rem;" onclick="ignorarTriagemDiaria()">
          Alterar Dias / Recomeçar
        </button>
      </div>
    `;

    window.retomarTriagemDiaria = function(checkoutUrl) {
      if (checkoutUrl) {
        window.open(checkoutUrl, '_blank');
      }
      step2.style.display = 'none';
      step3.style.display = 'none';
      step4.style.display = 'block';
      renderResultadoPagamento(checkoutUrl, triagem.valor_total, triagem.dias_selecionados);
    };

    window.ignorarTriagemDiaria = function() {
      if (banner) banner.style.display = 'none';
    };
  }

  function exibirAvisoInscricaoIntegral() {
    let banner = document.getElementById('inscricao-integral-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'inscricao-integral-banner';
      banner.style.cssText = 'background: #ECFDF5; border: 1.5px solid #10B981; border-radius: var(--radius-md); padding: 1.25rem; margin-bottom: 1.5rem; text-align: left;';
      const step2Card = document.getElementById('step-2');
      if (step2Card) step2Card.insertBefore(banner, step2Card.firstChild);
    }
    banner.innerHTML = `
      <div style="color: #065F46; font-weight: 800; font-size: 1.05rem; margin-bottom: 0.35rem; display: flex; align-items: center; gap: 0.45rem;">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        <span>Inscrição Integral Já Confirmada</span>
      </div>
      <p style="color: #047857; font-size: 0.9rem; line-height: 1.5; margin-bottom: 0.85rem;">
        Você já possui uma inscrição completa confirmada para o evento <strong>${eventoAtual?.titulo || ''}</strong>. Não é necessário adquirir diárias avulsas.
      </p>
      <a href="/usuario/dashboard.html" class="btn btn-primary" style="background: #059669; border-color: #059669; font-size: 0.85rem; padding: 0.5rem 1rem; display: inline-flex; align-items: center; gap: 0.4rem; text-decoration: none;">
        <span>Ir para Minha Área de Participante &rarr;</span>
      </a>
    `;

    // Ocultar formulário de diária já que a pessoa já tem inscrição completa
    const formDiaria = document.getElementById('form-diaria-dados');
    if (formDiaria) {
      const inputs = formDiaria.querySelectorAll('input, button, select');
      inputs.forEach(el => el.disabled = true);
    }
  }

  function exibirAvisoDiasJaInscritos(dias) {
    let banner = document.getElementById('dias-adquiridos-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'dias-adquiridos-banner';
      banner.style.cssText = 'background: #EFF6FF; border: 1.5px solid #60A5FA; border-radius: var(--radius-md); padding: 1rem 1.25rem; margin-bottom: 1.5rem; text-align: left;';
      const step2Card = document.getElementById('step-2');
      if (step2Card) step2Card.insertBefore(banner, step2Card.firstChild);
    }
    const diasFmt = dias.map(formatarDataIso).join(', ');
    banner.innerHTML = `
      <div style="color: #1E40AF; font-weight: 700; font-size: 0.95rem; margin-bottom: 0.25rem; display: flex; align-items: center; gap: 0.45rem;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>
        <span>Diárias Já Adquiridas</span>
      </div>
      <p style="color: #1E3A8A; font-size: 0.85rem; margin: 0; line-height: 1.45;">
        Você já possui diária confirmada para: <strong>${diasFmt}</strong>. Não é permitido se inscrever em mais de uma diária no mesmo dia. As datas já contratadas estão marcadas como <em>Já Inscrito</em> e bloqueadas para nova seleção.
      </p>
    `;
  }
});

// Renderizar Seção de Combos Promocionais de Diárias
function renderCombosSection() {
  const section = document.getElementById('combos-diaria-section');
  const container = document.getElementById('combos-cards-container');
  if (!section || !container) return;

  if (!combosConfig || combosConfig.length === 0) {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'block';

  container.innerHTML = combosConfig.map(combo => {
    const isSelected = comboSelecionado && comboSelecionado.id === combo.id;
    const valorFmt = parseFloat(combo.valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    // Checar se o usuário já possui algum dia deste combo (Regra: não pode se inscrever no mesmo dia)
    const diasConflitantes = (combo.dias || []).filter(d => diasJaInscritos.includes(d));
    const comboBloqueado = diasConflitantes.length > 0;

    // Calcular economia em relação aos dias avulsos
    const somaAvulsa = (combo.dias || []).reduce((acc, dStr) => {
      const dObj = diasConfig.find(d => d.data === dStr);
      return acc + (dObj ? parseFloat(dObj.valor || 0) : 0);
    }, 0);

    let economiaHTML = '';
    if (comboBloqueado) {
      economiaHTML = `
        <span class="badge" style="background: #F1F5F9; color: #64748B; border: 1px solid #CBD5E1; font-size: 0.72rem; font-weight: 700; padding: 0.2rem 0.5rem; border-radius: 999px;">
          Indisponível (Dia já contratado)
        </span>
      `;
    } else if (somaAvulsa > parseFloat(combo.valor || 0)) {
      const diff = somaAvulsa - parseFloat(combo.valor || 0);
      const diffFmt = diff.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      const percentual = Math.round((diff / somaAvulsa) * 100);
      economiaHTML = `
        <span class="combo-badge-tag">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m19 14-7 7-7-7"/><path d="M12 21V3"/></svg>
          Economize ${diffFmt} (-${percentual}%)
        </span>
      `;
    }

    // Chips dos dias incluídos
    const diasChips = (combo.dias || []).map(dStr => {
      const dObj = diasConfig.find(d => d.data === dStr);
      const label = dObj && dObj.label ? dObj.label : formatarDataIso(dStr);
      const diaJaPossui = diasJaInscritos.includes(dStr);
      return `
        <span class="combo-day-chip" style="${diaJaPossui ? 'background: #D1FAE5; color: #065F46; border: 1px solid #A7F3D0;' : ''}">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
          <span>${label}${diaJaPossui ? ' (Já Inscrito)' : ''}</span>
        </span>
      `;
    }).join('');

    const comboCardClasses = ['combo-card-option'];
    if (isSelected) comboCardClasses.push('selected');
    if (comboBloqueado) comboCardClasses.push('combo-disabled');

    return `
      <div class="${comboCardClasses.join(' ')}" id="card-combo-${combo.id}" onclick="selecionarCombo('${combo.id}')" title="${comboBloqueado ? 'Você já possui inscrição para um dos dias deste combo.' : ''}">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem;">
          <div>
            <div style="font-weight: 800; color: #1E293B; font-size: 1.05rem; display: flex; align-items: center; gap: 0.45rem;">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#7E22CE" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
              <span>${combo.nome}</span>
            </div>
            ${combo.descricao ? `<div style="font-size: 0.82rem; color: var(--text-muted); margin-top: 0.15rem;">${combo.descricao}</div>` : ''}
          </div>
          <div style="text-align: right;">
            <div class="dia-price" style="margin: 0; line-height: 1.1; ${comboBloqueado ? 'color: #94A3B8;' : ''}">${valorFmt}</div>
            <div style="font-size: 0.72rem; color: ${comboBloqueado ? '#94A3B8' : '#6D28D9'}; font-weight: 700; text-transform: uppercase;">Valor Fechado</div>
          </div>
        </div>

        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.45rem; margin-top: 0.35rem; padding-top: 0.5rem; border-top: 1px dashed #E9D5FF;">
          <div style="display: flex; flex-wrap: wrap; gap: 0.3rem;">
            ${diasChips}
          </div>
          <div>
            ${economiaHTML}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.selecionarCombo = function(comboId) {
  const combo = combosConfig.find(c => c.id === comboId);
  if (!combo) return;

  // Regra: Não pode se inscrever se já possui diária para um dos dias do combo
  const diasConflitantes = (combo.dias || []).filter(d => diasJaInscritos.includes(d));
  if (diasConflitantes.length > 0) {
    showToast('Você já possui diária confirmada para dia(s) deste combo. Não é permitido se inscrever em mais de uma diária no mesmo dia.', 'warning');
    return;
  }

  if (comboSelecionado && comboSelecionado.id === comboId) {
    limparComboSelecionado();
    return;
  }

  comboSelecionado = combo;

  document.querySelectorAll('.combo-card-option').forEach(card => card.classList.remove('selected'));
  const targetCard = document.getElementById(`card-combo-${comboId}`);
  if (targetCard) targetCard.classList.add('selected');

  const btnLimpar = document.getElementById('btn-limpar-combo');
  if (btnLimpar) btnLimpar.style.display = 'inline-block';

  document.querySelectorAll('.cb-dia').forEach(cb => {
    if (cb.disabled) return;
    const deveMarcar = combo.dias.includes(cb.value);
    cb.checked = deveMarcar;
    const diaCard = document.getElementById(`card-dia-${cb.value}`);
    if (diaCard) {
      if (deveMarcar) diaCard.classList.add('selected');
      else diaCard.classList.remove('selected');
    }
  });

  recalcularTotalDias();
};

window.limparComboSelecionado = function() {
  comboSelecionado = null;

  document.querySelectorAll('.combo-card-option').forEach(card => card.classList.remove('selected'));
  const btnLimpar = document.getElementById('btn-limpar-combo');
  if (btnLimpar) btnLimpar.style.display = 'none';

  document.querySelectorAll('.cb-dia').forEach(cb => {
    if (cb.disabled) return;
    cb.checked = false;
    const diaCard = document.getElementById(`card-dia-${cb.value}`);
    if (diaCard) diaCard.classList.remove('selected');
  });

  recalcularTotalDias();
};

// Renderizar Opções de Dias
function renderChecklistDias() {
  const container = document.getElementById('dias-checklist-container');
  if (!container || !diasConfig) return;

  const diasDisponiveis = diasConfig.filter(d => d.disponivel !== false);

  if (diasDisponiveis.length === 0) {
    container.innerHTML = `<div style="padding: 1rem; color: #EF4444; border: 1px dashed #EF4444; border-radius: var(--radius-md);">Nenhum dia disponível no momento.</div>`;
    return;
  }

  // Verificar se o usuário já possui todas as diárias do evento
  const todosAdquiridos = diasDisponiveis.every(d => diasJaInscritos.includes(d.data));

  container.innerHTML = diasDisponiveis.map(dia => {
    const dataFmt = formatarDataIso(dia.data);
    const valorFmt = parseFloat(dia.valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const jaInscrito = diasJaInscritos.includes(dia.data);

    if (jaInscrito) {
      return `
        <label class="dia-card-option dia-adquirido" id="card-dia-${dia.data}" title="Você já possui inscrição confirmada para este dia.">
          <div style="display: flex; align-items: center;">
            <input type="checkbox" class="cb-dia" value="${dia.data}" data-valor="${dia.valor}" disabled>
            <div class="dia-info">
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <span class="dia-nome" style="color: #64748B;">${dataFmt}</span>
                <span class="badge" style="background:#ECFDF5; color:#065F46; border:1px solid #A7F3D0; font-size:0.75rem; font-weight:700; padding: 0.15rem 0.5rem; border-radius: 999px; display:inline-flex; align-items:center; gap:0.25rem;">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                  Já Inscrito
                </span>
              </div>
              ${dia.descricao ? `<span class="dia-desc">${dia.descricao}</span>` : ''}
            </div>
          </div>
          <div class="dia-price" style="color: #94A3B8; text-decoration: line-through; font-size: 0.95rem;">${valorFmt}</div>
        </label>
      `;
    }

    return `
      <label class="dia-card-option" id="card-dia-${dia.data}">
        <div style="display: flex; align-items: center;">
          <input type="checkbox" class="cb-dia" value="${dia.data}" data-valor="${dia.valor}" onchange="toggleDia('${dia.data}', this)">
          <div class="dia-info">
            <span class="dia-nome">${dataFmt}</span>
            ${dia.descricao ? `<span class="dia-desc">${dia.descricao}</span>` : ''}
          </div>
        </div>
        <div class="dia-price">${valorFmt}</div>
      </label>
    `;
  }).join('');

  if (todosAdquiridos) {
    const summaryBar = document.getElementById('summary-bar');
    if (summaryBar) {
      summaryBar.innerHTML = `
        <div style="width: 100%; text-align: center; color: #065F46; font-weight: 700; padding: 0.5rem;">
          Você já adquiriu todas as diárias disponíveis para este evento!
        </div>
      `;
    }
  }

  recalcularTotalDias();
}

window.toggleDia = function(dataStr, checkbox) {
  if (checkbox.disabled) return;

  const card = document.getElementById(`card-dia-${dataStr}`);
  if (card) {
    if (checkbox.checked) {
      card.classList.add('selected');
    } else {
      card.classList.remove('selected');
    }
  }

  if (comboSelecionado && !checkbox.checked && comboSelecionado.dias.includes(dataStr)) {
    comboSelecionado = null;
    document.querySelectorAll('.combo-card-option').forEach(c => c.classList.remove('selected'));
    const btnLimpar = document.getElementById('btn-limpar-combo');
    if (btnLimpar) btnLimpar.style.display = 'none';
  }

  recalcularTotalDias();
};

function obterComboAtivoParaDias(diasArray) {
  if (!combosConfig || combosConfig.length === 0 || diasArray.length === 0) return null;

  if (comboSelecionado && comboSelecionado.dias.every(d => diasArray.includes(d))) {
    return comboSelecionado;
  }

  const matchExato = combosConfig.find(c => {
    if (!c.dias || c.dias.length !== diasArray.length) return false;
    return c.dias.every(d => diasArray.includes(d));
  });
  if (matchExato) return matchExato;

  let melhorCombo = null;
  let maiorEconomia = 0;

  combosConfig.forEach(c => {
    if (c.dias && c.dias.every(d => diasArray.includes(d))) {
      const somaAvulsaCombo = c.dias.reduce((acc, dStr) => {
        const dObj = diasConfig.find(d => d.data === dStr);
        return acc + (dObj ? parseFloat(dObj.valor || 0) : 0);
      }, 0);
      const economia = somaAvulsaCombo - parseFloat(c.valor || 0);
      if (economia > maiorEconomia) {
        maiorEconomia = economia;
        melhorCombo = c;
      }
    }
  });

  return melhorCombo;
}

function recalcularTotalDias() {
  diasSelecionados = [];

  document.querySelectorAll('.cb-dia:checked:not(:disabled)').forEach(cb => {
    diasSelecionados.push(cb.value);
  });

  const comboAtivo = obterComboAtivoParaDias(diasSelecionados);

  document.querySelectorAll('.combo-card-option').forEach(card => card.classList.remove('selected'));
  const btnLimpar = document.getElementById('btn-limpar-combo');
  if (comboAtivo) {
    const cardCombo = document.getElementById(`card-combo-${comboAtivo.id}`);
    if (cardCombo) cardCombo.classList.add('selected');
    if (btnLimpar) btnLimpar.style.display = 'inline-block';
  } else {
    if (btnLimpar) btnLimpar.style.display = 'none';
  }

  if (comboAtivo) {
    valorTotalCalculado = parseFloat(comboAtivo.valor || 0);
    diasSelecionados.forEach(dStr => {
      if (!comboAtivo.dias.includes(dStr)) {
        const dObj = diasConfig.find(d => d.data === dStr);
        valorTotalCalculado += (dObj ? parseFloat(dObj.valor || 0) : 0);
      }
    });
  } else {
    valorTotalCalculado = 0;
    diasSelecionados.forEach(dStr => {
      const dObj = diasConfig.find(d => d.data === dStr);
      valorTotalCalculado += (dObj ? parseFloat(dObj.valor || 0) : 0);
    });
  }

  const countElem = document.getElementById('resumo-dias-count');
  const valorElem = document.getElementById('resumo-total-valor');

  if (countElem) {
    if (diasSelecionados.length === 0) {
      countElem.textContent = 'Nenhum dia selecionado';
    } else if (comboAtivo) {
      countElem.innerHTML = `
        <div style="display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap;">
          <span>${diasSelecionados.length} dia${diasSelecionados.length > 1 ? 's' : ''}</span>
          <span class="badge" style="background: #EDE9FE; color: #6D28D9; font-size: 0.72rem; font-weight: 700; padding: 0.15rem 0.45rem; border-radius: 999px;">
            ${comboAtivo.nome}
          </span>
        </div>
      `;
    } else {
      countElem.textContent = `${diasSelecionados.length} ${diasSelecionados.length === 1 ? 'dia selecionado' : 'dias selecionados'}`;
    }
  }

  if (valorElem) {
    valorElem.textContent = valorTotalCalculado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
}

function renderResumoCheckout() {
  const resumoDias = document.getElementById('checkout-resumo-dias');
  const resumoTotal = document.getElementById('checkout-resumo-total');

  const comboAtivo = obterComboAtivoParaDias(diasSelecionados);

  if (resumoDias) {
    if (comboAtivo) {
      let html = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; padding: 10px 0; border-bottom: 1.5px dashed #C084FC;">
          <div>
            <div style="font-weight: 800; color: #6B21A8; display: flex; align-items: center; gap: 0.4rem; font-size: 1rem;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
              <span>Combo Promocional: <strong>${comboAtivo.nome}</strong></span>
            </div>
            <div style="font-size: 0.82rem; color: #64748B; margin-top: 4px; line-height: 1.4;">
              Inclui os dias: ${comboAtivo.dias.map(formatarDataIso).join(' + ')}
            </div>
          </div>
          <div style="font-weight: 800; color: #7E22CE; font-size: 1.15rem; font-family: 'Plus Jakarta Sans', sans-serif;">
            ${parseFloat(comboAtivo.valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          </div>
        </div>
      `;

      // Dias extras fora do combo
      const diasExtras = diasSelecionados.filter(d => !comboAtivo.dias.includes(d));
      diasExtras.forEach(dataStr => {
        const diaObj = diasConfig.find(d => d.data === dataStr);
        const valor = diaObj ? parseFloat(diaObj.valor) : 0;
        const dataFmt = formatarDataIso(dataStr);
        html += `
          <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #E2E8F0;">
            <span style="display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.9rem;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#7E22CE" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
              <span><strong>${dataFmt}</strong> (Diária Adicional)</span>
            </span>
            <span style="font-weight: 700; color: #7E22CE;">${valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
          </div>
        `;
      });

      resumoDias.innerHTML = html;
    } else {
      resumoDias.innerHTML = diasSelecionados.map(dataStr => {
        const diaObj = diasConfig.find(d => d.data === dataStr);
        const valor = diaObj ? parseFloat(diaObj.valor) : 0;
        const dataFmt = formatarDataIso(dataStr);
        return `
          <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #E2E8F0;">
            <span style="display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.9rem;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#7E22CE" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
              <span><strong>${dataFmt}</strong> ${diaObj && diaObj.descricao ? `(${diaObj.descricao})` : ''}</span>
            </span>
            <span style="font-weight: 700; color: #7E22CE;">${valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
          </div>
        `;
      }).join('');
    }
  }

  if (resumoTotal) {
    resumoTotal.textContent = valorTotalCalculado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
}

window.finalizarDiariaECheckout = async function() {
  const btn = document.getElementById('btn-finalizar-diaria');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-sm"></span> Gerando Checkout...';
  }

  const comboAtivo = obterComboAtivoParaDias(diasSelecionados);
  if (comboAtivo) {
    dadosExtrasSalvos.combo_id = comboAtivo.id;
    dadosExtrasSalvos.combo_nome = comboAtivo.nome;
    dadosExtrasSalvos.combo_valor = comboAtivo.valor;
  } else {
    delete dadosExtrasSalvos.combo_id;
    delete dadosExtrasSalvos.combo_nome;
    delete dadosExtrasSalvos.combo_valor;
  }

  try {
    const res = await API.request('/diarias/triagem', {
      method: 'POST',
      body: JSON.stringify({
        evento_id: eventoAtual.evento_id,
        dias_selecionados: diasSelecionados,
        dados_extras: dadosExtrasSalvos
      })
    });

    const step3 = document.getElementById('step-3');
    const step4 = document.getElementById('step-4');
    if (step3) step3.style.display = 'none';
    if (step4) step4.style.display = 'block';

    renderResultadoPagamento(res.checkout_url, res.valor_total, res.dias_selecionados, comboAtivo);

    if (res.checkout_url) {
      window.open(res.checkout_url, '_blank');
    }

    showToast('Solicitação de diária registrada com sucesso!', 'success');

  } catch (err) {
    showToast(err.message || 'Erro ao gerar checkout da diária.', 'error');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = 'Ir para o Pagamento (InfinitePay) &rarr;';
    }
  }
};

function renderResultadoPagamento(checkoutUrl, valorTotal, dias, comboAtivo = null) {
  const container = document.getElementById('payment-result');
  if (!container) return;

  const userAreaUrl = '/usuario/dashboard.html';
  const diasFmt = Array.isArray(dias) ? dias.map(formatarDataIso).join('<br>') : dias;
  const valorFmt = parseFloat(valorTotal || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  container.innerHTML = `
    <div style="text-align: center; padding: 1.5rem 0.5rem;">
      <div class="badge badge-warning" style="font-size: 0.95rem; padding: 0.5rem 1rem; margin-bottom: 1.25rem;">
        Aguardando Pagamento da Diária
      </div>

      <h3 style="font-size: 1.4rem; font-weight: 800; color: #1E293B; margin-bottom: 0.5rem;">
        Conclua seu pagamento na InfinitePay
      </h3>

      <p style="color: var(--text-muted); font-size: 0.95rem; margin-bottom: 1.5rem;">
        Sua diária foi reservada e aguarda a confirmação de pagamento para liberar o credenciamento.
      </p>

      <div style="background: #FAF5FF; border: 1.5px solid #C084FC; border-radius: var(--radius-md); padding: 1.25rem; max-width: 480px; margin: 0 auto 1.75rem; text-align: left;">
        <div style="font-size: 0.85rem; font-weight: 700; color: #6B21A8; text-transform: uppercase; margin-bottom: 0.5rem; display: flex; justify-content: space-between; align-items: center;">
          <span>Dias Contratados:</span>
          ${comboAtivo ? `<span class="badge" style="background:#EDE9FE; color:#6D28D9; font-size:0.75rem; font-weight:700;">Combo: ${comboAtivo.nome}</span>` : ''}
        </div>
        <div style="font-size: 0.95rem; color: #374151; margin-bottom: 1rem; line-height: 1.6;">
          ${diasFmt}
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px dashed #C084FC; padding-top: 0.75rem;">
          <span style="font-weight: 700; color: #581C87;">Total:</span>
          <span style="font-size: 1.5rem; font-weight: 800; color: #7E22CE; font-family: 'Plus Jakarta Sans', sans-serif;">${valorFmt}</span>
        </div>
      </div>

      ${checkoutUrl ? `
        <a href="${checkoutUrl}" target="_blank" class="btn btn-primary" style="font-size: 1.15rem; padding: 0.9rem 2rem; background: #7E22CE; border-color: #7E22CE; display: inline-flex; align-items: center; gap: 0.5rem; text-decoration: none; margin-bottom: 1rem; box-shadow: 0 4px 12px rgba(126, 34, 206, 0.3);">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
          <span>Pagar na InfinitePay (Pix ou Cartão) &rarr;</span>
        </a>
      ` : ''}

      <div style="background: #EFF6FF; border: 1.5px solid #60A5FA; border-radius: var(--radius-md); padding: 1rem; max-width: 480px; margin: 1.25rem auto; text-align: left;">
        <strong style="color: #1E40AF; display: flex; align-items: center; gap: 0.35rem; margin-bottom: 0.25rem; font-size: 0.9rem;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
          <span>Confirmação Instantânea</span>
        </strong>
        <span style="font-size: 0.85rem; color: #1E3A8A; line-height: 1.4; display: block;">
          Após pagar pelo Pix ou cartão no checkout da InfinitePay, seu status atualizará automaticamente e seu QR Code de check-in estará liberado na sua Área do Participante.
        </span>
      </div>

      <div style="margin-top: 1.5rem;">
        <a href="${userAreaUrl}" class="btn btn-outline" style="padding: 0.75rem 1.5rem;">
          Ir para a Minha Área
        </a>
      </div>
    </div>
  `;
}

// Renderização dos Campos Dinâmicos da Diária
function renderDynamicFormFields() {
  const listContainer = document.getElementById('dynamic-fields-list');
  const container = document.getElementById('dynamic-fields-container');
  const noFieldsMsg = document.getElementById('no-fields-msg');
  if (!listContainer || !container || !eventoAtual) return;

  const fieldsStr = eventoAtual.campos_formulario_diaria || '';
  const fields = fieldsStr.split(',').map(f => f.trim()).filter(f => f !== '');

  // Se o evento controla vagas por gênero, garante que o campo Gênero sempre apareça
  if (eventoAtual.tipo_vagas === 'GENERO' && !fields.includes('genero')) {
    fields.unshift('genero');
  }

  if (fields.length === 0) {
    container.style.display = 'none';
    listContainer.innerHTML = '';
    if (noFieldsMsg) noFieldsMsg.style.display = 'block';
    return;
  }

  container.style.display = 'block';
  if (noFieldsMsg) noFieldsMsg.style.display = 'none';

  listContainer.innerHTML = fields.map(field => {
    let fieldHTML = '';
    switch (field) {
      case 'cpf':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">CPF *</label>
            <input type="text" name="dyn_cpf" class="form-control dyn-input" placeholder="000.000.000-00" required pattern="^\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}$" title="Digite o CPF no formato 000.000.000-00">
          </div>
        `;
        break;
      case 'telefone':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Telefone / WhatsApp *</label>
            <input type="text" name="dyn_telefone" class="form-control dyn-input" placeholder="(00) 00000-0000" required pattern="^\\(\\d{2}\\)\\s\\d{5}-\\d{4}$" title="Digite o telefone no formato (00) 00000-0000">
          </div>
        `;
        break;
      case 'data_nascimento':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Data de Nascimento *</label>
            <input type="date" name="dyn_data_nascimento" class="form-control dyn-input" required>
          </div>
        `;
        break;
      case 'genero': {
        let mascOpt = '<option value="Masculino">Masculino</option>';
        let femOpt = '<option value="Feminino">Feminino</option>';
        if (eventoAtual.tipo_vagas === 'GENERO') {
          if (eventoAtual.vagas_restantes_masculinas !== null && eventoAtual.vagas_restantes_masculinas !== undefined) {
            if (eventoAtual.vagas_restantes_masculinas <= 0) {
              mascOpt = '<option value="Masculino" disabled>Masculino (Vagas Esgotadas)</option>';
            } else {
              mascOpt = `<option value="Masculino">Masculino (${eventoAtual.vagas_restantes_masculinas} vagas restantes)</option>`;
            }
          }
          if (eventoAtual.vagas_restantes_femininas !== null && eventoAtual.vagas_restantes_femininas !== undefined) {
            if (eventoAtual.vagas_restantes_femininas <= 0) {
              femOpt = '<option value="Feminino" disabled>Feminino (Vagas Esgotadas)</option>';
            } else {
              femOpt = `<option value="Feminino">Feminino (${eventoAtual.vagas_restantes_femininas} vagas restantes)</option>`;
            }
          }
        }
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Gênero *</label>
            <select name="dyn_genero" class="form-control dyn-input" required>
              <option value="">Selecione...</option>
              ${mascOpt}
              ${femOpt}
            </select>
          </div>
        `;
        break;
      }
      case 'tamanho_camiseta':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Tamanho da Camiseta *</label>
            <select name="dyn_tamanho_camiseta" class="form-control dyn-input" required>
              <option value="">Selecione...</option>
              <option value="PP">PP</option>
              <option value="P">P</option>
              <option value="M">M</option>
              <option value="G">G</option>
              <option value="GG">GG</option>
              <option value="XG">XG</option>
              <option value="XGG">XGG</option>
            </select>
          </div>
        `;
        break;
      case 'tipo_sanguineo':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Tipo Sanguíneo *</label>
            <select name="dyn_tipo_sanguineo" class="form-control dyn-input" required>
              <option value="">Selecione...</option>
              <option value="A+">A+</option>
              <option value="A-">A-</option>
              <option value="B+">B+</option>
              <option value="B-">B-</option>
              <option value="AB+">AB+</option>
              <option value="AB-">AB-</option>
              <option value="O+">O+</option>
              <option value="O-">O-</option>
            </select>
          </div>
        `;
        break;
      case 'alergias':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Possui Alergias? (Se sim, descreva) *</label>
            <input type="text" name="dyn_alergias" class="form-control dyn-input" placeholder="Ex: Não, ou Sim (Dipirona)" required>
          </div>
        `;
        break;
      case 'medicamento_continuo':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Toma algum Medicamento Contínuo? (Se sim, descreva) *</label>
            <input type="text" name="dyn_medicamento_continuo" class="form-control dyn-input" placeholder="Ex: Não, ou Sim (Rivotril)" required>
          </div>
        `;
        break;
      case 'contato_emergencia':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Contato de Emergência (Nome e Telefone) *</label>
            <input type="text" name="dyn_contato_emergencia" class="form-control dyn-input" placeholder="Ex: Maria (Mãe) - (00) 00000-0000" required>
          </div>
        `;
        break;
      case 'restricao_alimentar':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Restrição Alimentar (Se houver, descreva) *</label>
            <input type="text" name="dyn_restricao_alimentar" class="form-control dyn-input" placeholder="Ex: Nenhuma, ou Alergia a glúten" required>
          </div>
        `;
        break;
      case 'igreja':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Igreja / Congregação *</label>
            <div class="church-select-container">
              <input type="text" id="dyn-igreja-search" class="form-control church-search-input" placeholder="Digite para buscar ou selecione..." autocomplete="off">
              <input type="hidden" name="dyn_igreja" id="dyn-hidden-igreja" class="dyn-input" required>
              <div id="dyn-igreja-dropdown" class="church-dropdown-menu"></div>
            </div>
            <div id="dyn-igreja-hint" class="church-status-hint" style="display: none;"></div>
            <div id="dyn-outra-igreja-wrapper" style="display: none; margin-top: 0.75rem;">
              <label class="form-label" for="dyn-outra-igreja-input">Qual o nome da sua Igreja? *</label>
              <input type="text" id="dyn-outra-igreja-input" name="dyn_outra_igreja" class="form-control" placeholder="Digite o nome completo da sua igreja..." autocomplete="off">
            </div>
          </div>
        `;
        break;
      case 'presbiterio':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Presbitério *</label>
            <select name="dyn_presbiterio" id="dyn-select-presbiterio" class="form-control dyn-input" required>
              <option value="">Selecione seu presbitério...</option>
            </select>
          </div>
        `;
        break;
      case 'cidade':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Cidade *</label>
            <input type="text" name="dyn_cidade" class="form-control dyn-input" placeholder="Sua cidade" required>
          </div>
        `;
        break;
      case 'estado_civil':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Estado Civil *</label>
            <select name="dyn_estado_civil" class="form-control dyn-input" required>
              <option value="">Selecione...</option>
              <option value="Solteiro(a)">Solteiro(a)</option>
              <option value="Casado(a)">Casado(a)</option>
              <option value="Divorciado(a)">Divorciado(a)</option>
              <option value="Viúvo(a)">Viúvo(a)</option>
            </select>
          </div>
        `;
        break;
      case 'nome_pastor':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Nome do seu Pastor *</label>
            <input type="text" name="dyn_nome_pastor" class="form-control dyn-input" placeholder="Nome completo do pastor" required>
          </div>
        `;
        break;
      case 'contato_pastor':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Contato do seu Pastor *</label>
            <input type="text" name="dyn_contato_pastor" class="form-control dyn-input" placeholder="(00) 00000-0000" required pattern="^\\(\\d{2}\\)\\s\\d{5}-\\d{4}$" title="Digite o telefone no formato (00) 00000-0000">
          </div>
        `;
        break;
      case 'cargo_federacao':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Cargo na Federação *</label>
            <input type="text" name="dyn_cargo_federacao" class="form-control dyn-input" placeholder="Ex: Membro, Presidente..." required>
          </div>
        `;
        break;
      default:
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">${field} *</label>
            <input type="text" name="dyn_${field}" class="form-control dyn-input" required>
          </div>
        `;
        break;
    }
    return fieldHTML;
  }).join('');

  // Carregar Presbitérios e Igrejas com sincronização bidirecional
  const selectPresb = document.getElementById('dyn-select-presbiterio');
  const inputIgrejaSearch = document.getElementById('dyn-igreja-search');
  const inputIgrejaHidden = document.getElementById('dyn-hidden-igreja');
  const dropdownIgreja = document.getElementById('dyn-igreja-dropdown');
  const hintIgreja = document.getElementById('dyn-igreja-hint');
  const outraIgrejaWrapper = document.getElementById('dyn-outra-igreja-wrapper');
  const outraIgrejaInput = document.getElementById('dyn-outra-igreja-input');

  const valorPresbSalvo = (typeof dadosExtrasSalvos !== 'undefined' && dadosExtrasSalvos && dadosExtrasSalvos.presbiterio) ? dadosExtrasSalvos.presbiterio : '';
  const valorIgrejaSalvo = (typeof dadosExtrasSalvos !== 'undefined' && dadosExtrasSalvos && dadosExtrasSalvos.igreja) ? dadosExtrasSalvos.igreja : '';
  const valorOutraIgrejaSalvo = (typeof dadosExtrasSalvos !== 'undefined' && dadosExtrasSalvos && dadosExtrasSalvos.outra_igreja) ? dadosExtrasSalvos.outra_igreja : '';

  if (selectPresb) {
    carregarPresbiteriosSelect(selectPresb, valorPresbSalvo);
  }

  if (inputIgrejaSearch && inputIgrejaHidden && dropdownIgreja) {
    configurarSelecaoIgrejasEPresbiterios(
      inputIgrejaSearch,
      inputIgrejaHidden,
      dropdownIgreja,
      hintIgreja,
      selectPresb,
      valorIgrejaSalvo,
      valorPresbSalvo,
      outraIgrejaWrapper,
      outraIgrejaInput,
      valorOutraIgrejaSalvo
    );
  }

  // Pré-preenchimento com dados do usuário logado
  const user = API.getUser();
  if (user) {
    const cpfInput = document.querySelector('input[name="dyn_cpf"]');
    if (cpfInput && !cpfInput.value) cpfInput.value = user.cpf || '';
    const foneInput = document.querySelector('input[name="dyn_telefone"]');
    if (foneInput && !foneInput.value) foneInput.value = user.telefone || '';
  }
}

// Máscaras de entrada
function formatarCPF(value) {
  return value
    .replace(/\D/g, '')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
    .substring(0, 14);
}

function formatarTelefone(value) {
  return value
    .replace(/\D/g, '')
    .replace(/^(\d{2})(\d)/g, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2')
    .substring(0, 15);
}

document.addEventListener('input', (e) => {
  if (e.target.id === 'cpf-reg' || e.target.name === 'dyn_cpf') {
    e.target.value = formatarCPF(e.target.value);
  }
  if (e.target.id === 'telefone-reg' || e.target.name === 'dyn_telefone' || e.target.name === 'dyn_contato_pastor') {
    e.target.value = formatarTelefone(e.target.value);
  }
});

function carregarPresbiteriosSelect(selectEl, valorPreSelecionado = '') {
  if (!selectEl) return;

  const PRESBITERIOS_OFICIAIS = [
    "Presbitério Borborema",
    "Presbitério Central",
    "Presbitério do Brejo",
    "Presbitério João Pessoa",
    "Presbitério Leste",
    "Presbitério Metropolitano",
    "Presbitério Oeste",
    "Presbitério Paraíba",
    "Presbitério Sul Paraíba",
    "Outros"
  ];

  const getLista = () => {
    try {
      const cached = localStorage.getItem('cached_presbiterios');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return PRESBITERIOS_OFICIAIS.map(nome => ({ nome }));
  };

  const renderOpcoes = (lista) => {
    const valAtual = selectEl.value || valorPreSelecionado;
    selectEl.innerHTML = '<option value="">Selecione seu presbitério...</option>' + 
      lista.map(p => {
        const nome = typeof p === 'string' ? p : (p && p.nome ? p.nome : '');
        if (!nome) return '';
        const sel = (nome && nome === valAtual) ? 'selected' : '';
        return `<option value="${nome}" ${sel}>${nome}</option>`;
      }).join('');
    if (valAtual) selectEl.value = valAtual;
  };

  // 1. Renderiza imediatamente com dados locais/padrão (zero delay para o usuário)
  renderOpcoes(getLista());

  // 2. Sincroniza silenciosamente com o backend em segundo plano
  const baseUrl = (typeof API_BASE_URL !== 'undefined') ? API_BASE_URL : 'https://ump-inscricoes-e-eventos.onrender.com/api/v1';
  fetch(`${baseUrl}/presbiterios`)
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (Array.isArray(data) && data.length > 0) {
        localStorage.setItem('cached_presbiterios', JSON.stringify(data));
        renderOpcoes(data);
      }
    })
    .catch(() => {
      // Mantém silenciosamente a lista padrão/cache pronta
    });
}

function configurarSelecaoIgrejasEPresbiterios(
  inputSearchEl,
  hiddenInputEl,
  dropdownEl,
  hintEl,
  selectPresbEl,
  valorInicialIgreja = '',
  valorInicialPresb = '',
  outraWrapperEl = null,
  outraInputEl = null,
  valorInicialOutraIgreja = ''
) {
  if (!inputSearchEl || !hiddenInputEl || !dropdownEl) return;

  let todasIgrejas = [];

  const atualizarCampoOutraIgreja = (isOutra, focar = false, valorPreencher = null) => {
    if (!outraWrapperEl || !outraInputEl) return;
    if (isOutra) {
      outraWrapperEl.style.display = 'block';
      outraInputEl.required = true;
      if (valorPreencher !== null) {
        outraInputEl.value = valorPreencher;
      }
      if (focar) {
        setTimeout(() => outraInputEl.focus(), 60);
      }
    } else {
      outraWrapperEl.style.display = 'none';
      outraInputEl.required = false;
      outraInputEl.value = '';
    }
  };

  const getIgrejasCache = () => {
    try {
      const cached = localStorage.getItem('cached_igrejas');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [];
  };

  const getPresbiterioNome = (igreja) => {
    if (igreja && igreja.presbiterio && igreja.presbiterio.nome) return igreja.presbiterio.nome;
    return '';
  };

  const renderDropdown = (termo = '') => {
    const presbFiltro = selectPresbEl ? selectPresbEl.value.trim() : '';
    const termoClean = termo.toLowerCase().trim();

    let filtradas = todasIgrejas.filter(i => {
      const nomeMatch = !termoClean || i.nome.toLowerCase().includes(termoClean);
      if (!nomeMatch) return false;

      // Se houver presbitério selecionado no selectPresbEl
      if (presbFiltro) {
        const pNome = getPresbiterioNome(i);
        // A opção "Outra" sempre pode aparecer para o usuário
        if (i.nome.toLowerCase() === 'outra') return true;
        return pNome.toLowerCase() === presbFiltro.toLowerCase();
      }
      return true;
    });

    // Ordenar alfabeticamente mantendo "Outra" destacada ao final
    filtradas.sort((a, b) => {
      if (a.nome.toLowerCase() === 'outra') return 1;
      if (b.nome.toLowerCase() === 'outra') return -1;
      return a.nome.localeCompare(b.nome);
    });

    if (filtradas.length === 0) {
      dropdownEl.innerHTML = `
        <div class="church-dropdown-empty">
          Nenhuma igreja encontrada${presbFiltro ? ` no <strong>${presbFiltro}</strong>` : ''}.<br>
          <a href="javascript:void(0)" id="btn-selecionar-outra" style="color: var(--primary, #4f46e5); font-weight: 700; text-decoration: underline; margin-top: 0.4rem; display: inline-flex; align-items: center; gap: 0.35rem;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
            <span>Clique aqui para selecionar "Outra"</span>
          </a>
        </div>
      `;
      const btnOutra = dropdownEl.querySelector('#btn-selecionar-outra');
      if (btnOutra) {
        btnOutra.addEventListener('click', (e) => {
          e.preventDefault();
          selecionarIgreja({ nome: 'Outra', presbiterio: { nome: 'Outros' } });
        });
      }
      dropdownEl.classList.add('show');
      return;
    }

    dropdownEl.innerHTML = filtradas.map(i => {
      const presbNome = getPresbiterioNome(i);
      const isOutra = i.nome.toLowerCase() === 'outra';
      const isSelected = hiddenInputEl.value && hiddenInputEl.value.toLowerCase() === i.nome.toLowerCase();
      return `
        <div class="church-dropdown-item ${isSelected ? 'active' : ''}" data-nome="${i.nome}" data-presb="${presbNome}">
          <div>
            <strong>${i.nome}</strong>
            ${isOutra ? '<span style="font-size: 0.75rem; color: #6b7280; margin-left: 0.4rem;">(Igreja não listada)</span>' : ''}
          </div>
          ${presbNome ? `<span class="presb-tag">${presbNome}</span>` : ''}
        </div>
      `;
    }).join('');

    dropdownEl.querySelectorAll('.church-dropdown-item').forEach(item => {
      item.addEventListener('click', () => {
        const nome = item.getAttribute('data-nome');
        const presb = item.getAttribute('data-presb');
        selecionarIgreja({ nome, presbiterio: { nome: presb } });
      });
    });

    dropdownEl.classList.add('show');
  };

  const selecionarIgreja = (igreja, opcoes = {}) => {
    const { focarOutra = true, valorOutra = null } = opcoes;
    hiddenInputEl.value = igreja.nome;
    inputSearchEl.value = igreja.nome;
    dropdownEl.classList.remove('show');

    const isOutra = igreja.nome && igreja.nome.toLowerCase() === 'outra';
    atualizarCampoOutraIgreja(isOutra, focarOutra, valorOutra);

    const presbNome = getPresbiterioNome(igreja);
    if (hintEl) {
      if (isOutra) {
        hintEl.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 4px;"><polyline points="20 6 9 17 4 12"/></svg> Informe abaixo o nome da sua igreja`;
        hintEl.style.display = 'flex';
      } else if (presbNome) {
        hintEl.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 4px;"><polyline points="20 6 9 17 4 12"/></svg> Vinculada ao <strong>${presbNome}</strong>`;
        hintEl.style.display = 'flex';
      } else {
        hintEl.style.display = 'none';
      }
    }

    // Sugerir/selecionar automaticamente o Presbitério correspondente
    if (selectPresbEl && presbNome) {
      for (let opt of selectPresbEl.options) {
        if (opt.value && opt.value.toLowerCase() === presbNome.toLowerCase()) {
          selectPresbEl.value = opt.value;
          break;
        }
      }
    }
  };

  // Eventos de interação
  inputSearchEl.addEventListener('focus', () => {
    renderDropdown(inputSearchEl.value);
  });

  inputSearchEl.addEventListener('input', () => {
    if (hiddenInputEl.value && hiddenInputEl.value.toLowerCase() !== inputSearchEl.value.trim().toLowerCase()) {
      hiddenInputEl.value = '';
      if (hintEl) hintEl.style.display = 'none';
      atualizarCampoOutraIgreja(false);
    }
    renderDropdown(inputSearchEl.value);
  });

  // Fechar dropdown ao clicar fora e garantir que valor não seja arbitrário
  document.addEventListener('click', (e) => {
    if (!inputSearchEl.contains(e.target) && !dropdownEl.contains(e.target)) {
      dropdownEl.classList.remove('show');
      if (!hiddenInputEl.value && inputSearchEl.value.trim()) {
        const achouExata = todasIgrejas.find(i => i.nome.toLowerCase() === inputSearchEl.value.trim().toLowerCase());
        if (achouExata) {
          selecionarIgreja(achouExata);
        } else {
          // Limpa digitação arbitrária não correspondente
          inputSearchEl.value = '';
          if (hintEl) hintEl.style.display = 'none';
        }
      }
    }
  });

  // Reagir a mudanças no select de Presbitério (fluxo bidirecional: filtrar igrejas daquele presbitério)
  if (selectPresbEl) {
    selectPresbEl.addEventListener('change', () => {
      const presbSel = selectPresbEl.value.trim();
      if (hiddenInputEl.value) {
        const igrejaAtual = todasIgrejas.find(i => i.nome.toLowerCase() === hiddenInputEl.value.toLowerCase());
        if (igrejaAtual) {
          const presbIgreja = getPresbiterioNome(igrejaAtual);
          if (presbSel && presbIgreja && presbSel.toLowerCase() !== presbIgreja.toLowerCase() && igrejaAtual.nome.toLowerCase() !== 'outra') {
            // Se a igreja atual não pertence ao novo presbitério escolhido, reseta a igreja
            hiddenInputEl.value = '';
            inputSearchEl.value = '';
            if (hintEl) hintEl.style.display = 'none';
          }
        }
      }
      if (dropdownEl.classList.contains('show')) {
        renderDropdown(inputSearchEl.value);
      }
    });
  }

  const aplicarValorInicialIgreja = () => {
    if (!valorInicialIgreja && !valorInicialOutraIgreja) return;
    if (valorInicialOutraIgreja || (valorInicialIgreja && valorInicialIgreja.toLowerCase() === 'outra')) {
      selecionarIgreja(
        { nome: 'Outra', presbiterio: { nome: 'Outros' } },
        { focarOutra: false, valorOutra: valorInicialOutraIgreja || '' }
      );
      return;
    }
    if (todasIgrejas.length > 0) {
      const achou = todasIgrejas.find(i => i.nome.toLowerCase() === valorInicialIgreja.toLowerCase());
      if (achou) {
        selecionarIgreja(achou, { focarOutra: false });
      } else {
        selecionarIgreja(
          { nome: 'Outra', presbiterio: { nome: 'Outros' } },
          { focarOutra: false, valorOutra: valorInicialIgreja }
        );
      }
    } else {
      hiddenInputEl.value = valorInicialIgreja;
      inputSearchEl.value = valorInicialIgreja;
    }
  };

  // Inicializar com cache local imediatamente
  todasIgrejas = getIgrejasCache();
  aplicarValorInicialIgreja();

  // Carregar e sincronizar com o backend
  const baseUrl = (typeof API_BASE_URL !== 'undefined') ? API_BASE_URL : 'https://ump-inscricoes-e-eventos.onrender.com/api/v1';
  fetch(`${baseUrl}/igrejas`)
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (Array.isArray(data) && data.length > 0) {
        todasIgrejas = data;
        localStorage.setItem('cached_igrejas', JSON.stringify(data));
        if ((valorInicialIgreja || valorInicialOutraIgreja) && !hiddenInputEl.value) {
          aplicarValorInicialIgreja();
        }
      }
    })
    .catch(() => {});
}
