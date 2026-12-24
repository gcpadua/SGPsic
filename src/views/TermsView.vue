<script setup>
import { RouterLink } from 'vue-router'
import { APP_ENV } from '../config/env'
import { psychologistName } from '../services/database'

const contactEmail = APP_ENV.contactEmail
const feedbackFormUrl = APP_ENV.feedbackFormUrl
const githubRepoUrl = APP_ENV.githubRepoUrl
const githubIssuesUrl = APP_ENV.githubIssuesUrl
</script>

<template>
  <main :class="psychologistName ? 'page' : 'legal-page'">
    <div class="legal-container">
      <div class="toolbar">
        <div>
          <h2>Termos de Serviço</h2>
          <p class="page-header-subtitle">Condições de Uso, Criptografia Local e Isenção de Responsabilidade</p>
        </div>
        <div class="row-actions">
          <RouterLink to="/privacy" class="btn-ghost legal-link">Política de Privacidade</RouterLink>
          <RouterLink to="/" class="btn-primary legal-link">
            {{ psychologistName ? 'Voltar ao painel' : 'Ir para o início' }}
          </RouterLink>
        </div>
      </div>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">gavel</span>
          <h3>1. Aceitação dos Termos</h3>
        </div>
        <p>
          Ao acessar e utilizar o SGPsic, você concorda integralmente com estes Termos de Serviço e
          com a nossa Política de Privacidade. Caso não concorde com qualquer disposição aqui descrita,
          não utilize o aplicativo.
        </p>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">code</span>
          <h3>2. Software Livre e de Código Aberto (FOSS) — Ausência de Garantias</h3>
        </div>
        <p>
          O SGPsic é um projeto de código aberto (Free and Open Source Software) disponibilizado
          gratuitamente, no estado em que se encontra (<em>"AS IS"</em>), sem garantias de qualquer
          natureza, sejam elas expressas ou implícitas, incluindo, mas não se limitando a, garantias
          de disponibilidade contínua, adequação a uma finalidade específica ou ausência de falhas.
        </p>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">warning</span>
          <h3>3. Isenção Total de Responsabilidade por Perda de Dados e Chaves de Criptografia</h3>
        </div>
        <p>
          Todos os dados inseridos no SGPsic ficam armazenados exclusivamente no navegador/dispositivo
          local do usuário e, caso ativado, na conta pessoal do Google Drive do próprio usuário.
          Quando a opção de criptografia é ativada, os dados são criptografados localmente
          (<em>Zero-Knowledge</em>) por meio de uma senha de acesso/recuperação e, opcionalmente,
          por uma chave vinculada ao identificador da conta Google do usuário.
        </p>
        <p>
          <strong>O desenvolvedor não possui acesso aos dados, não armazena senhas ou chaves
          criptográficas e não dispõe de qualquer meio técnico para descriptografar ou recuperar bancos
          de dados bloqueados. O desenvolvedor não se responsabiliza, em nenhuma hipótese, por qualquer
          perda de dados, inacessibilidade permanente ao banco de dados decorrente do esquecimento ou
          perda da senha/chave de criptografia, perda de acesso ou desconexão da conta Google vinculada,
          corrupção de banco de dados, falha de sincronização, exclusão acidental, limpeza de cache do
          navegador, defeito de hardware ou indisponibilidade de serviços de terceiros (como o Google Drive).</strong>
        </p>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">key</span>
          <h3>4. Responsabilidade por Senhas, Backups e Uso Profissional</h3>
        </div>
        <ul class="legal-list">
          <li>
            <strong>Guarda da Senha e Chave de Recuperação:</strong> Ao ativar a criptografia do banco de
            dados, é de inteira e exclusiva responsabilidade do usuário anotar e guardar em local seguro
            sua senha de acesso/recuperação (inclusive quando utilizar o desbloqueio automático via conta
            Google). Caso o usuário perca a senha e não consiga autenticar-se com a conta Google vinculada,
            os dados criptografados serão <strong>permanentemente irrecuperáveis</strong>, restando apenas
            a opção de apagar o banco de dados para iniciar um novo cadastro do zero.
          </li>
          <li>
            <strong>Backups Regulares:</strong> É de inteira e exclusiva responsabilidade do usuário
            realizar backups periódicos de seus dados utilizando a ferramenta de exportação de arquivo
            do banco de dados (<code>.sqlite</code>) disponível nas Configurações.
          </li>
          <li>
            <strong>Segurança do Dispositivo:</strong> Cabe exclusivamente ao usuário proteger o acesso
            físico e digital ao seu computador, celular, gerenciador de senhas do navegador e conta Google.
          </li>
          <li>
            <strong>Conformidade Legal e Ética:</strong> O profissional usuário é o único responsável
            por assegurar que o uso da ferramenta e a guarda das informações clínicas atendam às
            normas do Conselho Federal de Psicologia (CFP) e à Lei Geral de Proteção de Dados (LGPD).
          </li>
        </ul>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">mail</span>
          <h3>Contato, Feedback e Código-Fonte</h3>
        </div>
        <p v-if="feedbackFormUrl">
          Para enviar sugestões de melhorias, tirar dúvidas ou relatar erros de forma simples (sem precisar de conta no GitHub), utilize nosso
          <a
            :href="feedbackFormUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            formulário de feedback e suporte
          </a>.
        </p>
        <p v-if="contactEmail">
          Para dúvidas técnicas, suporte ou questões relacionadas à privacidade e aos Termos de Serviço,
          entre em contato através do e-mail: {{ contactEmail }}.
        </p>
        <p v-if="githubRepoUrl">
          O código-fonte aberto do projeto está disponível no
          <a
            :href="githubRepoUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            repositório oficial no GitHub
          </a><template v-if="githubIssuesUrl">. Para contribuições técnicas ou reporte de bugs, você também pode abrir uma issue em
            <a
              :href="githubIssuesUrl"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub Issues
            </a></template>.
        </p>
        <p v-if="!feedbackFormUrl && !contactEmail && !githubRepoUrl">
          Para dúvidas técnicas, suporte ou questões relacionadas à privacidade e aos Termos de Serviço,
          entre em contato com o administrador responsável por esta instância.
        </p>
      </section>
    </div>
  </main>
</template>
