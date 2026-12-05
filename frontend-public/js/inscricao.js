let eventoAtual = null;
let dadosExtrasSalvos = {};

function isVideoUrl(url) {
  if (!url) return false;
  const cleanUrl = url.split('?')[0].toLowerCase();
  return cleanUrl.endsWith('.mp4') || cleanUrl.endsWith('.webm') || cleanUrl.endsWith('.mov') || cleanUrl.endsWith('.avi');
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
  const formDadosExtras = document.getElementById('form-dados-extras');

  // Formulário da Etapa 3
  const formPagamento = document.getElementById('form-pagamento');
  const numParcelasSelect = document.getElementById('num_parcelas');
  const parcelasGroup = document.getElementById('parcelas-group');
  const paymentResult = document.getElementById('payment-result');

  const STEP_TITLES = {
    1: 'Identificação',
    2: 'Dados da Inscrição',
    3: 'Forma de Pagamento',
    4: 'Confirmação'
  };

  function atualizarStepProgressBar(passoAtivo) {
    // Atualização Desktop
    for (let i = 1; i <= 4; i++) {
      const navItem = document.getElementById('step-nav-' + i);
      const navDiv = document.getElementById('step-div-' + i);
      if (navItem) {
        if (i < passoAtivo) {
          navItem.className = 'step-item completed';
          const numEl = navItem.querySelector('.step-item-number');
          if (numEl) numEl.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
        } else if (i === passoAtivo) {
          navItem.className = 'step-item active';
          const numEl = navItem.querySelector('.step-item-number');
          if (numEl) numEl.textContent = i;
        } else {
          navItem.className = 'step-item';
          const numEl = navItem.querySelector('.step-item-number');
          if (numEl) numEl.textContent = i;
        }
      }
      if (navDiv) {
        navDiv.className = (i < passoAtivo) ? 'step-item-divider completed' : 'step-item-divider';
      }
    }

    // Atualização Mobile
    const mobBadge = document.getElementById('step-mobile-badge');
    const mobTitle = document.getElementById('step-mobile-title');
    if (mobBadge) mobBadge.textContent = 'Etapa ' + passoAtivo + ' de 4';
    if (mobTitle) mobTitle.textContent = STEP_TITLES[passoAtivo] || '';

    for (let i = 1; i <= 4; i++) {
      const seg = document.getElementById('step-mob-seg-' + i);
      if (seg) {
        if (i < passoAtivo) {
          seg.className = 'steps-mobile-segment completed';
        } else if (i === passoAtivo) {
          seg.className = 'steps-mobile-segment active';
        } else {
          seg.className = 'steps-mobile-segment';
        }
      }
    }
  }

  if (!eventoId) {
    showToast('Nenhum evento selecionado.', 'error');
    setTimeout(() => window.location.href = 'index.html', 2000);
    return;
  }

  let emailDigitado = '';
  dadosExtrasSalvos = {};

  // Validação imediata do estado de autenticação para evitar flash de tela
  atualizarEstadoUsuario();

  // 1. Carregar detalhes do Evento
  try {
    eventoAtual = await API.request(`/eventos/publico/${eventoId}`);

    if (eventoAtual.inscricoes_encerradas) {
      const diariaLink = eventoAtual.diarias_habilitadas
        ? `<a href="diaria.html?evento_id=${eventoAtual.id}" class="btn btn-primary" style="display: inline-block; background: #7E22CE; border-color: #7E22CE;">Comprar Diária Avulsa &rarr;</a>`
        : '';
      eventSummary.innerHTML = `
        <div style="text-align: center; padding: 2rem;">
          <h2 style="font-size: 1.5rem; font-weight: 700; color: #EF4444;">Inscrições Encerradas!</h2>
          <p style="color: var(--text-muted); margin-top: 0.5rem;">As inscrições regulares para o evento <strong>${eventoAtual.titulo}</strong> já foram encerradas.</p>
          ${eventoAtual.diarias_habilitadas ? '<p style="color: #6B21A8; margin-top: 0.5rem; font-weight: 600;">As inscrições por diária ainda estão disponíveis!</p>' : ''}
          <div style="display: flex; gap: 0.75rem; justify-content: center; flex-wrap: wrap; margin-top: 1.5rem;">
            ${diariaLink}
            <a href="index.html" class="btn btn-outline" style="display: inline-block;">Voltar para Página Inicial</a>
          </div>
        </div>
      `;
      if (step1) step1.style.display = 'none';
      if (step2) step2.style.display = 'none';
      if (step3) step3.style.display = 'none';
      if (step4) step4.style.display = 'none';
      return;
    }

    const isSoldOutGeral = eventoAtual.tipo_vagas !== 'GENERO' && eventoAtual.max_participantes && eventoAtual.vagas_restantes !== null && eventoAtual.vagas_restantes <= 0;
    const isSoldOutGenero = eventoAtual.tipo_vagas === 'GENERO' && (
      (eventoAtual.vagas_restantes_masculinas !== null && eventoAtual.vagas_restantes_masculinas <= 0) &&
      (eventoAtual.vagas_restantes_femininas !== null && eventoAtual.vagas_restantes_femininas <= 0)
    );
    const isSoldOut = isSoldOutGeral || isSoldOutGenero;
    if (isSoldOut) {
      eventSummary.innerHTML = `
        <div style="text-align: center; padding: 2rem;">
          <h2 style="font-size: 1.5rem; font-weight: 700; color: #EF4444;">Vagas Esgotadas!</h2>
          <p style="color: var(--text-muted); margin-top: 0.5rem;">As vagas para o evento <strong>${eventoAtual.titulo}</strong> já foram preenchidas.</p>
          <a href="index.html" class="btn btn-outline" style="margin-top: 1.5rem; display: inline-block;">Voltar para Página Inicial</a>
        </div>
      `;
      if (step1) step1.style.display = 'none';
      return;
    }

    eventSummary.innerHTML = `
      <div class="event-summary-compact">
        <div class="event-summary-info">
          <span class="event-summary-kicker">Inscrição para</span>
          <h1 class="event-title-main">${eventoAtual.titulo}</h1>
        </div>
        <div class="event-price-plate">
          <span class="event-price-label">Valor Total</span>
          <span class="event-price-value">R$ ${parseFloat(eventoAtual.valor).toFixed(2).replace('.', ',')}</span>
        </div>
      </div>
    `;

    // Funções auxiliares de fuso horário local
    function getLocalDateString(d = new Date()) {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    function parseLocalDate(str) {
      if (!str) return null;
      const dateOnly = str.split('T')[0];
      const parts = dateOnly.split('-');
      if (parts.length === 3) {
        return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      }
      return new Date(str);
    }

    // Configurar inicial da data da primeira parcela
    const inputDataPrimeira = document.getElementById('data_primeira_parcela');
    const hojeStr = getLocalDateString(new Date());
    inputDataPrimeira.min = hojeStr;

    if (eventoAtual.data_inicio) {
      const limitObj = parseLocalDate(eventoAtual.data_inicio);
      if (limitObj) {
        inputDataPrimeira.max = getLocalDateString(limitObj);
      }
    }
    
    let dataPadrao = new Date();
    dataPadrao.setDate(dataPadrao.getDate() + 5);

    const dataLimite = parseLocalDate(eventoAtual.data_inicio);
    if (dataLimite && dataPadrao > dataLimite) {
      dataPadrao = dataLimite;
    }
    const hojeObj = new Date();
    hojeObj.setHours(0, 0, 0, 0);
    if (dataPadrao < hojeObj) {
      dataPadrao = hojeObj;
    }
    inputDataPrimeira.value = getLocalDateString(dataPadrao);

    // Função para recalcular parcelas
    window.recalcularDropdownParcelas = function() {
      const dataSelStr = inputDataPrimeira.value;
      if (!dataSelStr) return;

      const d1 = parseLocalDate(dataSelStr);
      const limit = parseLocalDate(eventoAtual.data_inicio);
      if (d1) d1.setHours(0,0,0,0);
      if (limit) limit.setHours(0,0,0,0);

      let maxParc = 1;
      if (!d1 || !limit || d1 > limit) {
        maxParc = 0;
      } else if (d1.getTime() === limit.getTime()) {
        maxParc = 1;
      } else {
        let count = 1;
        let current = new Date(d1);
        while (true) {
          let next = new Date(d1);
          next.setMonth(d1.getMonth() + count);
          
          if (next > limit) {
            if (current.getTime() < limit.getTime()) {
              // Só adicionamos se o mês da data limite for diferente do mês da parcela anterior
              if (!(limit.getFullYear() === current.getFullYear() && limit.getMonth() === current.getMonth())) {
                count++;
              }
            }
            break;
          }
          current = next;
          count++;
        }
        maxParc = count;
      }

      numParcelasSelect.innerHTML = '';
      if (maxParc < 1) {
        numParcelasSelect.innerHTML = '<option value="0">Indisponível (Excede a data do evento)</option>';
        return;
      }

      for (let i = 1; i <= maxParc; i++) {
        const valParc = (eventoAtual.valor / i).toFixed(2).replace('.', ',');
        numParcelasSelect.innerHTML += `<option value="${i}">${i}x de R$ ${valParc}</option>`;
      }
    };

    inputDataPrimeira.addEventListener('change', window.recalcularDropdownParcelas);
    window.recalcularDropdownParcelas();
  } catch (err) {
    eventSummary.innerHTML = `<p style="color:red">Erro ao carregar evento.</p>`;
    return;
  }

  // 2. Atualizar UI baseada em login ativo
  atualizarEstadoUsuario();

  // Configuração das formas de pagamento permitidas (Carnê vs InfinitePay)
  function aplicarRegrasFormasPagamento() {
    const optionCardCarne = document.getElementById('option-card-carne');
    const radioCarne = document.querySelector('input[name="forma_pagamento"][value="PARCELADO"]');
    const radioInfinite = document.querySelector('input[name="forma_pagamento"][value="INFINITEPAY"]');
    
    if (eventoAtual && eventoAtual.permitir_carne === false) {
      if (optionCardCarne) {
        optionCardCarne.hidden = true;
        optionCardCarne.classList.add('hidden');
        optionCardCarne.style.setProperty('display', 'none', 'important');
      }
      if (radioCarne) {
        radioCarne.disabled = true;
        radioCarne.checked = false;
      }
      if (radioInfinite) {
        radioInfinite.checked = true;
      }
      if (parcelasGroup) {
        parcelasGroup.hidden = true;
        parcelasGroup.style.setProperty('display', 'none', 'important');
      }
    } else {
      if (optionCardCarne) {
        optionCardCarne.hidden = false;
        optionCardCarne.classList.remove('hidden');
        optionCardCarne.style.removeProperty('display');
      }
      if (radioCarne) {
        radioCarne.disabled = false;
      }
    }
  }

  aplicarRegrasFormasPagamento();

  // Alternar visualização de parcelas no formulário de pagamento
  document.querySelectorAll('input[name="forma_pagamento"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      if (eventoAtual && eventoAtual.permitir_carne === false && e.target.value === 'PARCELADO') {
        const radioInfinite = document.querySelector('input[name="forma_pagamento"][value="INFINITEPAY"]');
        if (radioInfinite) radioInfinite.checked = true;
        if (parcelasGroup) parcelasGroup.style.setProperty('display', 'none', 'important');
        return;
      }
      if (e.target.value === 'PARCELADO') {
        parcelasGroup.hidden = false;
        parcelasGroup.style.display = 'block';
        window.recalcularDropdownParcelas();
      } else {
        parcelasGroup.style.display = 'none';
      }
    });
  });

  // --- FLUXO ETAPA 1 ---

  // Formulário A: Verificar E-mail
  if (formEmailCheck) {
    formEmailCheck.addEventListener('submit', async (e) => {
      e.preventDefault();
      emailDigitado = document.getElementById('email-verify').value.trim();
      if (!emailDigitado) return;

      try {
        const res = await API.request(`/auth/check-email?email=${encodeURIComponent(emailDigitado)}`);
        
        formEmailCheck.style.display = 'none';
        if (res.exists) {
          // E-mail cadastrado: Exibir login
          formAuthLogin.style.display = 'block';
          formAuthRegister.style.display = 'none';
          document.getElementById('senha-login').focus();
        } else {
          // Novo cadastro: Exibir campos adicionais
          formAuthLogin.style.display = 'none';
          formAuthRegister.style.display = 'block';
          document.getElementById('nome-reg').focus();
        }
      } catch (err) {
        showToast('Erro ao validar e-mail.', 'error');
      }
    });
  }

  // Formulário B: Login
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

  // Formulário C: Cadastro
  if (formAuthRegister) {
    formAuthRegister.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nome = document.getElementById('nome-reg').value;
      const cpf = document.getElementById('cpf-reg').value;
      const telefone = document.getElementById('telefone-reg').value;
      const senha = document.getElementById('senha-reg').value;

      try {
        // Criar usuário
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

        // Autenticar automaticamente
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

  // --- SUBMETER DADOS DA INSCRIÇÃO (ETAPA 2) ---
  if (formDadosExtras) {
    formDadosExtras.addEventListener('submit', (e) => {
      e.preventDefault();
      
      const estadiaHidden = document.getElementById('hidden-dias-estadia');
      if (estadiaHidden) {
        const selectedDays = Array.from(document.querySelectorAll('.estadia-day:checked')).map(cb => cb.value).join(', ');
        estadiaHidden.value = selectedDays;
        if (!selectedDays) {
          showToast('Por favor, selecione pelo menos um dia de estadia.', 'error');
          return;
        }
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

      // Validação do campo dias de estadia se estiver presente
      const hiddenDias = document.getElementById('input-dias-estadia-hidden');
      if (hiddenDias && !hiddenDias.value.trim()) {
        const aviso = document.getElementById('dias-estadia-aviso');
        if (aviso) aviso.style.display = 'block';
        showToast('Por favor, selecione ao menos um dia de presença no evento.', 'error');
        hiddenDias.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      // Coletar campos dinâmicos e salvar localmente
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

      // Avançar para Etapa 3 (Pagamento)
      aplicarRegrasFormasPagamento();
      step2.style.display = 'none';
      step3.style.display = 'block';
      atualizarStepProgressBar(3);
    });
  }

  // --- SUBMETER TRIAGEM & PAGAMENTO (ETAPA 3) ---
  if (formPagamento) {
    formPagamento.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formaPagamento = document.querySelector('input[name="forma_pagamento"]:checked').value;
      const numParcelas = parseInt(numParcelasSelect.value) || 1;
      const dataPrimeira = formaPagamento === 'PARCELADO' ? document.getElementById('data_primeira_parcela').value : null;

      try {
        // 1. Criar/Atualizar Triagem de Inscrição
        const triagem = await API.request('/inscricoes/triagem', {
          method: 'POST',
          body: JSON.stringify({
            evento_id: parseInt(eventoId),
            forma_pagamento: formaPagamento,
            num_parcelas: numParcelas,
            data_primeira_parcela: dataPrimeira,
            dados_extras: dadosExtrasSalvos
          })
        });

        // 2. Processar Checkout da Triagem
        const pagamentoRes = await API.request('/pagamentos/processar-triagem', {
          method: 'POST',
          body: JSON.stringify({
            triagem_id: triagem.id
          })
        });

        step3.style.display = 'none';
        step4.style.display = 'block';
        if (loggedUserBanner) loggedUserBanner.style.display = 'none';
        atualizarStepProgressBar(4);

        renderPaymentResult(pagamentoRes, formaPagamento);
        showToast('Resumo de pagamento gerado! Conclua o pagamento para confirmar sua vaga.', 'success');

      } catch (err) {
        showToast(err.message || 'Erro ao processar checkout.', 'error');
      }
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

  window.voltarParaDados = function() {
    step3.style.display = 'none';
    step2.style.display = 'block';
    atualizarStepProgressBar(2);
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
        const userIconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
        loggedUserMsg.innerHTML = `
          <div class="logged-user-content">
            <span class="logged-user-icon">${userIconSvg}</span>
            <div class="logged-user-details">
              <span class="logged-user-name">Participante ativo: <strong>${user.nome}</strong></span>
              <span class="logged-user-email">${user.email}</span>
            </div>
          </div>
        `;
      }
      step1.style.display = 'none';
      step2.style.display = 'block';
      step3.style.display = 'none';
      step4.style.display = 'none';
      atualizarStepProgressBar(2);
      renderDynamicFormFields();

      // Checar se possui triagem pendente
      try {
        const triagem = await API.request(`/inscricoes/triagem/pendente?evento_id=${eventoId}`);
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
      atualizarStepProgressBar(1);
      
      // Resetar visibilidade dos formulários
      if (formEmailCheck) formEmailCheck.style.display = 'block';
      if (formAuthLogin) formAuthLogin.style.display = 'none';
      if (formAuthRegister) formAuthRegister.style.display = 'none';
      
      // Limpar campos
      if (formEmailCheck) formEmailCheck.reset();
      if (formAuthLogin) formAuthLogin.reset();
      if (formAuthRegister) formAuthRegister.reset();
    }
  }

  function exibirAvisoTriagem(triagem) {
    let banner = document.getElementById('triagem-banner-msg');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'triagem-banner-msg';
      banner.style.cssText = 'background: #FEF3C7; border: 1.5px solid #F59E0B; border-radius: var(--radius-md); padding: 1rem; margin-bottom: 1.5rem; text-align: left;';
      const step2Card = document.getElementById('step-2');
      if (step2Card) {
        step2Card.insertBefore(banner, step2Card.firstChild);
      }
    }

    banner.innerHTML = `
      <div style="color: #92400E; font-weight: 700; font-size: 1.05rem; margin-bottom: 0.25rem;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FBBF24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Proposta de inscrição em andamento
      </div>
      <p style="color: #78350F; font-size: 0.88rem; margin-bottom: 0.75rem;">
        Identificamos que você iniciou o processo de inscrição para este evento anteriormente. Deseja retomar o pagamento?
      </p>
      <div style="display: flex; gap: 0.5rem;">
        <button type="button" class="btn btn-primary" style="font-size: 0.85rem; padding: 0.4rem 0.8rem;" onclick="retomarTriagem()">
          Retomar Pagamento &rarr;
        </button>
        <button type="button" class="btn btn-outline" style="font-size: 0.85rem; padding: 0.4rem 0.8rem;" onclick="ignorarTriagem()">
          Recomeçar do Zero
        </button>
      </div>
    `;

    window.retomarTriagem = function() {
      if (triagem.dados_extras) {
        dadosExtrasSalvos = triagem.dados_extras;
        Object.keys(triagem.dados_extras).forEach(k => {
          const inp = document.querySelector(`[name="dyn_${k}"]`);
          if (inp) inp.value = triagem.dados_extras[k];
        });
      }
      aplicarRegrasFormasPagamento();
      if (eventoAtual && eventoAtual.permitir_carne === false) {
        const radioInfinite = document.querySelector('input[name="forma_pagamento"][value="INFINITEPAY"]');
        if (radioInfinite) {
          radioInfinite.checked = true;
          radioInfinite.dispatchEvent(new Event('change'));
        }
      } else if (triagem.forma_pagamento) {
        const radio = document.querySelector(`input[name="forma_pagamento"][value="${triagem.forma_pagamento}"]`);
        if (radio) {
          radio.checked = true;
          radio.dispatchEvent(new Event('change'));
        }
      }
      step2.style.display = 'none';
      step3.style.display = 'block';
      atualizarStepProgressBar(3);
    };

    window.ignorarTriagem = function() {
      if (banner) banner.style.display = 'none';
    };
  }

  function renderPaymentResult(pagamento, forma) {
    const userAreaUrl = '/usuario/dashboard.html';

    const infoAvisoHtml = `
      <div style="background: #EFF6FF; border: 1.5px solid #60A5FA; border-radius: var(--radius-md); padding: 1rem; margin-top: 1.5rem; text-align: left;">
        <strong style="color: #1E40AF; display: block; margin-bottom: 0.25rem;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#60A5FA" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg> Confirmação da Vaga</strong>
        <span style="font-size: 0.85rem; color: #1E3A8A;">Sua vaga e sua inscrição serão oficializadas no sistema assim que o pagamento (ou a 1ª parcela) for identificado pelo nosso sistema.</span>
      </div>
    `;

    if (forma === 'PIX') {
      const isUrl = pagamento.copia_cola_pix && (pagamento.copia_cola_pix.startsWith('http://') || pagamento.copia_cola_pix.startsWith('https://'));
      if (isUrl) {
        paymentResult.innerHTML = `
          <div style="text-align: center; padding: 1.5rem;">
            <div class="badge badge-warning" style="margin-bottom: 1rem;">Aguardando Pagamento</div>
            <h3>Conclua seu pagamento Pix clicando no link abaixo:</h3>
            <a href="${pagamento.copia_cola_pix}" target="_blank" class="btn btn-primary" style="margin: 1.5rem 0; font-size: 1.1rem; display: inline-block;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg> Pagar via Pix (InfinitePay)
            </a>
            ${pagamento.qr_code_pix ? `
              <p style="color: var(--text-muted); font-size: 0.85rem; margin-top: 1rem;">Ou escaneie o QR Code abaixo:</p>
              <img src="${pagamento.qr_code_pix}" alt="QR Code" style="max-width: 200px; margin: 1rem 0; border: 1px solid #ddd; padding: 10px; border-radius: 8px;" />
            ` : `
              <p style="color: var(--text-muted); font-size: 0.85rem; margin-top: 1rem;">Você será redirecionado para a página segura da InfinitePay.</p>
            `}
            ${infoAvisoHtml}
            <br>
            <a href="${userAreaUrl}" class="btn btn-outline" style="margin-top: 1rem; display: inline-block;">Ir para Minha Área</a>
          </div>
        `;
      } else {
        paymentResult.innerHTML = `
          <div style="text-align: center;">
            <div class="badge badge-warning" style="margin-bottom: 1rem;">Aguardando Pagamento</div>
            <h3>Escaneie o QR Code abaixo para pagar via Pix:</h3>
            <img src="${pagamento.qr_code_pix}" alt="QR Code Pix" style="max-width: 240px; margin: 1.5rem 0; border: 1px solid #ddd; padding: 10px; border-radius: 8px;" />
            
            <div class="form-group" style="text-align: left;">
              <label class="form-label">Pix Copia e Cola:</label>
              <input type="text" readonly class="form-control" value="${pagamento.copia_cola_pix}" id="pix-input" />
              <button class="btn btn-outline" style="width: 100%; margin-top: 0.5rem;" onclick="copiarPix()">Copiar Código Pix</button>
            </div>
            ${infoAvisoHtml}
            <a href="${userAreaUrl}" class="btn btn-primary" style="margin-top: 1rem; width: 100%;">Ir para Minha Área</a>
          </div>
        `;
      }
    } else if (forma === 'INFINITEPAY') {
      paymentResult.innerHTML = `
        <div style="text-align: center; padding: 2rem;">
          <div class="badge badge-warning" style="margin-bottom: 1rem;">Aguardando Pagamento</div>
          <h3>Clique no botão abaixo para concluir o pagamento via Pix ou Cartão:</h3>
          <a href="${pagamento.receipt_url}" target="_blank" class="btn btn-primary" style="margin: 1.5rem 0; font-size: 1.1rem;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg> Pagar na InfinitePay
          </a>
          ${infoAvisoHtml}
          <br>
          <a href="${userAreaUrl}" class="btn btn-outline">Ir para Minha Área</a>
        </div>
      `;
    } else if (forma === 'PARCELADO') {
      const primeiraParcela = (pagamento.parcelas || [])[0];
      const valorFmt = primeiraParcela ? `R$ ${parseFloat(primeiraParcela.valor).toFixed(2).replace('.', ',')}` : '';
      const vencFmt = primeiraParcela ? new Date(primeiraParcela.vencimento + (primeiraParcela.vencimento.includes('T') ? '' : 'T00:00:00')).toLocaleDateString('pt-BR') : '';

      const pdfUrl = primeiraParcela && primeiraParcela.pdf_url ? `${API_BASE_URL}${primeiraParcela.pdf_url}?token=${API.getToken()}` : null;
      const checkoutUrl = primeiraParcela && primeiraParcela.copia_cola_pix && primeiraParcela.copia_cola_pix.startsWith('http') ? primeiraParcela.copia_cola_pix : null;
      const qrCodeImg = primeiraParcela ? primeiraParcela.qr_code_pix : null;

      let qrHtml = '';
      if (qrCodeImg) {
        qrHtml = `
          <div style="margin: 1.5rem 0; text-align: center;">
            <p style="font-weight: 600; font-size: 0.9rem; color: var(--text-color); margin-bottom: 0.5rem;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 4px;"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg> Escaneie o QR Code abaixo com a câmera do seu celular para ir ao checkout:
            </p>
            <img src="${qrCodeImg}" alt="QR Code 1ª Parcela" style="max-width: 210px; border: 1px solid #ddd; padding: 10px; border-radius: 12px; background: white;" />
          </div>
        `;
      }

      let acoesHtml = '';
      if (checkoutUrl) {
        acoesHtml += `
          <a href="${checkoutUrl}" target="_blank" class="btn btn-primary" style="margin-bottom: 0.75rem; font-size: 1.05rem; width: 100%; display: block; padding: 0.85rem;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg> Pagar 1ª Parcela no Checkout (InfinitePay)
          </a>
        `;
      }

      if (pdfUrl) {
        acoesHtml += `
          <a href="${pdfUrl}" target="_blank" class="btn btn-outline" style="margin-bottom: 0.75rem; font-size: 1rem; width: 100%; display: block; border-color: var(--primary); color: var(--primary); font-weight: 600; padding: 0.75rem;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> Baixar Carnê / PDF da 1ª Parcela
          </a>
        `;
      }

      paymentResult.innerHTML = `
        <div style="text-align: center; padding: 0.5rem 0;">
          <div class="badge badge-warning" style="margin-bottom: 1rem;">Aguardando 1ª Parcela</div>
          <h3 style="font-size: 1.35rem; font-weight: 700;">1ª Parcela - Confirmação da Inscrição</h3>
          <p style="color: var(--text-muted); margin-top: 0.5rem; font-size: 0.9rem;">
            Efetue o pagamento da 1ª parcela até <strong>${vencFmt}</strong> para garantir sua vaga e oficializar sua inscrição.
          </p>

          <div style="background: #FAF5FF; border: 1.5px solid #C084FC; border-radius: var(--radius-md); padding: 1.25rem; margin: 1.5rem 0; text-align: center;">
            <div style="font-size: 0.85rem; color: #6B21A8; text-transform: uppercase; font-weight: 700; letter-spacing: 0.05em;">Valor da 1ª Parcela (Confirmação)</div>
            <div style="font-size: 2.2rem; font-weight: 800; color: #581C87; margin: 0.25rem 0;">${valorFmt}</div>
            <div style="font-size: 0.85rem; color: #7E22CE;">Vencimento: <strong>${vencFmt}</strong></div>
          </div>

          ${qrHtml}

          ${acoesHtml}

          ${infoAvisoHtml}

          <a href="${userAreaUrl}" class="btn btn-outline" style="margin-top: 1.5rem; width: 100%; display: inline-block;">Ir para Minha Área</a>
        </div>
      `;
    }
  }
});

function copiarPix() {
  const input = document.getElementById('pix-input');
  if (input) {
    input.select();
    navigator.clipboard.writeText(input.value);
    showToast('Código Pix copiado para a área de transferência!', 'success');
  }
}

function copiarPixParc1() {
  const input = document.getElementById('pix-input-parc1');
  if (input) {
    input.select();
    navigator.clipboard.writeText(input.value);
    showToast('Código Pix da 1ª parcela copiado!', 'success');
  }
}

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

function renderDynamicFormFields() {
  const listContainer = document.getElementById('dynamic-fields-list');
  const container = document.getElementById('dynamic-fields-container');
  const noFieldsMsg = document.getElementById('no-fields-msg');
  if (!listContainer || !container || !eventoAtual) return;

  let fields = (eventoAtual.campos_formulario || '').split(',').map(f => f.trim()).filter(Boolean);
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
            <label class="form-label"><span>CPF</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
              <input type="text" name="dyn_cpf" class="form-control dyn-input" placeholder="000.000.000-00" required pattern="^\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}$" title="Digite o CPF no formato 000.000.000-00">
            </div>
          </div>
        `;
        break;
      case 'telefone':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label"><span>Telefone / WhatsApp</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
              <input type="text" name="dyn_telefone" class="form-control dyn-input" placeholder="(00) 00000-0000" required pattern="^\\(\\d{2}\\)\\s\\d{5}-\\d{4}$" title="Digite o telefone no formato (00) 00000-0000">
            </div>
          </div>
        `;
        break;
      case 'data_nascimento':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label"><span>Data de Nascimento</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              <input type="date" name="dyn_data_nascimento" class="form-control dyn-input" required>
            </div>
          </div>
        `;
        break;
      case 'genero':
        let mascOpt = '<option value="Masculino">Masculino</option>';
        let femOpt = '<option value="Feminino">Feminino</option>';
        if (eventoAtual.tipo_vagas === 'GENERO') {
          if (eventoAtual.vagas_restantes_masculinas !== null) {
            if (eventoAtual.vagas_restantes_masculinas <= 0) {
              mascOpt = '<option value="Masculino" disabled>Masculino (Vagas Esgotadas)</option>';
            } else {
              mascOpt = `<option value="Masculino">Masculino (${eventoAtual.vagas_restantes_masculinas} vagas restantes)</option>`;
            }
          }
          if (eventoAtual.vagas_restantes_femininas !== null) {
            if (eventoAtual.vagas_restantes_femininas <= 0) {
              femOpt = '<option value="Feminino" disabled>Feminino (Vagas Esgotadas)</option>';
            } else {
              femOpt = `<option value="Feminino">Feminino (${eventoAtual.vagas_restantes_femininas} vagas restantes)</option>`;
            }
          }
        }
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label"><span>Gênero</span> <span class="label-required">*</span></label>
            <select name="dyn_genero" class="form-control dyn-input" required>
              <option value="">Selecione...</option>
              ${mascOpt}
              ${femOpt}
            </select>
          </div>
        `;
        break;
      case 'tamanho_camiseta':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label"><span>Tamanho da Camiseta</span> <span class="label-required">*</span></label>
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
            <label class="form-label"><span>Tipo Sanguíneo</span> <span class="label-required">*</span></label>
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
          <div class="form-group dyn-field-full" style="margin-bottom: 0;">
            <label class="form-label"><span>Possui Alergias? (Se sim, descreva)</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              <input type="text" name="dyn_alergias" class="form-control dyn-input" placeholder="Ex: Não, ou Sim (Dipirona)" required>
            </div>
          </div>
        `;
        break;
      case 'medicamento_continuo':
        fieldHTML = `
          <div class="form-group dyn-field-full" style="margin-bottom: 0;">
            <label class="form-label"><span>Toma algum Medicamento Contínuo? (Se sim, descreva)</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
              <input type="text" name="dyn_medicamento_continuo" class="form-control dyn-input" placeholder="Ex: Não, ou Sim (Rivotril)" required>
            </div>
          </div>
        `;
        break;
      case 'contato_emergencia':
        fieldHTML = `
          <div class="form-group dyn-field-full" style="margin-bottom: 0;">
            <label class="form-label"><span>Contato de Emergência (Nome e Telefone)</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3"/></svg>
              <input type="text" name="dyn_contato_emergencia" class="form-control dyn-input" placeholder="Ex: Maria (Mãe) - (00) 00000-0000" required>
            </div>
          </div>
        `;
        break;
      case 'restricao_alimentar':
        fieldHTML = `
          <div class="form-group dyn-field-full" style="margin-bottom: 0;">
            <label class="form-label"><span>Restrição Alimentar (Se houver, descreva)</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              <input type="text" name="dyn_restricao_alimentar" class="form-control dyn-input" placeholder="Ex: Nenhuma, ou Alergia a glúten" required>
            </div>
          </div>
        `;
        break;
      case 'igreja':
        fieldHTML = `
          <div class="form-group dyn-field-full" style="margin-bottom: 0;">
            <label class="form-label"><span>Igreja / Congregação</span> <span class="label-required">*</span></label>
            <div class="church-select-container">
              <div class="input-with-icon">
                <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 22V8a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14"/><path d="M4 22h16"/><path d="M12 2v4"/><path d="M10 4h4"/><line x1="12" y1="11" x2="12" y2="15"/><line x1="10" y1="13" x2="14" y2="13"/></svg>
                <input type="text" id="dyn-igreja-search" class="form-control church-search-input" placeholder="Digite para buscar ou selecione..." autocomplete="off">
              </div>
              <input type="hidden" name="dyn_igreja" id="dyn-hidden-igreja" class="dyn-input" required>
              <div id="dyn-igreja-dropdown" class="church-dropdown-menu"></div>
            </div>
            <div id="dyn-igreja-hint" class="church-status-hint" style="display: none;"></div>
            <div id="dyn-outra-igreja-wrapper" style="display: none; margin-top: 0.75rem;">
              <label class="form-label" for="dyn-outra-igreja-input"><span>Qual o nome da sua Igreja?</span> <span class="label-required">*</span></label>
              <div class="input-with-icon">
                <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                <input type="text" id="dyn-outra-igreja-input" name="dyn_outra_igreja" class="form-control" placeholder="Digite o nome completo da sua igreja..." autocomplete="off">
              </div>
            </div>
          </div>
        `;
        break;
      case 'presbiterio':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label"><span>Presbitério</span> <span class="label-required">*</span></label>
            <select name="dyn_presbiterio" id="dyn-select-presbiterio" class="form-control dyn-input" required>
              <option value="">Selecione seu presbitério...</option>
            </select>
          </div>
        `;
        break;
      case 'cidade':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label"><span>Cidade</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
              <input type="text" name="dyn_cidade" class="form-control dyn-input" placeholder="Sua cidade" required>
            </div>
          </div>
        `;
        break;
      case 'estado_civil':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label"><span>Estado Civil</span> <span class="label-required">*</span></label>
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
            <label class="form-label"><span>Nome do seu Pastor</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              <input type="text" name="dyn_nome_pastor" class="form-control dyn-input" placeholder="Nome completo do pastor" required>
            </div>
          </div>
        `;
        break;
      case 'contato_pastor':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label"><span>Contato do seu Pastor</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
              <input type="text" name="dyn_contato_pastor" class="form-control dyn-input" placeholder="(00) 00000-0000" required pattern="^\\(\\d{2}\\)\\s\\d{5}-\\d{4}$" title="Digite o telefone no formato (00) 00000-0000">
            </div>
          </div>
        `;
        break;
      case 'cargo_federacao':
        fieldHTML = `
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label"><span>Cargo na Federação</span> <span class="label-required">*</span></label>
            <div class="input-with-icon">
              <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
              <input type="text" name="dyn_cargo_federacao" class="form-control dyn-input" placeholder="Ex: Membro, Presidente..." required>
            </div>
          </div>
        `;
        break;
      case 'dias_estadia':
        const startISO = (eventoAtual.data_inicio || '').split('T')[0];
        const endISO = (eventoAtual.data_fim || '').split('T')[0];
        
        let diasEvento = [];
        if (startISO && endISO) {
          const sParts = startISO.split('-').map(Number);
          const eParts = endISO.split('-').map(Number);
          const cur = new Date(sParts[0], sParts[1] - 1, sParts[2]);
          const end = new Date(eParts[0], eParts[1] - 1, eParts[2]);
          
          const diasSemana = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
          
          while (cur <= end) {
            const y = cur.getFullYear();
            const m = String(cur.getMonth() + 1).padStart(2, '0');
            const d = String(cur.getDate()).padStart(2, '0');
            const isoVal = `${y}-${m}-${d}`;
            const diaSemanaNome = diasSemana[cur.getDay()];
            const diaFormatado = `${d}/${m}`;
            diasEvento.push({
              iso: isoVal,
              labelDia: diaFormatado,
              labelSemana: diaSemanaNome
            });
            cur.setDate(cur.getDate() + 1);
          }
        }

        if (diasEvento.length > 0) {
          const cardsHTML = diasEvento.map(d => `
            <label class="dia-estadia-card" style="display: flex; align-items: center; gap: 0.65rem; padding: 0.75rem 0.85rem; border: 1.5px solid #E2E8F0; border-radius: 10px; background: white; cursor: pointer; transition: all 0.2s ease;">
              <input type="checkbox" class="cb-dia-estadia" value="${d.iso}" style="width: 18px; height: 18px; cursor: pointer; accent-color: #1557D6;" onchange="window.atualizarDiasEstadiaSelecionados()">
              <div style="display: flex; flex-direction: column;">
                <span style="font-size: 0.88rem; font-weight: 700; color: #0F172A;">${d.labelDia}</span>
                <span style="font-size: 0.76rem; color: #64748B;">${d.labelSemana}</span>
              </div>
            </label>
          `).join('');

          fieldHTML = `
            <div class="form-group dyn-field-full" style="margin-bottom: 0;">
              <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 0.65rem; flex-wrap: wrap; gap: 0.5rem;">
                <div>
                  <label class="form-label" style="margin-bottom: 0.15rem;">
                    <span>Dias de Estadia / Presença no Evento</span>
                    <span class="label-required">*</span>
                  </label>
                  <span style="font-size: 0.8rem; color: var(--text-muted);">Marque os dias em que você estará presente no evento:</span>
                </div>
                <div style="display: flex; gap: 0.4rem;">
                  <button type="button" class="btn btn-outline" style="font-size: 0.76rem; padding: 0.3rem 0.65rem; min-height: 32px;" onclick="window.toggleTodosDiasEstadia(true)">
                    Todos os dias
                  </button>
                  <button type="button" class="btn btn-outline" style="font-size: 0.76rem; padding: 0.3rem 0.65rem; min-height: 32px;" onclick="window.toggleTodosDiasEstadia(false)">
                    Limpar
                  </button>
                </div>
              </div>

              <input type="hidden" name="dyn_dias_estadia" id="input-dias-estadia-hidden" class="dyn-input" required>

              <div class="dias-estadia-grid" id="dias-estadia-container" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 0.65rem;">
                ${cardsHTML}
              </div>
              <div id="dias-estadia-aviso" style="font-size: 0.78rem; color: #DC2626; margin-top: 0.4rem; display: none;">Selecione pelo menos um dia de presença no evento.</div>
            </div>
          `;
        } else {
          fieldHTML = `
            <div class="form-group dyn-field-full" style="margin-bottom: 0;">
              <label class="form-label"><span>Dias de Estadia / Presença</span> <span class="label-required">*</span></label>
              <div class="input-with-icon">
                <svg class="input-icon" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <input type="text" name="dyn_dias_estadia" class="form-control dyn-input" placeholder="Ex: Todos os dias, ou 13/02 a 15/02..." required>
              </div>
            </div>
          `;
        }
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

  // Pré-preenchimento
  const user = API.getUser();
  if (user) {
    const cpfInput = document.querySelector('input[name="dyn_cpf"]');
    if (cpfInput) cpfInput.value = user.cpf || '';
    const foneInput = document.querySelector('input[name="dyn_telefone"]');
    if (foneInput) foneInput.value = user.telefone || '';
  }

  // Inicialização e pré-seleção dos Dias de Estadia
  const cbsDias = document.querySelectorAll('.cb-dia-estadia');
  if (cbsDias.length > 0) {
    const diasSalvosStr = (typeof dadosExtrasSalvos !== 'undefined' && dadosExtrasSalvos && dadosExtrasSalvos.dias_estadia)
      ? String(dadosExtrasSalvos.dias_estadia)
      : '';
    if (diasSalvosStr) {
      const diasArr = diasSalvosStr.split(',').map(s => s.trim());
      cbsDias.forEach(cb => {
        cb.checked = diasArr.includes(cb.value) || diasArr.includes(cb.value.split('-').reverse().join('/'));
      });
    } else {
      // Padrão: pré-marcar todos os dias do evento
      cbsDias.forEach(cb => { cb.checked = true; });
    }
    window.atualizarDiasEstadiaSelecionados();
  }
}

window.atualizarDiasEstadiaSelecionados = function() {
  const hiddenInput = document.getElementById('input-dias-estadia-hidden');
  const aviso = document.getElementById('dias-estadia-aviso');
  if (!hiddenInput) return;

  const checkboxes = document.querySelectorAll('.cb-dia-estadia');
  const selecionados = [];

  checkboxes.forEach(cb => {
    const card = cb.closest('.dia-estadia-card');
    if (cb.checked) {
      selecionados.push(cb.value);
      if (card) {
        card.style.borderColor = '#1557D6';
        card.style.background = '#EFF6FF';
      }
    } else {
      if (card) {
        card.style.borderColor = '#E2E8F0';
        card.style.background = '#FFFFFF';
      }
    }
  });

  hiddenInput.value = selecionados.join(', ');
  if (selecionados.length > 0 && aviso) {
    aviso.style.display = 'none';
  }
};

window.toggleTodosDiasEstadia = function(marcarTodos = true) {
  const checkboxes = document.querySelectorAll('.cb-dia-estadia');
  checkboxes.forEach(cb => {
    cb.checked = marcarTodos;
  });
  window.atualizarDiasEstadiaSelecionados();
};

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
          <a href="javascript:void(0)" id="btn-selecionar-outra" style="color: var(--primary, #4f46e5); font-weight: 700; text-decoration: underline; margin-top: 0.4rem; display: inline-block;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 4px;"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg> Clique aqui para selecionar "Outra"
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

function toggleInscricaoPasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';
  btn.innerHTML = isPassword
    ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`
    : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
}
window.toggleInscricaoPasswordVisibility = toggleInscricaoPasswordVisibility;
